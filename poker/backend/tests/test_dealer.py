import asyncio
import json
import re
from dataclasses import replace

import pytest
from test_server import AUTO, FAST, FixedDealer, of, play_match, with_table

from ai.ollama import NoAnswer, Ollama
from dealer.ai_dealer import (
    EFFECTS,
    INTENTS,
    PASS,
    SIGNALS,
    AiDealer,
    describe,
    menu,
)
from dealer.situation import Situation
from rules import book
from rules.book import AGAINST_TARGET, Evidence, RuleBook
from rules.history import History

# Otto lidera, Iris esta quase fora, a Nina e quem mais desiste
TARGETS = {"CHIP_LEADER": 1, "SHORT_STACK": 3, "TOP_FOLDER": 2, "LAST_AGGRESSOR": 0}
LEADER = Evidence("LEADER_DOMINANCE", 53, 1)
FOLDS = Evidence("FOLD_STREAK", 3, 2)
SHORT = Evidence("SHORT_STACK", 100, 3)


def situation(signals=(LEADER, FOLDS), targets=TARGETS, **changes):
    return Situation(**{
        "catalog": RuleBook(1).catalog(targets), "signals": signals,
        "stacks": [1700, 4200, 2000, 100], "targets": targets, **changes})


def dealer_that(reply):
    model = Ollama("teste")

    def post(body, _):
        model.body = body
        return reply() if callable(reply) else {"message": {"content": reply}}
    model._post = post
    return AiDealer(model)


def choose(reply, table=None):
    return asyncio.run(dealer_that(reply).choose(table or situation()))


# ---------- A escolha ----------

def test_a_linha_vira_regra():
    rule = choose('"FOLDS NINA EXPOSE OPEN"')
    assert (rule.effect, rule.target, rule.intent) == ("OPEN_HAND", "TOP_FOLDER", "EXPOSE")
    assert rule.evidence == FOLDS  # o numero vem do motor, nunca do modelo


def test_com_um_sinal_so_ele_nao_precisa_ser_escrito():
    rule = choose('"OTTO PUNISH TAX"', situation([LEADER]))
    assert rule.evidence == LEADER


@pytest.mark.parametrize("reply", [
    "", "oi", "null", "{}", '["PASS"]', '"FOLDS BRUNO EXPOSE OPEN"',
    '"BLUFFS NINA EXPOSE OPEN"',  # sinal que nao disparou
    '"FOLDS NINA RESCUE TAX"', '"PASS"',  # ha sinal: PASS nao foi oferecido
])
def test_resposta_estranha_e_invalid(reply):
    with pytest.raises(NoAnswer) as error:
        choose(reply)
    assert error.value.status == "invalid"


def test_ollama_desligado_e_timeout():
    def refuse():
        raise ConnectionRefusedError
    with pytest.raises(NoAnswer) as error:
        choose(refuse)
    assert error.value.status == "timeout"


def test_sem_nada_permitido_nem_pergunta_ao_modelo():
    dealer = dealer_that('"PASS"')
    assert asyncio.run(dealer.choose(situation(catalog=[]))) is None
    assert dealer.model.calls == 0


# ---------- O cardapio ----------

def test_toda_linha_do_cardapio_e_aceita_pelo_conferidor():
    for signals in ([], [LEADER], [LEADER, FOLDS, SHORT]):
        options = menu(situation(signals))
        assert options
        for rules in options.values():
            for rule in rules:
                RuleBook(1).propose(rule, TARGETS)


def rules_in(table):
    return [rule for rules in menu(table).values() for rule in rules]


def test_comeco_e_duracao_variam_mas_o_resto_e_do_modelo():
    rules = menu(situation([LEADER]))["OTTO PUNISH TAX"]
    assert {(r.trigger, r.duration) for r in rules} == {
        (t, d) for t in ("NEXT_HAND", "ON_FLOP") for d in (1, 2, 3)}
    assert {(r.effect, r.target, r.intent) for r in rules} == {
        ("TABLE_TAX", "CHIP_LEADER", "PUNISH_LEADER")}


def test_ninguem_castiga_quem_esta_quase_fora():
    def on_iris(table):
        return {r.effect for r in rules_in(table) if r.target == "SHORT_STACK"}
    assert on_iris(situation([SHORT])) == {"THIRD_CARD"}
    assert on_iris(situation([LEADER])) == AGAINST_TARGET | {"THIRD_CARD"}


def test_depois_de_duas_regras_em_um_jogador_vem_uma_para_todos():
    def targets(*past):
        return {rule.target for rule in rules_in(situation(past=past))}
    tax, dead = ("TABLE_TAX", 1), ("DEAD_SUIT", None)
    assert targets(dead, tax, tax) == {"ALL"}
    assert len(targets(tax)) == len(targets(tax, dead)) == 5


def test_efeito_so_volta_depois_de_outras_tres_regras():
    past = [("TABLE_TAX", 1), ("DEAD_SUIT", None), ("OPEN_HAND", 2), ("UPSIDE_DOWN", None)]
    effects = {rule.effect for rule in rules_in(situation(past=past))}
    assert "TABLE_TAX" in effects
    assert not effects & {"DEAD_SUIT", "OPEN_HAND", "UPSIDE_DOWN"}


def test_passar_so_sem_sinal_e_com_regra_na_mesa():
    assert PASS in menu(situation([], live=1))
    assert PASS not in menu(situation([], live=0))
    assert PASS not in menu(situation([LEADER], live=1))


def test_sem_sinal_o_motivo_e_a_fatia_do_lider():
    rule = choose('"ALL RAISE LOWEST"', situation([]))
    assert rule.evidence == Evidence("LEADER_DOMINANCE", 52, 1)  # 4200 de 8000


def test_o_carimbo_combina_com_a_regra():
    lines = {" ".join(line.split()[1:]) for line in menu(situation())}
    assert {line for line in lines if "PUNISH" in line} == {
        "OTTO PUNISH OPEN", "OTTO PUNISH LIMIT", "OTTO PUNISH TAX", "OTTO PUNISH WANTED"}
    assert {line for line in lines if "RESCUE" in line} == {"IRIS RESCUE EXTRA"}
    assert "NINA RAISE EXTRA" in lines
    assert "OTTO RAISE EXTRA" not in lines  # ninguem ajuda o lider


def test_ha_palavra_para_tudo():
    assert set(EFFECTS) == set(book.EFFECTS)
    assert len(INTENTS) == 5  # as do contrato, menos PASS
    for words in (EFFECTS, INTENTS):
        assert len(set(words.values())) == len(words)


# ---------- O que o modelo le ----------

def test_o_texto_da_mesa():
    text = describe(situation(past=[("TABLE_TAX", 1), ("DEAD_SUIT", None)], person="joga pouco"))
    assert text == (
        "Fichas: YOU 1700, OTTO 4200, NINA 2000, IRIS 100.\n"
        "Últimas regras: TAX OTTO, NOSUIT ALL.\n"
        "YOU é a pessoa: joga pouco.\n"
        "O que acabou de acontecer:\n"
        "LEADER: OTTO tem 53% de todas as fichas.\n"
        "FOLDS: NINA desistiu de 3 mãos seguidas.")


def test_so_as_seis_ultimas_regras():
    text = describe(situation(past=[("TABLE_TAX", 1)] * 9))
    assert text.count("TAX OTTO") == 6


def test_o_sinal_diz_de_quem_e():
    history = History()
    history._fold_streak = [0, 0, 4, 3]
    history._bluffed.extend([{3}, {3}])
    found = {s.signal: (s.value, s.seat) for s in history.signals([100, 5900, 1000, 1000])}
    assert found == {
        "LEADER_DOMINANCE": (73, 1), "BLUFF_STREAK": (2, 3), "FOLD_STREAK": (4, 2),
        "SHORT_STACK": (100, 0)}
    assert set(found) <= set(SIGNALS)


# ---------- Na mesa ----------

class Picker:
    """Modelo de mentira: escolhe sempre a n-esima opcao e guarda o que leu."""

    model, calls, latency_ms = "teste", 0, 5

    def __init__(self, n):
        self.n, self.read = n, []

    async def pick(self, system, user, options, temperature, timeout):
        self.calls += 1
        self.read.append(user)
        return options[self.n * self.calls % len(options)]


@pytest.mark.parametrize("seed", range(6))
def test_partida_inteira_com_o_dealer(seed):
    model = Picker(37 + seed)
    _, messages = play_match(seed, dealer=AiDealer(model))
    assert of(messages, "rule_announced")
    assert "invalid" not in [p["status"] for p in of(messages, "dealer_status")]
    assert of(messages, "metrics")[-1]["calls"] == model.calls
    # Nenhuma carta (As, Td, 7h...) chega ao modelo
    assert not any(re.search(r"\b[2-9TJQKA][shdc]\b", text) for text in model.read)
    for message in messages:  # nem o que ele escreve chega a tela
        assert "WANTED" not in json.dumps(message)


@pytest.mark.parametrize("status", ["timeout", "invalid"])
def test_dealer_que_falha_nao_para_o_jogo(status):
    class Broken:
        model = None

        async def choose(self, table):
            raise NoAnswer(status, "teste")
    _, messages = play_match(1, replace(AUTO, hands_per_match=3), Broken())
    assert [p["status"] for p in of(messages, "dealer_status")] == ["thinking", status] * 2
    assert len(of(messages, "hand_started")) == 3


def test_o_dealer_nao_e_chamado_no_fim_da_partida():
    model = Picker(1)
    _, messages = play_match(1, replace(AUTO, hands_per_match=2, warmup_hands=1), AiDealer(model))
    assert model.calls == 1
    assert messages[-1]["type"] == "match_ended"
    model = Picker(1)
    play_match(1, replace(AUTO, hands_per_match=3, warmup_hands=2), AiDealer(model))
    assert model.calls == 1


def test_o_dealer_pensa_enquanto_a_tela_mostra_a_audiencia():
    started = []

    class Slow(FixedDealer):
        async def choose(self, table):
            started.append([m["type"] for m in self.table._hand_log])
            return self.proposal

    async def scenario(table, screen):
        table.dealer.table = table
        while not started:
            await asyncio.sleep(0.01)

    async def go(table, screen):
        table.dealer = Slow()
        await scenario(table, screen)
    with_table(replace(FAST, autoplay=True, after_audience=0.1), go)
    assert "audience_changed" in started[0]
    assert "dealer_status" not in started[0]  # a roleta ainda nem girou
