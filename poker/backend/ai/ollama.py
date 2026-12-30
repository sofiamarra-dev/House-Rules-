"""Pergunta ao Ollama com respostas de uma lista fechada.

O modelo nunca escreve texto livre: a resposta e um JSON que so pode trazer uma das opcoes,
conferido aqui de novo. Se ele demora, falha ou inventa, sai um NoAnswer e o jogo segue.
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


class NoAnswer(Exception):
    """O modelo nao deu uma resposta util. `status` e o nome da falha no contrato."""

    def __init__(self, status: str, why: str):
        super().__init__(f"{status}: {why}")
        self.status = status


class Ollama:
    def __init__(self, model: str, timeout: float = 6):
        self.model = model
        self.timeout = timeout
        self.calls = 0
        self.latency_ms = 0

    async def pick(
        self, system: str, user: str, options: Sequence[str], temperature: float,
        timeout: float | None = None, field: str | None = None,
    ) -> str:
        """Escolha do modelo entre `options`. Levanta NoAnswer se demorou ou veio errado.

        Com `field`, a resposta vem como {"choice": "GASP"}; sem ele, so "GASP". O curto poupa
        mais de 1 s, mas muda as escolhas do modelo: teste antes de trocar.
        """
        timeout = timeout or self.timeout
        self.calls += 1
        start = time.perf_counter()
        try:
            async with asyncio.timeout(timeout):
                text = await asyncio.to_thread(
                    self._ask, system, user, options, temperature, timeout, field
                )
            choice = json.loads(text)
            if field:
                choice = choice[field]
            if choice not in options:
                raise ValueError(f"fora da lista: {text:.80}")
        except OSError as error:  # demorou, ou o Ollama esta fechado
            raise NoAnswer("timeout", f"{type(error).__name__} {error}") from error
        except (ValueError, KeyError, TypeError) as error:
            raise NoAnswer("invalid", f"{type(error).__name__} {error}") from error
        finally:
            self.latency_ms = round(1000 * (time.perf_counter() - start))
        return choice

    async def warm_up(self, system: str) -> None:
        """Carrega o modelo e le a instrucao antes da partida.

        A primeira pergunta leva uns 7 s, acima do limite. Esta resposta e jogada fora.
        """
        try:
            await asyncio.to_thread(self._ask, system, "Teste.", ["OK"], 0, 120)
            log.info("modelo %s pronto", self.model)
        except (OSError, ValueError, KeyError) as error:
            log.warning("sem o modelo %s (%s): pontos por if e nenhuma regra nova",
                        self.model, error)

    def _ask(
        self, system: str, user: str, options: Sequence[str], temperature: float, timeout: float,
        field: str | None = None,
    ) -> str:
        answer = {"type": "string", "enum": list(options)}
        if field:
            answer = {"type": "object", "properties": {field: answer}, "required": [field]}
        reply = self._post({
            "model": self.model,
            "messages": [
                {"role": "system", "content": system}, {"role": "user", "content": user},
            ],
            "think": False,  # pensando, ele escreve demais e estoura o tempo
            "format": answer,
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
