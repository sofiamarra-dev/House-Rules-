import asyncio
import json
import time

import pytest

from ai.ollama import Ollama
from audience.crowd import CALM, FALLBACK, POINTS, Audience, Crowd
from audience.story import TIMES, Story, tell
from engine.evaluator import EvalRules
from engine.hand import Hand

BOARD = "Kc 9s 6h 4d 3c"  # rei, 9, 6, 4 e 3


def story(*moves, stacks=(2000, 2000, 2000, 2000), board=BOARD, rules=None, **told):
    """Joga a mao e conta. A pessoa e o lugar 0 (paga 10); o 2 joga primeiro.

    Cartas: s0="As Ah". Quando as jogadas acabam, todos dao check ate o fim.
    """
    cards = {k: told.pop(k) for k in list(told) if k in ("s0", "s1", "s2", "s3")}
    hand = Hand(stacks, 3, 1)
    for name, text in cards.items():
        hand.players[int(name[1])].cards = text.split()
    hand._deck._cards = board.split()
    if rules:
        hand.rules = rules
    moves = list(moves)
    while not hand.over:
        if hand.to_act is None:
            hand.advance()
            continue
        move = moves.pop(0) if moves else "call" if hand.options().to_call else "check"
        kind, amount = move if isinstance(move, tuple) else (move, 0)
        hand.act(hand.to_act, kind, amount)
    return tell(hand, stacks[0], **told)


# ---------- A historia ----------

def test_desistir_sem_nada():
    told = story("fold", "fold", "fold", s0="8s 3h")
    assert told.text == (
        "O jogador recebeu 8 e 3, uma das piores mãos iniciais. Ele desistiu antes do flop. "
        "A mão seguiu sem ele."
    )
    assert (told.play, told.dull) == ("fold_early", True)


def test_ironia_de_largar_a_mao_que_ganharia():
    told = story(("raise", 300), "fold", "fold", "call", s0="Ks Kh", s1="Qs Jd", s2="2s 2h")
    assert "A Nina aumentou e ele desistiu" in told.text
    assert "teria ganhado o pote de 610 fichas" in told.text
    assert not told.dull


def test_all_in_com_virada_na_ultima_carta():
    told = story("fold", "fold", ("raise", 1990), "call", s0="7s 2h", s1="Ks Kh",
                 board="2c 9d Jc 4d 7h")
    assert told.play == "all_in"
    for part in ("uma das piores mãos iniciais", "Apostou tudo, 2000 fichas", "O Otto foi até o"):
        assert part in told.text
    assert not told.dull


def test_virada():
    told = story("fold", "fold", "call", "check", ("raise", 200), "call", s0="As 5d", s1="Kd 2h",
                 board="Kc 9s 6h 4d Ah")
    assert "Estava perdendo até a última carta virar." in told.text


def test_blefe_que_deu_certo_e_blefe_pego():
    pre = ("fold", "fold", "call", "check")
    won = story(*pre, ("raise", 200), "fold", s0="Qs Jd")
    assert (won.play, won.dull) == ("win_bluff", True)  # so 20 fichas: morna
    caught = story(*pre, ("raise", 200), "call", s0="Qs Jd", s1="Kd 2h")
    assert caught.play == "caught"
    assert "foi pego blefando" in caught.text
    assert not caught.dull


def test_ficar_sem_fichas():
    told = story("fold", "fold", ("raise", 140), "call", stacks=(150, 2000, 2000, 2000),
                 s0="Qs Jd", s1="As Ah")
    assert "Só tinha 150 fichas" in told.text
    assert "Ficou sem nenhuma ficha." in told.text


def test_repeticao_aparece():
    told = story("fold", "fold", "fold", past_plays=["win", "fold_early", "fold_early"])
    assert "É a 3ª mão seguida em que ele desiste antes do flop." in told.text
    assert "seguida" not in story("fold", "fold", "fold", past_plays=["fold_early", "win"]).text


def test_regra_do_dealer_entra_na_historia():
    told = story("fold", "fold", "call", "check", rules=EvalRules(upside_down=True),
                 active_rules=[("UPSIDE_DOWN", None), ("TABLE_TAX", 2)], s0="7s 2h", s1="As Ah")
    assert "a pior mão vence" in told.text
    assert "a Nina pagou uma taxa" in told.text
    assert told.play == "win"


def test_carta_escondida_nao_entra_na_historia():
    # Mesma mao, sem showdown: trocar as cartas dos NPCs nao muda uma letra
    def told(rival):
        return story("fold", "fold", ("raise", 200), "fold", s0="As Ah", s1=rival).text
    assert told("Ks Kh") == told("7d 2c")


# ---------- Pontos ----------

DULL, HOT = Story("...", "win", True), Story("...", "win", False)


def test_pontos_da_reacao():
    audience = Audience()
    assert audience.add("OVATION", HOT, None) == {
        "value": 75, "goal": 100, "change": 25, "reaction": "OVATION"}
    assert audience.add("BORED", HOT, None)["value"] == 70


def test_audiencia_para_nos_limites():
    top, low = Audience(95), Audience(3)
    assert top.add("OVATION", HOT, None) == {
        "value": 100, "goal": 100, "change": 5, "reaction": "OVATION"}
    assert low.add("BORED", HOT, None)["change"] == -3


def test_plano_b():
    assert set(FALLBACK) == set(TIMES)
    audience = Audience()
    assert audience.add(None, HOT, None)["change"] == 10
    assert audience.add(None, HOT, "win")["change"] == 0  # repetiu o lance
    fold = Story("...", "fold_early", True)
    assert audience.add(None, fold, "fold_early")["change"] == -5  # a perda continua


# ---------- Modelo ----------

def model_that(reply, timeout=6):
    model = Ollama("teste", timeout)

    def post(body, _):
        model.body = body
        return reply() if callable(reply) else {"message": {"content": reply}}
    model._post = post
    return model


def react(model, told=HOT):
    return asyncio.run(Crowd(model).react(told))


def test_reacao_valida():
    model = model_that('{"choice": "GASP"}')
    assert react(model) == "GASP"
    assert model.calls == 1
    assert model.body["think"] is False


def test_mao_morna_so_oferece_reacoes_calmas():
    model = model_that('{"choice": "OVATION"}')
    assert react(model, DULL) is None  # o modelo insistiu em algo que nao foi oferecido
    assert model.body["format"]["properties"]["choice"]["enum"] == list(CALM)
    assert react(model_that('{"choice": "OVATION"}')) == "OVATION"


@pytest.mark.parametrize("reply", [
    "", "oi", "[]", "null", "{}", '{"choice": "WOW"}', '{"choice": ["GASP"]}',
    '{"choice": "gasp"}',
])
def test_resposta_estranha_nao_passa(reply):
    assert react(model_that(reply)) is None


def test_ollama_desligado():
    def refuse():
        raise ConnectionRefusedError
    assert react(model_that(refuse)) is None


def test_modelo_lento_nao_trava():
    def slow():
        time.sleep(0.3)
        return {"message": {"content": json.dumps({"choice": "GASP"})}}
    model = model_that(slow, timeout=0.05)

    async def go():
        start = time.monotonic()
        return await Crowd(model).react(HOT), time.monotonic() - start
    reaction, took = asyncio.run(go())
    assert reaction is None
    assert took < 0.25


def test_todas_as_reacoes_estao_no_contrato():
    from typing import get_args

    from mensagens import Reaction
    assert set(POINTS) == set(get_args(Reaction))
