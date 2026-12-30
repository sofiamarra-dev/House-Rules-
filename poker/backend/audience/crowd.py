"""A plateia: transforma a historia da mao em reacao e em audiencia."""

import logging
from dataclasses import dataclass

from ai.ollama import NoAnswer, Ollama
from audience.story import Story

log = logging.getLogger("uvicorn.error")

POINTS = {"BORED": -5, "MEH": 0, "LAUGH": 5, "GASP": 15, "OVATION": 25}
CALM = ("BORED", "MEH", "LAUGH")  # o que cabe em uma mao morna
TEMPERATURE = 0.2                 # testada: com 0,7 a mesma historia varia demais

# Plano B, por `if`, para quando a IA nao responde a tempo
FALLBACK = {
    "fold_early": -5, "fold_late": 0, "showdown": 5, "win": 10, "caught": 15,
    "all_in": 25, "win_bluff": 25,
}

PROMPT = """Você é a plateia de um programa noturno de poker. Você quer espetáculo, não poker \
bem jogado.
Leia o que aconteceu com o jogador nesta mão e reaja.

A plateia adora: coragem sem motivo, virada improvável, ironia e vergonha alheia.
A plateia odeia: jogada segura, resultado óbvio e a mesma piada repetida.

Escolha a reação:
- BORED: dormiu
- MEH: nem ligou
- LAUGH: riu
- GASP: prendeu a respiração
- OVATION: levantou e aplaudiu. Só para algo raro."""


class Crowd:
    def __init__(self, model: Ollama):
        self.model = model

    async def warm_up(self) -> None:
        await self.model.warm_up(PROMPT)

    async def react(self, story: Story) -> str | None:
        """Uma reacao da lista, ou None se o modelo falhou."""
        options = CALM if story.dull else tuple(POINTS)
        try:
            # Sem o campo, a resposta sai em 2 s em vez de 3, mas quase tudo vira GASP
            return await self.model.pick(
                PROMPT, story.text, options, TEMPERATURE, field="choice")
        except NoAnswer as error:
            log.warning("plateia sem resposta: %s", error)
            return None


@dataclass
class Audience:
    """Comeca em 50. Com 100 a pessoa escapa; com 0, sai do ar."""

    value: int = 50
    goal: int = 100

    def add(self, reaction: str | None, story: Story, last_play: str | None) -> dict:
        """Soma os pontos da mao e devolve o payload de audience_changed."""
        if reaction:
            points = POINTS[reaction]
        else:
            points = FALLBACK[story.play]
            if points > 0 and story.play == last_play:
                points = 0  # a mesma graca duas vezes seguidas nao vale nada
        before = self.value
        self.value = max(0, min(self.goal, self.value + points))
        return {
            "value": self.value, "goal": self.goal, "change": self.value - before,
            "reaction": reaction,
        }
