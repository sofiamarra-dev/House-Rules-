"""NPC provisorio, igual para os tres. As personalidades entram no lugar dele."""

import random
from collections.abc import Sequence

from engine.evaluator import NO_RULES, EvalRules
from engine.hand import Options
from npc.equity import equity


def choose(
    options: Options,
    cards: Sequence[str],
    board: Sequence[str],
    pot: int,
    rivals: Sequence[Sequence[str | None]],
    rng: random.Random,
    rules: EvalRules = NO_RULES,
    samples: int = 500,
) -> tuple[str, int]:
    """Devolve a jogada no formato do motor. `rivals` so tem o que ele pode ver."""
    chance = equity(cards, board, rivals, rng, rules, samples)
    fair = 1 / (len(rivals) + 1)  # a chance de cada um se todas as maos fossem iguais

    bluff = rng.random() < 0.05
    if options.max_raise and (bluff or (chance > 1.4 * fair and rng.random() < 0.5)):
        # Paga o que deve e sobe metade do pote, dentro do permitido
        half_pot = options.to_call + (pot + options.to_call) // 2
        return "raise", max(options.min_raise, min(half_pot, options.max_raise))
    if not options.to_call:
        return "check", 0
    # Vale pagar se a chance de ganhar cobre o preco.
    # Pagar 50 para disputar 200 no total custa 25%: com 30% de chance, vale.
    price = options.to_call / (pot + options.to_call)
    return ("call", 0) if chance >= price else ("fold", 0)
