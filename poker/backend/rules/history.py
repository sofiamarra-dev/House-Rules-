"""Memoria da mesa: mede os sinais e diz quem tem cada papel (lider, mais desistiu...).

So usa o que qualquer pessoa na mesa viu. Nenhuma carta escondida entra aqui.
"""

from collections import Counter, deque
from collections.abc import Sequence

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

        bet_after_flop, street = set(), "preflop"
        for type_, payload in hand.events:
            if type_ == "hand_started":
                small, big = payload["blinds"]
                button, bet_to = payload["button"], big
                paid = Counter({(button + 1) % SEATS: small, (button + 2) % SEATS: big})
            elif type_ == "street":
                street, bet_to, paid = payload["name"], 0, Counter()
            elif type_ == "action":
                seat = payload["seat"]
                paid[seat] += payload["amount"]
                # All-in tambem serve para pagar: so e agressao se subiu a aposta
                raised = payload["kind"] in ("bet", "raise") or (
                    payload["kind"] == "all_in" and paid[seat] > bet_to
                )
                if raised:
                    bet_to = max(bet_to, paid[seat])
                    self._last_aggressor = seat
                    if street != "preflop":
                        bet_after_flop.add(seat)
            elif type_ == "pot_awarded":
                winners = {w["seat"] for w in payload["winners"]}
                self._last_pot = sum(w["amount"] for w in payload["winners"])
                showdown = payload["hand_name"] is not None
        self._quiet_hands = 0 if showdown else self._quiet_hands + 1
        self._bluffed.append({
            seat for seat in bet_after_flop - folded - winners
            if showdown and _had_nothing(hand, seat)
        })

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
        bluffs = max(Counter(s for hand in self._bluffed for s in hand).values(), default=0)
        folds = max(self._fold_streak)
        pot = self._last_pot // self._big_blind
        short = min(stacks)
        checks = [
            ("LEADER_DOMINANCE", leader, leader >= LEADER_PERCENT),
            ("BLUFF_STREAK", bluffs, bluffs >= BLUFFS),
            ("FOLD_STREAK", folds, folds >= FOLDS),
            ("BIG_POT", pot, pot >= BIG_POT_BLINDS),
            ("SHORT_STACK", short, short <= SHORT_BLINDS * self._big_blind),
            ("NO_SHOWDOWN", self._quiet_hands, self._quiet_hands >= NO_SHOWDOWN_HANDS),
        ]
        return [Evidence(name, value) for name, value, fired in checks if fired]


def _had_nothing(hand: Hand, seat: int) -> bool:
    """Blefe: as cartas do jogador nao formaram nada alem do que ja estava na mesa."""
    mine = evaluate([*hand.players[seat].cards, *hand.board])
    return mine.name == evaluate(hand.board).name and mine.name in ("HIGH CARD", "PAIR", "TWO PAIR")
