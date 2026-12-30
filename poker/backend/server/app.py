"""Servidor do jogo.

Rode em poker/backend:  python -m uvicorn server.app:app --port 8000
Tela:                   http://localhost:5173/?mode=live

Com HOUSE_AUTOPLAY=1, o computador joga pela pessoa. Serve para ver a mesa andar enquanto a
tela ainda nao tem botoes. Com HOUSE_RANDOM_RULES=1, um sorteio faz o papel do Dealer, so
para testar as regras.

A plateia e o Dealer usam o Ollama com o modelo de HOUSE_MODEL. Sem ele, os pontos saem por
`if` e nao entra regra nova.
"""

import asyncio
import os
import random
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect

from ai.ollama import Ollama
from audience.crowd import Crowd
from dealer.ai_dealer import AiDealer
from dealer.random_dealer import RandomDealer
from server.config import Config
from server.contract import ROOT
from server.table import Dealer, Table


async def _warm_up(*players: Dealer | Crowd | None) -> None:
    for player in players:
        if player and player.model:
            await player.warm_up()


def create_app(
    config: Config, dealer: Dealer | None = None, crowd: Crowd | None = None
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.table = Table(config, dealer=dealer, crowd=crowd)
        warming = asyncio.create_task(_warm_up(crowd, dealer))
        yield
        warming.cancel()
        app.state.table.close()

    app = FastAPI(lifespan=lifespan)

    @app.websocket("/ws")
    async def ws(socket: WebSocket):
        await socket.accept()
        table: Table = socket.app.state.table
        screen = table.subscribe()

        async def send():
            while True:
                await socket.send_text(await screen.get())

        sender = asyncio.create_task(send())
        try:
            while True:
                table.receive(await socket.receive_text())
        except (WebSocketDisconnect, KeyError):  # KeyError: veio binario em vez de texto
            pass
        finally:
            sender.cancel()
            table.unsubscribe(screen)

    return app


model = Ollama(os.environ.get("HOUSE_MODEL", "qwen3.5:4b"))
app = create_app(
    Config(
        autoplay=os.environ.get("HOUSE_AUTOPLAY") == "1",
        recordings=ROOT / "replays" / "live",
    ),
    dealer=RandomDealer(random.randrange(2**31))
    if os.environ.get("HOUSE_RANDOM_RULES") == "1" else AiDealer(model),
    crowd=Crowd(model),
)
