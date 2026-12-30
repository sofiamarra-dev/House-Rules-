import random

import pytest

from engine.evaluator import EvalRules
from engine.hand import Hand
from npc.arena import play
from npc.brain import chen, choose, look
from npc.equity import equity
from npc.personality import PERSONALITIES
from npc.reads import Reads


def chance(cards, board="", rivals=1, rules=None, samples=2000):
    return equity(cards.split(), board.split(), [[None, None]] * rivals, random.Random(1),
                  rules or EvalRules(), samples)


def test_chance_de_maos_conhecidas():
    # Valores de tabela contra uma mao qualquer: ases 85%, 7 e 2 de naipes diferentes 35%
    assert chance("As Ah") == pytest.approx(0.85, abs=0.03)
    assert chance("7s 2h") == pytest.approx(0.35, abs=0.03)


def test_mais_adversarios_diminuem_a_chance():
    assert chance("As Ah", rivals=3) < chance("As Ah", rivals=1)


def test_mao_imbativel_e_empate_certo():
    assert chance("As Ks", "Qs Js Ts") == 1
    assert chance("2s 3d", "As Ks Qs Js Ts") == 0.5


def test_regra_ativa_muda_a_chance():
    assert chance("As Ah", rules=EvalRules(upside_down=True)) < 0.25


def test_carta_aberta_muda_a_chance():
    def against(rival):
        return equity(["Ks", "Kh"], [], [rival], random.Random(1))
    assert against(["As", "Ah"]) < 0.25
    assert against([None, None]) > 0.75


def test_adversario_com_3_cartas_e_mais_forte():
    def against(rival):
        return equity(["Ks", "Qh"], [], [rival], random.Random(1), samples=3000)
    assert against([None] * 3) < against([None] * 2)


@pytest.mark.parametrize("cards, points", [
    ("As Ah", 20), ("As Ks", 12), ("Ts Th", 10), ("5s 7s", 6), ("2s 2h", 5), ("7s 2h", -1),
])
def test_formula_de_chen(cards, points):
    assert chen(cards.split()) == points


# ---------- Decisao ----------

def spot(cards, bet=0, board="Kc 9s 6h"):
    """O lugar 1 decide no flop com 2 na mao. O 0 apostou `bet` num pote de 40."""
    hand = Hand([2000] * 4, 3, 1)
    for kind in ("fold", "fold", "call", "check"):
        hand.act(hand.to_act, kind)
    hand._deck._cards = board.split() + hand._deck._cards
    hand.advance()
    hand.players[1].cards = cards.split()
    hand.act(0, "raise" if bet else "check", bet)
    return hand


def rate(name, hand, kind, reads=None, tries=200):
    """Quantas vezes o NPC faz a jogada na mesma situacao."""
    rng = random.Random(1)
    view = look(hand, reads or Reads())
    return sum(
        choose(view, PERSONALITIES[name], rng, samples=60)[0] == kind for _ in range(tries)
    ) / tries


def test_npc_nao_recebe_carta_escondida():
    view = look(spot("As Ah", bet=40))
    assert view.rivals == [[None, None]]
    assert view.cards == ["As", "Ah"]


@pytest.mark.parametrize("name", PERSONALITIES)
def test_ninguem_larga_mao_otima_nem_paga_caro_sem_nada(name):
    assert rate(name, spot("Ks Kh", bet=40), "fold") == 0
    assert rate(name, spot("3d 2d", bet=600), "fold") > 0.9


def test_otto_paga_o_que_os_outros_largam():
    hand = spot("Qs Jh", bet=40)
    assert rate("Otto", hand, "fold") < rate("Iris", hand, "fold") - 0.2


def test_nina_aposta_sem_ter_nada():
    hand = spot("3d 2d")
    assert rate("Nina", hand, "raise") > 0.25
    assert rate("Otto", hand, "raise") < 0.1


def reads_of(kind):
    """Leitura do lugar 0 depois de 6 maos: sempre aumentando, ou sempre desistindo."""
    reads = Reads()
    for seed in range(6):
        hand = Hand([2000] * 4, 3, seed)
        for _ in range(2):
            hand.act(hand.to_act, "fold")
        if kind == "raise":
            hand.act(0, "raise", 70)
            hand.act(1, "fold")
        else:
            hand.act(0, "fold")
        reads.record(hand)
    return reads


def test_iris_muda_o_jogo_pelo_que_viu():
    wild, tight = reads_of("raise"), reads_of("fold")
    assert wild.looseness(0) > 0.3
    assert tight.looseness(0) < 0
    hand = spot("As Qd", bet=60)  # perto da duvida: a leitura decide
    change = {
        name: rate(name, hand, "fold", tight) - rate(name, hand, "fold", wild)
        for name in PERSONALITIES
    }
    assert change["Iris"] > 0.2                # paga quem aposta sempre, larga contra o cauteloso
    assert change["Iris"] > change["Otto"]


def test_leitura_com_uma_mao_so_nao_exagera():
    assert Reads().enters(0) == pytest.approx(0.4)
    reads, hand = Reads(), Hand([2000] * 4, 3, 1)
    for kind in ("fold", "fold", "call", "check"):
        hand.act(hand.to_act, kind)
    while not hand.over:
        hand.act(hand.to_act, "check") if hand.to_act is not None else hand.advance()
    reads.record(hand)
    assert reads.enters(0) == pytest.approx(0.52)


@pytest.mark.parametrize("name", PERSONALITIES)
def test_regra_ativa_muda_a_jogada_antes_do_flop(name):
    hand = Hand([2000] * 4, 3, 1)
    hand.players[2].cards = ["As", "Ah"]
    assert rate(name, hand, "fold", tries=60) == 0
    hand.rules = EvalRules(upside_down=True)  # par de ases vira uma mao pessima
    assert rate(name, hand, "fold", tries=60) > 0.5


# ---------- Resultado ----------

@pytest.mark.parametrize("bot", ["aleatorio", "sempre paga"])
@pytest.mark.parametrize("name", PERSONALITIES)
def test_ganha_dos_bots(name, bot):
    """Versao curta. O criterio completo, com 2.000 maos, e `python -m npc.arena`."""
    assert play([name] + [bot] * 3, 300, seed=1, samples=30)["fichas", 0] > 0


def test_perfis_visivelmente_diferentes():
    names = ["sempre paga", *PERSONALITIES]
    count = play(names, 300, seed=2, samples=30)
    enters = {n: count["entrou", s] / 300 for s, n in enumerate(names)}
    raises = {n: count["raise", s] / (count["raise", s] + count["call", s])
              for s, n in enumerate(names)}
    assert enters["Otto"] > enters["Iris"] + 0.2
    assert enters["Nina"] > enters["Iris"] + 0.1
    assert raises["Nina"] > raises["Otto"] + 0.3
