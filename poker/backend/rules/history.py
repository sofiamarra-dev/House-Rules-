"""Memoria da mesa: mede os sinais e diz quem tem cada papel (lider, mais desistiu...).

So usa o que qualquer pessoa na mesa viu. Nenhuma carta escondida entra aqui.
"""

from collections import Counter, deque
from collections.abc import Iterator, Sequence
from dataclasses import dataclass

from engine.evaluator import evaluate
from engine.hand import SEATS, Hand
from rules.book import Evidence

WINDOW = 10  # maos lembradas

LEADER_PERCENT = 40
BLUFFS = 2
FOLDS = 3
BIG_POT_BLINDS = 40
SHORT_BLINDS = 20
NO_SHOWDOWN_HANDS = 3


@dataclass(frozen=True)
class Move:
    street: str
    seat: int
    kind: str      # fold, check, call ou raise (bet e all-in que sobe contam como raise)
    facing: bool   # havia aposta a pagar


class History:
    def __init__(self, big_blind: int = 20):
        self._big_blind = big_blind
        self._folded: deque[set[int]] = deque(maxlen=WINDOW)   # quem desistiu em cada mao
        self._bluffed: deque[set[int]] = deque(maxlen=WINDOW)  # quem foi pego blefando
        self._fold_streak = [0] * SEATS
        self._quiet_hands = 0  # maos seguidas sem showdown
        self._last_aggressor: int | None = None
        self._last_pot = 0

    def record(self, hand: Hand) -> None:
        """Anota uma mao que acabou."""
        folded = {p.seat for p in hand.players if p.folded}
        self._folded.append(folded)
        for seat in range(SEATS):
            self._fold_streak[seat] = self._fold_streak[seat] + 1 if seat in folded else 0

        for move in moves(hand):
            if move.kind == "raise":
                self._last_aggressor = move.seat
        award = next(p for t, p in hand.events if t == "pot_awarded")
        self._last_pot = sum(w["amount"] for w in award["winners"])
        self._quiet_hands = 0 if award["hand_name"] else self._quiet_hands + 1
        self._bluffed.append(caught_bluffing(hand))

    def targets(self, stacks: Sequence[int]) -> dict[str, int]:
        """Quem tem cada papel agora. No empate, o menor lugar."""
        seats = range(SEATS)
        found = {
            "CHIP_LEADER": max(seats, key=lambda s: stacks[s]),
            "SHORT_STACK": min(seats, key=lambda s: stacks[s]),
        }
        if self._last_aggressor is not None:
            found["LAST_AGGRESSOR"] = self._last_aggressor
        for name, hands in (("TOP_BLUFFER", self._bluffed), ("TOP_FOLDER", self._folded)):
            count = Counter(seat for hand in hands for seat in hand)
            if count:
                found[name] = max(seats, key=lambda s: count[s])
        return found

    def signals(self, stacks: Sequence[int]) -> list[Evidence]:
        """Sinais que dispararam, com o numero que aparece na tela."""
        leader = 100 * max(stacks) // sum(stacks)
        caught = Counter(s for hand in self._bluffed for s in hand)
        bluffs = [caught[seat] for seat in range(SEATS)]
        folds = self._fold_streak
        pot = self._last_pot // self._big_blind
        short = min(stacks)
        checks = [
            ("LEADER_DOMINANCE", leader, leader >= LEADER_PERCENT, stacks.index(max(stacks))),
            ("BLUFF_STREAK", max(bluffs), max(bluffs) >= BLUFFS, bluffs.index(max(bluffs))),
            ("FOLD_STREAK", max(folds), max(folds) >= FOLDS, folds.index(max(folds))),
            ("BIG_POT", pot, pot >= BIG_POT_BLINDS, None),
            ("SHORT_STACK", short, short <= SHORT_BLINDS * self._big_blind, stacks.index(short)),
            ("NO_SHOWDOWN", self._quiet_hands, self._quiet_hands >= NO_SHOWDOWN_HANDS, None),
        ]
        return [Evidence(name, value, seat) for name, value, fired, seat in checks if fired]


def moves(hand: Hand) -> Iterator[Move]:
    """As jogadas da mao, ja classificadas."""
    street = "preflop"
    for type_, payload in hand.events:
        if type_ == "hand_started":
            small, big = payload["blinds"]
            button, bet_to = payload["button"], big
            paid = Counter({(button + 1) % SEATS: small, (button + 2) % SEATS: big})
        elif type_ == "street":
            street, bet_to, paid = payload["name"], 0, Counter()
        elif type_ == "action":
            seat, kind = payload["seat"], payload["kind"]
            facing = bet_to > paid[seat]
            paid[seat] += payload["amount"]
            if kind == "bet" or (kind == "all_in" and paid[seat] > bet_to):
                kind = "raise"
            elif kind == "all_in":  # all-in tambem serve so para pagar
                kind = "call"
            bet_to = max(bet_to, paid[seat])
            yield Move(street, seat, kind, facing)


def caught_bluffing(hand: Hand) -> set[int]:
    """Quem apostou depois do flop, perdeu no showdown e nao tinha nada."""
    award = next(p for t, p in hand.events if t == "pot_awarded")
    if not award["hand_name"]:
        return set()
    winners = {w["seat"] for w in award["winners"]}
    bet = {m.seat for m in moves(hand) if m.kind == "raise" and m.street != "preflop"}
    return {
        seat for seat in bet - winners
        if not hand.players[seat].folded and _had_nothing(hand, seat)
    }


def _had_nothing(hand: Hand, seat: int) -> bool:
    """Blefe: as cartas do jogador nao formaram nada alem do que ja estava na mesa."""
    mine = evaluate([*hand.players[seat].cards, *hand.board])
    return mine.name == evaluate(hand.board).name and mine.name in ("HIGH CARD", "PAIR", "TWO PAIR")
