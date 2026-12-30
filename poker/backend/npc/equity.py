"""Chance de ganhar, por simulacao (Monte Carlo).

Nao da para saber as cartas dos outros. Entao a conta sorteia centenas de finais possiveis
para a mao e ve em quantos ela ganha. Com 350 vitorias em 500, a chance e 70%.
"""

import random
from collections.abc import Sequence

from engine.cards import ALL_CARDS
from engine.evaluator import NO_RULES, EvalRules, evaluate


def equity(
    cards: Sequence[str],
    board: Sequence[str],
    rivals: Sequence[Sequence[str | None]],
    rng: random.Random,
    rules: EvalRules = NO_RULES,
    samples: int = 500,
) -> float:
    """De 0 a 1.

    `rivals` traz as cartas de cada adversario como o jogador as ve: [None, None] se estao
    viradas, os valores se uma regra abriu, 3 cartas se ele recebeu EXTRA CARD.
    """
    known = {*cards, *board, *(c for rival in rivals for c in rival if c)}
    unseen = [card for card in ALL_CARDS if card not in known]
    missing = 5 - len(board)
    hidden = sum(card is None for rival in rivals for card in rival)
    total = 0.0
    for _ in range(samples):
        drawn = rng.sample(unseen, missing + hidden)
        full = [*board, *drawn[:missing]]
        mine = evaluate([*cards, *full], rules).score
        guess = iter(drawn[missing:])
        others = [
            evaluate([*(card or next(guess) for card in rival), *full], rules).score
            for rival in rivals
        ]
        best = max(others)
        if mine > best:
            total += 1
        elif mine == best:
            total += 1 / (1 + others.count(best))  # empate divide o pote
    return total / samples
