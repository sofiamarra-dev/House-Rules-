"""Servidor do jogo.

Rode em poker/backend:  python -m uvicorn server.app:app --port 8000
Tela:                   http://localhost:5173/?mode=live

Com HOUSE_AUTOPLAY=1, o computador joga pela pessoa. Serve para ver a mesa andar enquanto a
tela ainda nao tem botoes.
"""

import asyncio
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect

from server.config import Config
from server.contract import ROOT
from server.table import Table


def create_app(config: Config) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.table = Table(config)
        yield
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


app = create_app(Config(
    autoplay=os.environ.get("HOUSE_AUTOPLAY") == "1",
    recordings=ROOT / "replays" / "live",
))
