import random

import pytest

from engine.evaluator import EvalRules
from engine.hand import Hand
from npc import simple
from npc.equity import equity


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


def test_npc_simples_joga_uma_partida_sem_jogada_proibida():
    rng, kinds = random.Random(5), set()
    for seed in range(60):
        hand = Hand([2000, 300, 2000, 40], seed % 4, seed)
        while not hand.over:
            if hand.to_act is None:
                hand.advance()
                continue
            player = hand.players[hand.to_act]
            hand.act(player.seat, *simple.choose(
                hand.options(), player.cards, hand.board, hand.pot,
                hand.rivals_seen_by(player.seat), rng, samples=40))
        kinds |= {p["kind"] for t, p in hand.events if t == "action"}
    assert kinds == {"fold", "check", "call", "bet", "raise", "all_in"}
