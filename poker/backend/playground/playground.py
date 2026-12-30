"""Playground do Dealer: teste o modelo sem precisar do jogo pronto.

Rode nesta pasta:  python -m uvicorn playground:app --port 8001
Abra:              http://localhost:8001
"""

import json
import random
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

PASTA = Path(__file__).parent
sys.path.append(str(PASTA.parents[1] / "contract"))
from mensagens import server_message  # noqa: E402  (o contrato oficial)

# 127.0.0.1, e nao localhost: no Windows, localhost pode tentar IPv6 antes e perder uns 2 s
OLLAMA = "http://127.0.0.1:11434"
FICHAS = 2000
BIG_BLIND = 20
LUGARES = ["PESSOA", "OTTO", "NINA", "IRIS"]

# O que pode ter acontecido em uma mao. "fichas" e um valor de exemplo.
JOGADAS = {
    "desistiu":        {"texto": "Desistiu antes do flop", "fichas": -10, "desistiu": 1},
    "pagou_perdeu":    {"texto": "Só pagou as apostas e perdeu", "fichas": -120, "jogou": 1},
    "pagou_ganhou":    {"texto": "Só pagou as apostas e ganhou", "fichas": 150, "jogou": 1, "ganhou": 1},
    "aumentou_ganhou": {"texto": "Aumentou e ganhou", "fichas": 210, "jogou": 1, "aumentou": 1, "ganhou": 1},
    "blefe_certo":     {"texto": "Blefou e todos desistiram", "fichas": 60, "jogou": 1, "aumentou": 1, "ganhou": 1},
    "blefe_pego":      {"texto": "Blefou e foi pego", "fichas": -240, "jogou": 1, "aumentou": 1, "blefe_pego": 1},
    "all_in_ganhou":   {"texto": "Foi all-in e ganhou", "fichas": 450, "jogou": 1, "all_in": 1, "ganhou": 1},
}

PROMPT_OBJETIVO = """Voce e o Dealer, o anfitriao de um programa de poker caotico.
Voce observou uma pessoa jogar 3 maos. Escolha o objetivo que ela precisa cumprir para escapar.
Escolha o que mais tira essa pessoa da zona de conforto.

Objetivos:
- WIN_HANDS: vencer 2 maos. Obriga a entrar no jogo.
- DOUBLE_UP: chegar a 4000 fichas. Obriga a arriscar fichas.
- SURVIVE: chegar ao fim com 400 fichas a mais que agora. Obriga a ter paciencia.
- KNOCKOUT:NOME: zerar as fichas desse adversario. Obriga a enfrentar alguem.

Em "evidencia", diga qual dado mais pesou na escolha."""

PROMPT_REGRA = """Voce e o Dealer, o anfitriao de um programa de poker caotico.
Escolha a proxima regra para deixar o show divertido e imprevisivel.
Reaja ao que esta acontecendo na mesa. Nao ataque sempre a mesma pessoa.

Efeitos (depois dos dois pontos vem quem e atingido):
- OPEN_HAND: joga com as cartas abertas
- THIRD_CARD: recebe uma carta extra (ajuda)
- BET_LID: so pode apostar ate metade do pote
- TABLE_TAX: paga 40 fichas ao pote
- BOUNTY: quem vencer esse jogador ganha um premio
- DEAD_SUIT: um naipe deixa de valer, para todos
- UPSIDE_DOWN: a pior mao vence, para todos
- SMALL_IS_BIG: par ganha de flush, para todos
- PASS: nenhuma regra agora

Em "sinal", diga qual fato da mesa mais pesou na escolha."""

app = FastAPI()


class Pedido(BaseModel):
    modo: str = "objetivo"          # "objetivo" ou "regra"
    modelo: str
    prompt: str
    temperatura: float = 0.7
    pensar: bool = False
    maos: list[str] = []            # modo objetivo
    em_frases: bool = False         # modo objetivo: numeros ou frases
    fichas: list[int] = []          # modo regra: pessoa, otto, nina, iris
    blefes_pegos: int = 0
    folds_seguidos: int = 0
    maior_pote: int = 0
    ultima_regra: str = ""


# ---------- Passo 2: o BACKEND conta. Aqui nao tem IA. ----------

def contar_maos(maos):
    soma = lambda chave: sum(JOGADAS[m].get(chave, 0) for m in maos)
    return {
        "maos_observadas": len(maos),
        "desistiu": soma("desistiu"),
        "entrou_no_jogo": soma("jogou"),
        "aumentou_a_aposta": soma("aumentou"),
        "foi_all_in": soma("all_in"),
        "blefes_pegos": soma("blefe_pego"),
        "maos_ganhas": soma("ganhou"),
        "fichas_agora": FICHAS + soma("fichas"),
    }


def em_frases(f):
    """Os mesmos fatos, com a comparacao pronta. Nao diz se a pessoa e agressiva ou medrosa."""
    total, jogou = f["maos_observadas"], f["entrou_no_jogo"]
    lucro = f["fichas_agora"] - FICHAS
    frases = [
        f"A pessoa desistiu de {f['desistiu']} das {total} maos.",
        f"Ela disputou {jogou} das {total} maos.",
    ]
    if jogou:
        ataques = f["aumentou_a_aposta"] + f["foi_all_in"]
        frases.append(f"Quando disputou, atacou (aumentou ou foi all-in) em {ataques} e so pagou em {jogou - ataques}.")
    frases.append(f"Apostou todas as fichas {f['foi_all_in']} vez(es)." if f["foi_all_in"]
                  else "Nunca apostou todas as fichas.")
    if f["blefes_pegos"]:
        frases.append(f"Foi pega blefando {f['blefes_pegos']} vez(es).")
    frases.append(f"Ganhou {f['maos_ganhas']} maos.")
    frases.append(f"Comecou com {FICHAS} fichas e tem {f['fichas_agora']} "
                  f"({'lucro' if lucro >= 0 else 'prejuizo'} de {abs(lucro)}).")
    return "\n".join(frases)


def medir_mesa(p):
    """Sinais do dossie. So entra na lista o que passou do limite."""
    total = sum(p.fichas) or 1
    lider = max(range(4), key=lambda i: p.fichas[i])
    curto = min(range(4), key=lambda i: p.fichas[i])
    sinais = {}
    pct = round(100 * p.fichas[lider] / total)
    if pct >= 40:
        sinais["LEADER_DOMINANCE"] = {"quem": LUGARES[lider], "valor": pct, "lugar": lider}
    if p.fichas[curto] <= 20 * BIG_BLIND:
        sinais["SHORT_STACK"] = {"quem": LUGARES[curto], "valor": p.fichas[curto], "lugar": curto}
    if p.blefes_pegos >= 2:
        sinais["BLUFF_STREAK"] = {"quem": "PESSOA", "valor": p.blefes_pegos, "lugar": 0}
    if p.folds_seguidos >= 3:
        sinais["FOLD_STREAK"] = {"quem": "PESSOA", "valor": p.folds_seguidos, "lugar": 0}
    if p.maior_pote >= 40 * BIG_BLIND:
        sinais["BIG_POT"] = {"quem": "MESA", "valor": p.maior_pote // BIG_BLIND, "lugar": None}
    return sinais


# ---------- Passo 3: o que o modelo recebe e o que ele PODE responder ----------

def montar_objetivo(p):
    fatos = contar_maos(p.maos)
    opcoes = ["WIN_HANDS", "DOUBLE_UP", "SURVIVE"] + [f"KNOCKOUT:{n}" for n in LUGARES[1:]]
    evidencias = {
        "FOLDS": fatos["desistiu"], "RAISES": fatos["aumentou_a_aposta"],
        "ALL_INS": fatos["foi_all_in"], "HANDS_PLAYED": fatos["entrou_no_jogo"],
    }
    evidencias = {k: v for k, v in evidencias.items() if v > 0}
    campos = {
        "evidencia": {"type": "string", "enum": list(evidencias)},
        "escolha": {"type": "string", "enum": opcoes},
    }
    return fatos, evidencias, opcoes, campos


def montar_regra(p):
    sinais = medir_mesa(p)
    um_jogador = ["OPEN_HAND", "THIRD_CARD", "BET_LID", "TABLE_TAX", "BOUNTY"]
    todos = ["DEAD_SUIT", "UPSIDE_DOWN", "SMALL_IS_BIG"]
    opcoes = [f"{e}:{n}" for e in um_jogador if e != p.ultima_regra for n in LUGARES]
    opcoes += [f"{e}:ALL" for e in todos if e != p.ultima_regra] + ["PASS"]
    fatos = {
        "fichas": dict(zip(LUGARES, p.fichas)),
        "sinais": {k: {"quem": v["quem"], "valor": v["valor"]} for k, v in sinais.items()},
        "ultima_regra": p.ultima_regra or "nenhuma",
    }
    campos = {
        "sinal": {"type": "string", "enum": list(sinais)},
        "intencao": {"type": "string", "enum": [
            "PUNISH_LEADER", "RESCUE_SHORT", "EXPOSE", "RAISE_STAKES", "COOL_DOWN"]},
        "escolha": {"type": "string", "enum": opcoes},
    }
    return fatos, sinais, opcoes, campos


def perguntar(p, enviado, campos):
    corpo = {
        "model": p.modelo,
        "messages": [
            {"role": "system", "content": p.prompt},
            {"role": "user", "content": enviado},
        ],
        "stream": False,
        "think": p.pensar,
        "format": {"type": "object", "properties": campos, "required": list(campos)},
        "options": {"temperature": p.temperatura, "num_predict": 3000 if p.pensar else 200},
        "keep_alive": "10m",
    }
    req = urllib.request.Request(
        f"{OLLAMA}/api/chat", json.dumps(corpo).encode(), {"Content-Type": "application/json"})
    inicio = time.perf_counter()
    with urllib.request.urlopen(req, timeout=180) as r:
        resposta = json.load(r)
    ms = round(1000 * (time.perf_counter() - inicio))
    em_ms = lambda campo: round(resposta.get(campo, 0) / 1_000_000)
    tempos = {
        "conexao": max(0, ms - em_ms("total_duration")),
        "carregar": em_ms("load_duration"),
        "ler": em_ms("prompt_eval_duration"),
        "escrever": em_ms("eval_duration"),
        "tokens_lidos": resposta.get("prompt_eval_count", 0),
        "tokens_escritos": resposta.get("eval_count", 0),
    }
    return resposta["message"].get("content", ""), ms, tempos


# ---------- Passo 4: o BACKEND confere e monta a mensagem do contrato ----------

def conferir(bruto, campos):
    try:
        dados = json.loads(bruto)
    except json.JSONDecodeError:
        return None, "A resposta não é um JSON válido"
    for nome, regra in campos.items():
        if not isinstance(dados, dict) or dados.get(nome) not in regra["enum"]:
            return None, f"O campo '{nome}' veio fora da lista permitida"
    return dados, None


def mensagem_objetivo(dados, fatos, evidencias):
    nome, _, alvo = dados["escolha"].partition(":")
    metas = {"WIN_HANDS": 2, "DOUBLE_UP": 2 * FICHAS,
             "SURVIVE": fatos["fichas_agora"] + 400, "KNOCKOUT": 1}
    tela = {"WIN_HANDS": "WIN 2 HANDS", "DOUBLE_UP": f"REACH {2 * FICHAS} CHIPS",
            "SURVIVE": f"FINISH WITH {metas['SURVIVE']} CHIPS", "KNOCKOUT": f"KNOCK OUT {alvo}"}
    msg = {"type": "objective_announced", "payload": {
        "objective": nome, "goal": metas[nome],
        "target_seat": LUGARES.index(alvo) if alvo else None,
        "evidence": {"stat": dados["evidencia"], "value": evidencias[dados["evidencia"]]}}}
    porque = {"FOLDS": "FOLDS", "RAISES": "RAISES", "ALL_INS": "ALL INS", "HANDS_PLAYED": "HANDS PLAYED"}
    return msg, tela[nome], f"{evidencias[dados['evidencia']]} {porque[dados['evidencia']]} IN {fatos['maos_observadas']} HANDS"


def mensagem_regra(dados, sinais):
    if dados["escolha"] == "PASS":
        return {"type": "dealer_status", "payload": {"status": "ok", "intent": "PASS"}}, "NO NEW RULE", ""
    efeito, _, alvo = dados["escolha"].partition(":")
    nomes = {"OPEN_HAND": "PLAYS OPEN", "THIRD_CARD": "EXTRA CARD", "DEAD_SUIT": "DEAD SUIT",
             "UPSIDE_DOWN": "LOWEST WINS", "SMALL_IS_BIG": "PAIRS BEAT FLUSHES",
             "BET_LID": "BET LIMIT", "TABLE_TAX": "TAX", "BOUNTY": "WANTED"}
    sinal = sinais[dados["sinal"]]
    msg = {"type": "rule_announced", "payload": {
        "rule_id": "r1", "effect": efeito, "trigger": "ON_FLOP",
        "target_seat": None if alvo == "ALL" else LUGARES.index(alvo),
        "duration": 1, "intent": dados["intencao"],
        "evidence": {"signal": dados["sinal"], "value": sinal["valor"]},
        "suit": random.choice("shdc") if efeito == "DEAD_SUIT" else None}}
    frases = {"LEADER_DOMINANCE": "{}% OF ALL CHIPS", "SHORT_STACK": "ONLY {} CHIPS LEFT",
              "BLUFF_STREAK": "{} BLUFFS CAUGHT", "FOLD_STREAK": "{} FOLDS IN A ROW",
              "BIG_POT": "POT IS {} BIG BLINDS"}
    quem = "EVERYONE" if alvo == "ALL" else alvo
    return msg, f"{nomes[efeito]} · {quem}", frases[dados["sinal"]].format(sinal["valor"])


# ---------- Comparacao: e se nao fosse IA? ----------

def com_if_objetivo(f):
    if f["desistiu"] >= 2:
        return "WIN_HANDS"
    if f["foi_all_in"] >= 1 or f["aumentou_a_aposta"] >= 2:
        return "SURVIVE"
    return "DOUBLE_UP"


def com_if_regra(sinais, opcoes):
    preferidas = {"LEADER_DOMINANCE": "OPEN_HAND", "SHORT_STACK": "THIRD_CARD",
                  "BLUFF_STREAK": "OPEN_HAND", "FOLD_STREAK": "TABLE_TAX", "BIG_POT": "BET_LID"}
    for sinal, v in sinais.items():
        escolha = f"{preferidas[sinal]}:{v['quem']}"
        if escolha in opcoes:
            return escolha
    return "PASS"


# ---------- Rotas ----------

@app.get("/")
def pagina():
    return FileResponse(PASTA / "index.html")


@app.get("/api/inicio")
def inicio():
    try:
        with urllib.request.urlopen(f"{OLLAMA}/api/tags", timeout=5) as r:
            modelos = [m["name"] for m in json.load(r)["models"]]
        erro = None if modelos else "O Ollama está aberto, mas sem nenhum modelo baixado."
    except (urllib.error.URLError, OSError):
        modelos, erro = [], "Não achei o Ollama. Abra o aplicativo dele e recarregue a página."
    return {"modelos": modelos, "erro": erro,
            "jogadas": {k: v["texto"] for k, v in JOGADAS.items()},
            "prompts": {"objetivo": PROMPT_OBJETIVO, "regra": PROMPT_REGRA}}


@app.post("/api/decidir")
def decidir(p: Pedido):
    if p.modo == "objetivo":
        if not p.maos or any(m not in JOGADAS for m in p.maos):
            return JSONResponse({"erro": "Escolha o que aconteceu em cada mão."}, 400)
        fatos, extra, opcoes, campos = montar_objetivo(p)
        com_if = com_if_objetivo(fatos)
    else:
        if len(p.fichas) != 4 or min(p.fichas) < 0:
            return JSONResponse({"erro": "Preencha as fichas dos 4 lugares."}, 400)
        fatos, extra, opcoes, campos = montar_regra(p)
        com_if = com_if_regra(extra, opcoes)

    if p.modo == "objetivo" and p.em_frases:
        enviado = em_frases(fatos)
    else:
        enviado = json.dumps(fatos, ensure_ascii=False, indent=2)
    saida = {"enviado": enviado, "opcoes": opcoes, "com_if": com_if, "sorteio": random.choice(opcoes)}
    if not extra:
        return saida | {"sem_sinal": True}

    try:
        bruto, ms, tempos = perguntar(p, enviado, campos)
    except urllib.error.HTTPError as e:
        return JSONResponse({"erro": f"O Ollama recusou: {e.read().decode(errors='replace')[:300]}"}, 502)
    except (urllib.error.URLError, OSError) as e:
        return JSONResponse({"erro": f"Não consegui falar com o Ollama: {e}"}, 502)

    dados, problema = conferir(bruto, campos)
    saida |= {"bruto": bruto, "ms": ms, "tempos": tempos, "problema": problema}
    if dados:
        if p.modo == "objetivo":
            msg, tela, motivo = mensagem_objetivo(dados, fatos, extra)
        else:
            msg, tela, motivo = mensagem_regra(dados, extra)
        validada = server_message.validate_python({"v": 1, "seq": 0, "t": 0, **msg})
        saida |= {"escolha": dados["escolha"], "mensagem": validada.model_dump(), "tela": tela, "motivo": motivo}
    return saida


# ---------- Plateia: a IA julga se a mao foi divertida (/plateia) ----------

REACOES = {"BORED": -10, "MEH": 0, "LAUGH": 10, "GASP": 20, "OVATION": 30}

PROMPT_PLATEIA = """Você é a plateia de um programa noturno de poker. Você quer espetáculo, não poker bem jogado.
Leia o que aconteceu com o jogador nesta mão e reaja.

A plateia adora: coragem sem motivo, virada improvável, ironia e vergonha alheia.
A plateia odeia: jogada segura, resultado óbvio e a mesma piada repetida.

Escolha a reação:
- BORED: dormiu
- MEH: nem ligou
- LAUGH: riu
- GASP: prendeu a respiração
- OVATION: levantou e aplaudiu. Só para algo raro."""

# Em cada par, o `if` daria os mesmos pontos. "melhor" e a historia que deveria divertir mais.
PARES = [
    {"lance": "All-in", "if": 20, "melhor": "b",
     "a": "O jogador tinha par de ases, a melhor mão inicial. Deu all-in. A Iris pagou com um par menor. Os ases ganharam, como era de esperar.",
     "b": "O jogador tinha 7 e 2, a pior mão inicial. Deu all-in contra o Otto, que nunca desiste. O Otto pagou com par de reis. A mesa tinha um 2, e na última carta saiu um 7: ele ganhou com dois pares."},
    {"lance": "Desistir", "if": -5, "melhor": "b",
     "a": "O jogador recebeu 8 e 3, não apostou nada e desistiu. A mão seguiu sem ele.",
     "b": "O jogador recebeu par de damas, uma mão ótima. A Nina aumentou, ele ficou com medo e desistiu. A Nina mostrou as cartas rindo: 7 e 2, puro blefe."},
    {"lance": "Ganhar a mão", "if": 15, "melhor": "b",
     "a": "O jogador apostou 40 fichas e todos desistiram. Ele ganhou 30 fichas.",
     "b": "O jogador só tinha 90 fichas, quase eliminado. Apostou tudo e completou uma sequência na última carta. Levou 370 fichas e continua vivo."},
    {"lance": "Ser pego blefando", "if": 15, "melhor": "a",
     "a": "O jogador apostou alto sem ter nada, encarando a mesa. O Otto pagou e mostrou um par. É o primeiro blefe dele na noite.",
     "b": "O jogador blefou contra o Otto e foi pego. É a quarta mão seguida em que ele tenta o mesmo blefe contra o Otto, e a quarta vez que é pego."},
]


class PedidoPlateia(BaseModel):
    modelo: str
    prompt: str
    historia: str
    temperatura: float = 0.7
    pensar: bool = False


@app.get("/plateia")
def pagina_plateia():
    return FileResponse(PASTA / "plateia.html")


@app.get("/api/plateia")
def inicio_plateia():
    return {"prompt": PROMPT_PLATEIA, "pares": PARES, "reacoes": REACOES}


@app.post("/api/julgar")
def julgar(p: PedidoPlateia):
    # So a reacao: cada palavra a mais custa tempo, e o motivo vinha quase sempre errado
    campos = {"reacao": {"type": "string", "enum": list(REACOES)}}
    try:
        bruto, ms, tempos = perguntar(p, p.historia, campos)
    except urllib.error.HTTPError as e:
        return JSONResponse({"erro": f"O Ollama recusou: {e.read().decode(errors='replace')[:300]}"}, 502)
    except (urllib.error.URLError, OSError) as e:
        return JSONResponse({"erro": f"Não consegui falar com o Ollama: {e}"}, 502)
    dados, problema = conferir(bruto, campos)
    if not dados:
        return {"problema": problema, "bruto": bruto, "ms": ms, "tempos": tempos}
    return {**dados, "pontos": REACOES[dados["reacao"]], "ms": ms, "tempos": tempos}
