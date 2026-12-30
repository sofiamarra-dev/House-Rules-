"""Pergunta ao Ollama com respostas de uma lista fechada.

O modelo nunca escreve texto livre: a resposta e um JSON com um campo de opcoes, conferido
aqui de novo. Se ele demora, falha ou inventa, a resposta e None e o jogo segue.
"""

import asyncio
import json
import logging
import time
import urllib.request
from collections.abc import Sequence

log = logging.getLogger("uvicorn.error")

# 127.0.0.1, e nao localhost: no Windows, localhost pode tentar IPv6 antes e perder uns 2 s
URL = "http://127.0.0.1:11434/api/chat"


class Ollama:
    def __init__(self, model: str, timeout: float = 6):
        self.model = model
        self.timeout = timeout
        self.calls = 0
        self.latency_ms = 0

    async def pick(
        self, system: str, user: str, options: Sequence[str], temperature: float
    ) -> str | None:
        """Escolha do modelo entre `options`, ou None se nao deu tempo ou veio errado."""
        self.calls += 1
        start = time.perf_counter()
        try:
            async with asyncio.timeout(self.timeout):
                text = await asyncio.to_thread(
                    self._ask, system, user, options, temperature, self.timeout
                )
            choice = json.loads(text)["choice"]
        except (TimeoutError, OSError, ValueError, KeyError, TypeError) as error:
            log.warning("modelo sem resposta util: %s %s", type(error).__name__, error)
            return None
        finally:
            self.latency_ms = round(1000 * (time.perf_counter() - start))
        return choice if choice in options else None

    async def warm_up(self, system: str) -> None:
        """Carrega o modelo e le a instrucao antes da partida.

        A primeira pergunta leva uns 7 s, acima do limite. Esta resposta e jogada fora.
        """
        try:
            await asyncio.to_thread(self._ask, system, "Teste.", ["OK"], 0, 120)
            log.info("modelo %s carregado", self.model)
        except (OSError, ValueError, KeyError) as error:
            log.warning("sem o modelo %s (%s): o jogo segue com os pontos por if",
                        self.model, error)

    def _ask(
        self, system: str, user: str, options: Sequence[str], temperature: float, timeout: float
    ) -> str:
        reply = self._post({
            "model": self.model,
            "messages": [
                {"role": "system", "content": system}, {"role": "user", "content": user},
            ],
            "think": False,  # pensando, ele escreve demais e estoura o tempo
            "format": {
                "type": "object",
                "properties": {"choice": {"type": "string", "enum": list(options)}},
                "required": ["choice"],
            },
            "options": {"temperature": temperature, "num_predict": 40},
        }, timeout)
        return reply["message"]["content"]

    @staticmethod
    def _post(body: dict, timeout: float) -> dict:
        request = urllib.request.Request(
            URL, json.dumps({**body, "stream": False, "keep_alive": "30m"}).encode(),
            {"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=timeout) as reply:
            return json.load(reply)
