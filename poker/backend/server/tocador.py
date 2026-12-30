"""Tocador de gravacao: manda uma partida gravada para o front, como se fosse o jogo ao vivo.

Serve para provar que o front entende o contrato antes de o motor existir.

Rode nesta pasta:  python -m uvicorn tocador:app --port 8000
"""

import asyncio
import json
import sys
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect

CONTRATO = Path(__file__).resolve().parents[2] / "contract"
sys.path.append(str(CONTRATO))
from mensagens import server_message  # noqa: E402

GRAVACOES = ["exemplo_1_mao_normal.jsonl", "exemplo_2_regra_no_flop.jsonl"]

# O front ainda desconta os blinds sozinho no hand_started. Se ele passar a
# tratar o post_blind, troque para True.
FRONT_TRATA_POST_BLIND = False

app = FastAPI()


def carregar():
    """Junta as gravacoes em uma so, com seq e t continuos. Linha errada para aqui."""
    fita, inicio = [], 0
    for nome in GRAVACOES:
        linhas = (CONTRATO / nome).read_text(encoding="utf-8").splitlines()
        mensagens = [server_message.validate_json(linha).model_dump() for linha in linhas]
        for m in mensagens:
            if m["type"] == "action" and m["payload"]["kind"] == "post_blind":
                if not FRONT_TRATA_POST_BLIND:
                    continue
            fita.append({**m, "seq": len(fita), "t": inicio + m["t"]})
        inicio = fita[-1]["t"] + 4000
    return fita


FITA = carregar()


async def tocar(ws):
    relogio = asyncio.get_running_loop()
    comeco = relogio.time()
    for msg in FITA:
        espera = comeco + msg["t"] / 1000 - relogio.time()
        await asyncio.sleep(max(0, espera))
        await ws.send_text(json.dumps(msg))
        print(f"{msg['seq']:>3}  {msg['t'] / 1000:6.1f}s  {msg['type']}", flush=True)
    print("Fim da gravacao. Aperte R duas vezes no front para ver de novo.", flush=True)


@app.websocket("/ws")
async def conversa(ws: WebSocket):
    await ws.accept()
    toca = asyncio.create_task(tocar(ws))
    try:
        while True:  # mantem aberto e mostra o que o front mandar
            print("O front mandou:", await ws.receive_text(), flush=True)
    except WebSocketDisconnect:
        print("O front desconectou", flush=True)
    finally:
        toca.cancel()
