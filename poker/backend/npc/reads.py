"""O que a mesa mostrou sobre cada jogador: entra muito? aposta muito? foge de aposta?

So usa jogadas que todos viram. Com poucas maos, o numero medido e misturado ao de um jogador
comum. Exemplo: quem entrou na unica mao que jogou nao vira "entra em 100%", e sim 52%.
"""

from collections import Counter

from engine.hand import Hand
from rules.history import caught_bluffing, moves

# Jogador comum, e quantas observacoes ele vale na mistura
ENTERS, AGGRESSION, FOLDS = 0.4, 0.35, 0.4
WEIGHT = 4


class Reads:
    def __init__(self):
        self._hands = 0
        self._seen = Counter()  # (o que fez, lugar) -> vezes

    def record(self, hand: Hand) -> None:
        """Anota uma mao que acabou."""
        self._hands += 1
        entered = set()
        for move in moves(hand):
            if move.kind in ("call", "raise") and move.street == "preflop":
                entered.add(move.seat)
            self._seen[move.kind, move.seat] += 1
            if move.facing:
                self._seen["faced", move.seat] += 1
        for seat in entered:
            self._seen["entered", seat] += 1
        for seat in caught_bluffing(hand):
            self._seen["bluff", seat] += 1

    def _rate(self, times: int, total: int, normal: float) -> float:
        return (times + normal * WEIGHT) / (total + WEIGHT)

    def enters(self, seat: int) -> float:
        return self._rate(self._seen["entered", seat], self._hands, ENTERS)

    def aggression(self, seat: int) -> float:
        raises = self._seen["raise", seat]
        return self._rate(raises, raises + self._seen["call", seat], AGGRESSION)

    def folds(self, seat: int) -> float:
        """De cada aposta que enfrentou, quantas largou."""
        return self._rate(self._seen["fold", seat], self._seen["faced", seat], FOLDS)

    def style(self, seat: int) -> str:
        """Etiqueta da fita: como a pessoa jogou, nos nomes do contrato."""
        if self._seen["bluff", seat] >= 2:
            return "BLUFFER"
        if self.enters(seat) < 0.35:
            return "ROCK"
        if self.aggression(seat) >= 0.5:
            return "AGGRESSIVE"
        return "CALLER" if self.aggression(seat) < 0.3 else "ADAPTIVE"

    def summary(self, seat: int) -> str:
        """Os numeros em uma frase, para o Dealer. So o que todos viram."""
        def times(what: str) -> int:
            return self._seen[what, seat]
        return (f"entrou em {times('entered')} de {self._hands} mãos, aumentou "
                f"{times('raise')} vezes, desistiu {times('fold')}, foi pega blefando "
                f"{times('bluff')}")

    def looseness(self, seat: int) -> float:
        """0 = comum. Positivo: aposta com qualquer coisa. Negativo: so aposta com mao boa."""
        wild = (self.enters(seat) - ENTERS) + (self.aggression(seat) - AGGRESSION)
        return max(-0.6, min(0.8, wild + 0.2 * self._seen["bluff", seat]))


NO_READS = Reads()
