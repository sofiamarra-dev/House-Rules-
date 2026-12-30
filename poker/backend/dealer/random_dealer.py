"""Dealer que sorteia. NAO vai para a demo.

Serve para ver as regras na tela antes de a IA entrar e, depois, para comparar com ela no
teste "tire a IA".
"""

import asyncio
import random

from dealer.situation import Situation
from rules.book import DURATIONS, Proposal


class RandomDealer:
    model = None

    def __init__(self, seed: int, think: float = 2):
        self._rng = random.Random(seed)
        self._think = think

    async def choose(self, table: Situation) -> Proposal | None:
        await asyncio.sleep(self._think)
        catalog = table.catalog
        if not catalog:
            return None
        # Primeiro o efeito, para um com muitos alvos possiveis nao sair mais que os outros
        effect = self._rng.choice(sorted({option[0] for option in catalog}))
        _, trigger, target = self._rng.choice([o for o in catalog if o[0] == effect])
        return Proposal(
            effect=effect, trigger=trigger, target=target,
            duration=self._rng.choice(DURATIONS), intent="RAISE_STAKES",
            evidence=self._rng.choice(table.signals or [table.leader()]),
        )
