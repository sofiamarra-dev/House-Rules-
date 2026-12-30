import asyncio
import json
from dataclasses import fields, replace

import pytest
from fastapi.testclient import TestClient
from mensagens import server_message

from audience.crowd import Crowd
from dealer.random_dealer import RandomDealer
from engine.hand import Options
from rules.book import Evidence, Proposal
from server.app import create_app
from server.config import Config
from server.table import Table, raise_options

# Tudo sem espera. O tempo da pessoa continua sendo o normal, a menos que o teste mude.
WAITS = {f.name: 0 for f in fields(Config) if f.name.startswith(("after", "before"))}
FAST = Config(**WAITS, think_extra=0, autoplay_think=0, samples=40, think=dict.fromkeys(Config().think, 0))
AUTO = replace(FAST, autoplay=True)


def drain(screen):
    out = []
    while not screen.empty():
        out.append(json.loads(screen.get_nowait()))
    return out


def of(messages, type_):
    return [m["payload"] for m in messages if m["type"] == type_]


async def next_turn(screen):
    """Le ate a proxima vez da pessoa e devolve tudo o que passou."""
    seen = []
    while not seen or seen[-1]["type"] != "turn_started":
        seen.append(json.loads(await asyncio.wait_for(screen.get(), 5)))
    return seen


def click(table, kind, amount=0, seat=0):
    table.receive(json.dumps(
        {"v": 1, "type": "player_action", "payload": {"seat": seat, "kind": kind, "amount": amount}}
    ))


def play_match(seed, config=AUTO, dealer=None, crowd=None):
    async def go():
        table = Table(config, seed, dealer, crowd)
        screen = asyncio.Queue()
        table._screens.add(screen)
        await table.play_match()
        return table, drain(screen)
    return asyncio.run(go())


# ---------- Partida ----------

@pytest.mark.parametrize("seed", range(6))
def test_partida_inteira(seed):
    table, messages = play_match(seed)
    assert [m["seq"] for m in messages] == list(range(len(messages)))
    for m in messages:
        server_message.validate_python(m)
    hands = [p["hand"] for p in of(messages, "hand_started")]
    assert hands == list(range(1, len(hands) + 1))
    assert len(hands) == 10 or not table.stacks[0] or table.audience.value in (0, 100)


def test_mesma_semente_da_as_mesmas_mensagens():
    def content(seed):
        return [(m["type"], m["payload"]) for m in play_match(seed)[1]
                if m["type"] != "turn_started"]  # o tempo restante varia
    assert content(3) == content(3)
    assert content(3) != content(4)


@pytest.mark.parametrize("rules", [False, True], ids=["sem_regras", "com_regras"])
@pytest.mark.parametrize("seed", range(6))
def test_a_tela_chega_as_mesmas_fichas(seed, rules):
    """Refaz a conta do front (table-state.ts) so com as mensagens."""
    dealer = RandomDealer(seed, think=0) if rules else None
    stacks, between_hands = None, False
    for m in play_match(seed, dealer=dealer)[1]:
        p = m["payload"]
        if m["type"] == "table_snapshot":
            sent = [s["stack"] for s in p["seats"]]
            if stacks and between_hands and not rules:  # WANTED muda as fichas aqui
                assert all(new == old or old == 0 for new, old in zip(sent, stacks, strict=True))
            stacks, between_hands = sent, True
        elif m["type"] == "hand_started":
            between_hands = False
            for step, blind in ((1, 10), (2, 20)):
                seat = (p["button"] + step) % 4
                stacks[seat] -= min(blind, stacks[seat])
        elif m["type"] == "action":
            stacks[p["seat"]] = p["stack"]
        elif m["type"] == "pot_awarded":
            between_hands = True
            for w in p["winners"]:
                stacks[w["seat"]] += w["amount"]
            assert sum(stacks) % 2000 == 0


def test_partida_nova_comeca_na_mao_11_mesmo_se_a_anterior_acabou_antes():
    async def go():
        table = Table(AUTO, 1)
        table.hand_number = 4
        await table.play_match()
        return table.hand_number
    assert 11 <= asyncio.run(go()) <= 20


def test_pessoa_quebrada_encerra_a_partida(monkeypatch):
    async def go():
        table = Table(AUTO, 1)
        played = []

        async def lose():
            played.append(1)
            table.stacks = [0, 4000, 2000, 2000]
            table.name = "BIA"
        monkeypatch.setattr(table, "play_hand", lose)
        await table.play_match()
        return len(played)
    assert asyncio.run(go()) == 1


class FakeModel:
    """Responde sempre a mesma reacao, sem Ollama."""

    model, calls, latency_ms = "teste", 0, 5

    def __init__(self, reaction):
        self.reaction = reaction

    async def pick(self, system, user, options, temperature, field):
        self.calls += 1
        return self.reaction if self.reaction in options else options[0]


@pytest.mark.parametrize("reaction, result, end", [
    ("BORED", "TAPED", 0), ("MEH", "TAPED", 50), ("LAUGH", "ESCAPED", 100),
])
def test_a_reacao_decide_o_fim_da_partida(reaction, result, end):
    # 10 maos: BORED tira 5 e LAUGH poe 5 em cada, entao as duas chegam ao limite na ultima
    _, messages = play_match(2, crowd=Crowd(FakeModel(reaction)))
    changes = of(messages, "audience_changed")
    assert {c["reaction"] for c in changes} == {reaction}
    assert changes[-1]["value"] == end
    assert messages[-1]["type"] == "match_ended"
    ended = messages[-1]["payload"]
    assert (ended["result"], ended["name"], ended["hands"]) == (result, "YOU", len(changes))
    assert of(messages, "metrics")[-1]["calls"] == len(changes)


def test_escapa_na_hora_em_que_chega_a_100():
    config = replace(AUTO, audience_start=95)
    _, messages = play_match(2, config, crowd=Crowd(FakeModel("LAUGH")))
    assert len(of(messages, "hand_started")) == 1
    assert messages[-1]["payload"]["result"] == "ESCAPED"


def test_sem_ia_os_pontos_saem_por_if():
    _, messages = play_match(2)
    changes = of(messages, "audience_changed")
    assert len(changes) == len(of(messages, "hand_started"))
    assert all(c["reaction"] is None for c in changes)
    assert any(c["change"] for c in changes)


def test_nome_da_pessoa():
    table = Table(FAST, 1)
    table.receive('{"v":1,"type":"start_game","payload":{"name":"BIA"}}')
    assert table.name == "BIA"


def test_npc_quebrado_volta_com_2000():
    async def go():
        table = Table(AUTO, 1)
        screen = asyncio.Queue()
        table._screens.add(screen)
        table.stacks = [2000, 0, 4000, 2000]
        await table.play_hand()
        return of(drain(screen), "table_snapshot")[0]
    assert [s["stack"] for s in asyncio.run(go())["seats"]] == [2000, 2000, 4000, 2000]


# ---------- Aposta que ninguem pagou ----------

def award(returned, winners):
    async def go():
        table = Table(FAST, 1)
        screen = asyncio.Queue()
        table._screens.add(screen)
        table.stacks = [0, 0, 1000, 1000]
        table._returned = returned
        table._show_award({"winners": winners, "hand_name": "PAIR"})
        return table.stacks, drain(screen)
    return asyncio.run(go())


def test_sobra_de_quem_ganhou_vai_no_premio():
    stacks, messages = award({"seat": 0, "amount": 80}, [{"seat": 0, "amount": 50}])
    assert [m["type"] for m in messages] == ["pot_awarded"]
    assert messages[0]["payload"]["winners"] == [{"seat": 0, "amount": 130}]
    assert stacks[0] == 130


def test_sobra_de_quem_perdeu_nao_aparece_como_vitoria():
    stacks, messages = award({"seat": 0, "amount": 80}, [{"seat": 1, "amount": 50}])
    assert [m["type"] for m in messages] == ["table_snapshot", "pot_awarded"]
    assert messages[1]["payload"]["winners"] == [{"seat": 1, "amount": 50}]
    assert stacks[:2] == [80, 50]


# ---------- Vez da pessoa ----------

def with_table(config, scenario, seed=1):
    async def go():
        table = Table(config, seed)
        try:
            return await asyncio.wait_for(scenario(table, table.subscribe()), 20)
        finally:
            table.close()
    return asyncio.run(go())


def test_a_jogada_da_pessoa_chega_ao_motor():
    async def scenario(table, screen):
        turn = (await next_turn(screen))[-1]["payload"]
        click(table, "call" if turn["to_call"] else "check")
        message = json.loads(await asyncio.wait_for(screen.get(), 5))
        assert message["type"] == "action"
        assert (message["payload"]["seat"], message["payload"]["amount"]) == (0, turn["to_call"])
    with_table(FAST, scenario)


def test_jogada_recusada_abre_a_vez_de_novo():
    async def scenario(table, screen):
        await next_turn(screen)
        click(table, "raise", 1)
        again = json.loads(await asyncio.wait_for(screen.get(), 5))
        assert again["type"] == "turn_started"
        assert again["payload"]["time_limit_ms"] <= 15000
        click(table, "fold")
        assert json.loads(await asyncio.wait_for(screen.get(), 5))["payload"]["kind"] == "fold"
    with_table(FAST, scenario)


@pytest.mark.parametrize("text", [
    "", "oi", "{}", '{"v":1,"type":"player_action","payload":{"seat":0,"kind":"dance"}}',
    '{"v":1,"type":"player_action","payload":{"seat":2,"kind":"fold"}}',
    '{"v":1,"type":"show_cards","payload":{"seat":0}}',
])
def test_mensagem_estranha_da_tela_e_ignorada(text):
    async def scenario(table, screen):
        await next_turn(screen)
        table.receive(text)
        await asyncio.sleep(0.02)
        assert screen.empty()
        assert table._turn
    with_table(FAST, scenario)


def test_tempo_esgotado_da_check_ou_fold():
    async def scenario(table, screen):
        seen = set()
        while len(seen) < 2:
            turn = (await next_turn(screen))[-1]["payload"]
            timeout, action = [json.loads(await asyncio.wait_for(screen.get(), 5)) for _ in "ab"]
            assert timeout["type"] == "turn_timeout"
            expected = "fold" if turn["to_call"] else "check"
            assert action["payload"]["kind"] == expected
            seen.add(expected)
    with_table(replace(FAST, turn_time=0.01), scenario)


def test_recarregar_a_pagina_nao_para_o_relogio():
    async def scenario(table, screen):
        before = await next_turn(screen)
        table.unsubscribe(screen)
        await asyncio.sleep(0.2)
        after = drain(table.subscribe())
        # A tela nova recebe a mao desde o comeco e a vez com o tempo que falta
        assert [m["type"] for m in after] == [m["type"] for m in before]
        assert after[0]["type"] == "table_snapshot"
        first, second = before[-1]["payload"], after[-1]["payload"]
        assert second["time_limit_ms"] <= first["time_limit_ms"] - 190
    with_table(FAST, scenario)


def test_opcoes_de_aumento():
    # Pote de 30 e 20 a pagar: metade e 20 + 25, o pote e 20 + 50
    assert raise_options(Options(0, 20, 40, 2000), 30) == [
        {"label": "HALF POT", "amount": 45}, {"label": "POT", "amount": 70},
        {"label": "ALL IN", "amount": 2000},
    ]
    assert raise_options(Options(0, 20, 35, 35), 30) == [{"label": "ALL IN", "amount": 35}]
    assert raise_options(Options(0, 20, 0, 0), 30) == []
    # BET LIMIT: so metade do pote, sem ALL IN
    assert raise_options(Options(0, 20, 40, 35, limited=True), 30) == [
        {"label": "HALF POT", "amount": 35},
    ]


# ---------- Regras ao vivo ----------

@pytest.mark.parametrize("seed", range(8))
def test_partida_com_regras_sorteadas(seed):
    _, messages = play_match(seed, dealer=RandomDealer(seed, think=0))
    announced, live, active = {}, set(), set()
    hand = 0
    for m in messages:
        p = m["payload"]
        if m["type"] == "hand_started":
            hand = p["hand"]
        elif m["type"] == "rule_announced":
            assert hand >= 1  # a primeira mao e de aquecimento
            announced[p["rule_id"]] = p
            live.add(p["rule_id"])
            assert len(live) <= 2
            effects = [announced[r]["effect"] for r in live]
            assert len(set(effects)) == len(effects)
            assert not {"UPSIDE_DOWN", "SMALL_IS_BIG"} <= set(effects)
        elif m["type"] == "rule_active":
            active.add(p["rule_id"])
            assert active <= live
        elif m["type"] == "rule_expired":
            live.discard(p["rule_id"])
            active.discard(p["rule_id"])
    assert announced
    assert not live  # nada sobra para a proxima partida


class FixedDealer:
    model = None

    def __init__(self, **changes):
        self.proposal = Proposal(**{
            "effect": "DEAD_SUIT", "trigger": "NEXT_HAND", "target": "ALL", "duration": 1,
            "intent": "RAISE_STAKES", "evidence": Evidence("BIG_POT", 50), **changes})

    async def choose(self, table):
        return self.proposal


def test_regra_proibida_vira_invalid_e_o_jogo_segue():
    dealer = FixedDealer(trigger="ON_SHOWDOWN")
    _, messages = play_match(1, replace(AUTO, hands_per_match=3), dealer)
    assert not of(messages, "rule_announced")
    assert [p["status"] for p in of(messages, "dealer_status")] == ["thinking", "invalid"] * 2
    assert len(of(messages, "hand_started")) == 3


def test_quem_conecta_no_meio_sabe_da_regra_que_espera():
    async def go():
        table = Table(FAST, 1)
        table.rules.propose(FixedDealer(trigger="ON_FLOP").proposal, {})
        game = asyncio.create_task(table.play_hand())
        first = asyncio.Queue()
        table._screens.add(first)
        await next_turn(first)
        types = [m["type"] for m in drain(table.subscribe())]
        game.cancel()
        table.close()
        return types
    assert asyncio.run(go())[:3] == ["table_snapshot", "rule_announced", "hand_started"]


# ---------- WebSocket e gravacao ----------

def test_websocket_de_ponta_a_ponta_com_gravacao(tmp_path):
    config = replace(FAST, recordings=tmp_path, hands_per_match=2)
    received = []
    with TestClient(create_app(config)) as client, client.websocket_connect("/ws") as socket:
        while len(of(received, "pot_awarded")) < 2:
            received.append(socket.receive_json())
            if received[-1]["type"] == "turn_started":
                to_call = received[-1]["payload"]["to_call"]
                socket.send_json({"v": 1, "type": "player_action", "payload": {
                    "seat": 0, "kind": "call" if to_call else "check"}})
    lines = next(tmp_path.glob("*.jsonl")).read_text(encoding="utf-8").splitlines()
    assert [json.loads(line) for line in lines][:len(received)] == received
    hidden = [p for p in of(received, "cards_dealt") if p["seat"] and not p["visible"]]
    assert len(hidden) == 6
    assert all(p["cards"] == [None, None] for p in hidden)
