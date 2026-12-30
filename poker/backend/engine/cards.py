"""Baralho com semente.

Carta e um texto de 2 letras, igual ao contrato: valor + naipe. "Td" = dez de ouros.
Naipes: s = espadas, h = copas, d = ouros, c = paus.
"""

import random

RANKS = "23456789TJQKA"
SUITS = "shdc"
ALL_CARDS = [rank + suit for rank in RANKS for suit in SUITS]


class Deck:
    """52 cartas embaralhadas. A mesma semente da sempre a mesma ordem.

    E o que permite repetir uma mao exatamente igual, para testar ou achar um erro.
    """

    def __init__(self, seed: int):
        self._cards = ALL_CARDS.copy()
        # Random proprio: outro sorteio do programa nao muda a ordem das cartas
        random.Random(seed).shuffle(self._cards)

    def __len__(self) -> int:
        return len(self._cards)

    def draw(self, count: int = 1) -> list[str]:
        """Tira cartas do topo. Elas saem do baralho e nao voltam."""
        if not 1 <= count <= len(self._cards):
            raise ValueError(f"nao da para tirar {count} de {len(self._cards)} cartas")
        drawn, self._cards = self._cards[:count], self._cards[count:]
        return drawn
