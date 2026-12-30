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
    rivals: int,
    rng: random.Random,
    rules: EvalRules = NO_RULES,
    samples: int = 500,
) -> float:
    """De 0 a 1. So recebe as cartas do proprio jogador e as da mesa."""
    known = {*cards, *board}
    unseen = [card for card in ALL_CARDS if card not in known]
    missing = 5 - len(board)
    total = 0.0
    for _ in range(samples):
        drawn = rng.sample(unseen, missing + 2 * rivals)
        full = [*board, *drawn[:missing]]
        mine = evaluate([*cards, *full], rules).score
        others = [
            evaluate([*drawn[i:i + 2], *full], rules).score
            for i in range(missing, len(drawn), 2)
        ]
        best = max(others)
        if mine > best:
            total += 1
        elif mine == best:
            total += 1 / (1 + others.count(best))  # empate divide o pote
    return total / samples
