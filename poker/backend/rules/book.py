"""Livro de regras: confere as propostas do Dealer e aplica as regras na mao.

    regra = gatilho + alvo + efeito + duracao

O caminho de uma regra:
    propose()   o Dealer pede; se for permitida, ela e anunciada e espera o gatilho
    fire()      chegou um gatilho (mao nova, flop, turn, showdown): a regra passa a valer
    end_hand()  acabou a mao: gasta uma da duracao, e a regra sai quando chega a zero

Depois de comecar, a regra vale nas maos seguintes desde o inicio, seja qual for o gatilho.
Se a mao acaba antes do gatilho, a regra continua esperando e nao gasta duracao.
"""

import random
from collections.abc import Mapping
from dataclasses import dataclass, replace

from engine.cards import SUITS
from engine.hand import HUMAN, Event, Hand

TRIGGERS = ("NEXT_HAND", "ON_FLOP", "ON_TURN", "ON_SHOWDOWN")
DURATIONS = (1, 2, 3)
MAX_RULES = 2

# Efeito -> (atinge um jogador so?, gatilhos permitidos)
_EARLY = ("NEXT_HAND", "ON_FLOP")
_BEFORE_SHOWDOWN = ("NEXT_HAND", "ON_FLOP", "ON_TURN")
EFFECTS = {
    "OPEN_HAND": (True, _BEFORE_SHOWDOWN),
    "THIRD_CARD": (True, _EARLY),
    "DEAD_SUIT": (False, _EARLY),  # o SDD limita ao flop; o dossie deixava em todos
    "UPSIDE_DOWN": (False, _EARLY),
    "SMALL_IS_BIG": (False, _EARLY),
    "BET_LID": (True, _BEFORE_SHOWDOWN),
    "TABLE_TAX": (True, _EARLY),
    "BOUNTY": (True, TRIGGERS),
}
NOT_TOGETHER = {"UPSIDE_DOWN", "SMALL_IS_BIG"}
AGAINST_TARGET = {"OPEN_HAND", "BET_LID", "TABLE_TAX", "BOUNTY"}

TAX_BLINDS = 2     # em big blinds
BOUNTY_BLINDS = 3


class InvalidRule(ValueError):
    """Proposta recusada. Nada muda na mesa."""


@dataclass(frozen=True)
class Evidence:
    signal: str
    value: int
    seat: int | None = None  # de quem e o sinal, quando e de alguem


@dataclass(frozen=True)
class Proposal:
    """O que o Dealer pede. O alvo e um papel na mesa, como CHIP_LEADER, e nao um lugar."""

    effect: str
    trigger: str
    target: str
    duration: int
    intent: str
    evidence: Evidence


@dataclass
class Rule:
    rule_id: str
    proposal: Proposal
    seat: int | None  # o lugar que tinha aquele papel no anuncio; None = todos
    suit: str | None
    hands_left: int
    active: bool = False

    @property
    def effect(self) -> str:
        return self.proposal.effect

    def announcement(self) -> dict:
        p = self.proposal
        return {
            "rule_id": self.rule_id, "effect": p.effect, "trigger": p.trigger,
            "target_seat": self.seat, "duration": p.duration, "intent": p.intent,
            "evidence": {"signal": p.evidence.signal, "value": p.evidence.value},
            "suit": self.suit,
        }

    def status(self) -> dict:
        return {"rule_id": self.rule_id, "hands_left": self.hands_left}


class RuleBook:
    def __init__(self, seed: int, big_blind: int = 20):
        self.live: list[Rule] = []  # valendo ou esperando o gatilho
        self.past: list[tuple[str, int | None]] = []  # tudo o que ja entrou: (efeito, lugar)
        self._rng = random.Random(seed)
        self._big_blind = big_blind
        self._count = 0
        self._hand = 0                       # ultima mao que acabou
        self._last_hand: dict[str, int] = {}  # efeito -> ultima mao em que valeu
        self._last_against_human = False

    # ---------- Conferidor ----------

    def problem(self, effect: str, trigger: str, target: str, duration: int,
                targets: Mapping[str, int]) -> str | None:
        """Por que a regra nao pode entrar agora, ou None se pode.

        `targets` diz quem tem cada papel: {"CHIP_LEADER": 2, ...}. Papel sem dono fica fora.
        """
        if effect not in EFFECTS:
            return f"efeito desconhecido: {effect}"
        one_player, triggers = EFFECTS[effect]
        if trigger not in triggers:
            return f"{effect} nao aceita o gatilho {trigger}"
        if duration not in DURATIONS:
            return f"duracao invalida: {duration}"
        if one_player != (target != "ALL"):
            return f"{effect} nao aceita o alvo {target}"
        if one_player and target not in targets:
            return f"ninguem na mesa e {target}"
        if len(self.live) >= MAX_RULES:
            return "ja ha 2 regras"
        live = {rule.effect for rule in self.live}
        if effect in live or self._last_hand.get(effect, -1) == self._hand:
            return f"{effect} se repetiria em maos seguidas"
        if effect in NOT_TOGETHER and live & NOT_TOGETHER:
            return "UPSIDE_DOWN e SMALL_IS_BIG nao valem juntas"
        if self._last_against_human and self._is_against_human(effect, targets.get(target)):
            return "duas regras seguidas contra a pessoa"
        return None

    def catalog(self, targets: Mapping[str, int]) -> list[tuple[str, str, str]]:
        """Tudo o que o Dealer pode escolher agora: (efeito, gatilho, alvo)."""
        return [
            (effect, trigger, target)
            for effect in EFFECTS for trigger in TRIGGERS for target in [*targets, "ALL"]
            if self.problem(effect, trigger, target, 1, targets) is None
        ]

    def propose(self, proposal: Proposal, targets: Mapping[str, int]) -> Rule:
        p = proposal
        if reason := self.problem(p.effect, p.trigger, p.target, p.duration, targets):
            raise InvalidRule(reason)
        self._count += 1
        seat = targets.get(p.target)
        rule = Rule(
            rule_id=f"r{self._count}",
            proposal=p,
            seat=seat,
            suit=self._rng.choice(SUITS) if p.effect == "DEAD_SUIT" else None,
            hands_left=p.duration,
        )
        self._last_against_human = self._is_against_human(p.effect, seat)
        self.live.append(rule)
        self.past.append((p.effect, seat))
        return rule

    @staticmethod
    def _is_against_human(effect: str, seat: int | None) -> bool:
        return seat == HUMAN and effect in AGAINST_TARGET

    # ---------- Durante a partida ----------

    def fire(self, trigger: str, hand: Hand) -> list[Event]:
        """Chegou um gatilho. Devolve o que mudou, para a tela mostrar."""
        events: list[Event] = []
        for rule in self.live:
            due = trigger == ("NEXT_HAND" if rule.active else rule.proposal.trigger)
            if due:
                rule.active = True
                events.append(("rule_active", rule.status()))
                events += self._apply(rule, hand)
        return events

    def _apply(self, rule: Rule, hand: Hand) -> list[Event]:
        match rule.effect:
            case "OPEN_HAND":
                return hand.open_hand(rule.seat)
            case "THIRD_CARD":
                return hand.deal_extra(rule.seat)
            case "TABLE_TAX":
                return hand.charge(rule.seat, TAX_BLINDS * self._big_blind)
            case "BET_LID":
                hand.limited_seat = rule.seat
            case "BOUNTY":
                hand.bounty = (rule.seat, BOUNTY_BLINDS * self._big_blind)
            case "DEAD_SUIT":
                hand.rules = replace(hand.rules, dead_suit=rule.suit)
            case "UPSIDE_DOWN":
                hand.rules = replace(hand.rules, upside_down=True)
            case "SMALL_IS_BIG":
                hand.rules = replace(hand.rules, small_is_big=True)
        return []

    def end_hand(self) -> list[Event]:
        self._hand += 1
        for rule in self.live:
            if rule.active:
                rule.hands_left -= 1
                self._last_hand[rule.effect] = self._hand
        expired = [rule for rule in self.live if not rule.hands_left]
        self.live = [rule for rule in self.live if rule.hands_left]
        return [("rule_expired", rule.status()) for rule in expired]

    def active(self) -> list[dict]:
        """Regras valendo, para o table_snapshot."""
        return [
            {**rule.announcement(), "hands_left": rule.hands_left}
            for rule in self.live if rule.active
        ]

    def waiting(self) -> list[Rule]:
        return [rule for rule in self.live if not rule.active]
