import random

import pytest
from mensagens import server_message

from engine.evaluator import NO_RULES, EvalRules
from engine.hand import Hand, IllegalAction, Pot

# Botao no lugar 3: o 0 paga 10, o 1 paga 20 e o 2 joga primeiro


def new_hand(stacks=(2000, 2000, 2000, 2000), button=3, seed=1, **extra):
    return Hand(stacks, button, seed, **extra)


def play(hand, *moves):
    """play(hand, "call", "fold", ("raise", 60)): cada jogada vai para quem esta na vez."""
    for move in moves:
        kind, amount = move if isinstance(move, tuple) else (move, 0)
        hand.act(hand.to_act, kind, amount)


def to_showdown(hand):
    """Todos dao check ate o fim."""
    while not hand.over:
        if hand.to_act is None:
            hand.advance()
        else:
            play(hand, "call" if hand.options().to_call else "check")


def set_cards(hand, board, **cards):
    """Troca as cartas sorteadas: set_cards(hand, "2c 3d ...", s0="As Ah")."""
    for name, text in cards.items():
        hand.players[int(name[1])].cards = text.split()
    hand._deck._cards = board.split()


def last(hand, type_):
    return [p for t, p in hand.events if t == type_][-1]


# ---------- Blinds e vez ----------

def test_blinds_e_primeiro_a_jogar():
    hand = new_hand()
    assert hand.stacks == [1990, 1980, 2000, 2000]
    assert hand.pot == 30
    assert hand.to_act == 2


def test_big_blind_ainda_joga_depois_que_todos_pagam():
    hand = new_hand()
    play(hand, "call", "call", "call")
    assert hand.to_act == 1
    assert hand.options().to_call == 0
    assert hand.options().max_raise > 0
    play(hand, "check")
    assert hand.to_act is None  # a rodada acabou


def test_depois_do_flop_comeca_na_esquerda_do_botao():
    hand = new_hand()
    play(hand, "call", "call", "call", "check")
    hand.advance()
    assert (hand.street, len(hand.board), hand.to_act) == ("flop", 3, 0)


def test_blind_maior_que_o_stack_vira_all_in():
    hand = new_hand((2000, 5, 2000, 2000))
    assert hand.stacks[1] == 0
    assert hand.options().to_call == 20  # os outros pagam o blind inteiro


# ---------- O que pode e o que nao pode ----------

def test_nao_da_check_com_aposta_a_pagar():
    with pytest.raises(IllegalAction):
        play(new_hand(), "check")


@pytest.mark.parametrize("seat, kind, amount", [
    (0, "call", 0),       # fora da vez
    (2, "dance", 0),      # nao existe
    (2, "raise", 39),     # menos que o minimo
    (2, "raise", 2001),   # mais do que tem
    (2, "raise", -5),
])
def test_jogada_proibida_nao_muda_a_mesa(seat, kind, amount):
    hand = new_hand()
    before = (hand.stacks, hand.pot, hand.to_act, len(hand.events))
    with pytest.raises(IllegalAction):
        hand.act(seat, kind, amount)
    assert (hand.stacks, hand.pot, hand.to_act, len(hand.events)) == before


def test_nao_abre_o_flop_no_meio_das_apostas():
    with pytest.raises(IllegalAction):
        new_hand().advance()


def test_aumento_minimo_repete_o_tamanho_do_ultimo():
    hand = new_hand()
    assert hand.options().min_raise == 40  # paga 20 e sobe 20
    play(hand, ("raise", 100))             # subiu 80: de 20 para 100
    assert hand.options().min_raise == 180  # paga 100 e sobe 80


def test_aumento_faz_todos_jogarem_de_novo():
    hand = new_hand()
    play(hand, "call", ("raise", 100), "fold")
    assert hand.to_act == 1
    play(hand, "fold")
    assert hand.to_act == 2
    assert hand.options().to_call == 80


def test_all_in_pequeno_nao_deixa_aumentar_de_novo():
    # 2 sobe para 100 e 3 vai all-in com 130: subiu so 30, menos que o minimo de 80
    hand = new_hand((2000, 2000, 2000, 130))
    play(hand, ("raise", 100), ("raise", 130))
    assert hand.options().max_raise > 0  # o 0 ainda nao tinha jogado: pode
    play(hand, "fold", "fold")
    options = hand.options()
    assert (options.seat, options.to_call, options.max_raise) == (2, 30, 0)


def test_nao_aumenta_contra_quem_ja_esta_all_in():
    hand = new_hand((2000, 2000, 500, 2000))
    play(hand, ("raise", 500), "fold", "fold")
    assert hand.options().to_call == 480
    assert hand.options().max_raise == 0


def test_nao_aumenta_se_ninguem_consegue_pagar_mais():
    # O 2 vai all-in com 496. Os outros so tem 8 e 45, entao o 3 paga ou desiste.
    hand = new_hand((8, 45, 496, 2000))
    play(hand, ("raise", 496))
    assert (hand.options().to_call, hand.options().max_raise) == (496, 0)


# ---------- Fim da mao ----------

def test_todos_desistem():
    hand = new_hand()
    play(hand, ("raise", 100), "fold", "fold", "fold")
    assert hand.over
    # Os 80 que ninguem pagou voltam: ele ganha os 30 dos blinds
    assert last(hand, "bet_returned")["amount"] == 80
    assert hand.stacks == [1990, 1980, 2030, 2000]
    assert last(hand, "pot_awarded") == {
        "winners": [{"seat": 2, "amount": 50}], "hand_name": None,
    }


def test_quem_ganha_sem_showdown_nao_mostra_as_cartas():
    hand = new_hand()
    play(hand, ("raise", 100), "fold", "fold", "fold")
    assert not any(p["visible"] for t, p in hand.events if t == "cards_dealt")


def test_showdown_mostra_so_quem_nao_desistiu():
    hand = new_hand()
    play(hand, "fold")
    to_showdown(hand)
    shown = {p["seat"] for t, p in hand.events if t == "cards_dealt" and p["visible"]}
    assert shown == {0, 1, 3}


def test_pote_paralelo_do_exemplo():
    # Lugar 1 e a Iris com 100; 0 e 2 tem 500. A Iris tem a melhor mao, o 0 a segunda.
    hand = new_hand((500, 100, 500, 2000))
    set_cards(hand, "2c 3d 7h 8s Jc", s0="Ks Kh", s1="As Ah", s2="Qs Qh")
    play(hand, ("raise", 500), "fold", "call", "call")
    assert hand.pots() == [Pot(300, (0, 1, 2)), Pot(800, (0, 2))]
    to_showdown(hand)
    assert last(hand, "pot_awarded") == {
        "winners": [{"seat": 1, "amount": 300}, {"seat": 0, "amount": 800}], "hand_name": "PAIR",
    }
    assert hand.stacks == [800, 300, 0, 2000]


def test_all_in_maior_recebe_a_sobra_de_volta():
    hand = new_hand((2000, 100, 500, 2000))
    play(hand, "fold", "fold", ("raise", 1990), "call")
    assert last(hand, "bet_returned") == {"seat": 0, "amount": 1900, "stack": 1900, "pot": 200}


def test_todos_all_in_abre_a_mesa_sem_mais_apostas():
    hand = new_hand()
    play(hand, ("raise", 2000), "call", "call", "call")
    for street in ("flop", "turn", "river"):
        assert hand.to_act is None
        hand.advance()
        assert hand.street == street
    hand.advance()
    assert hand.over
    assert sum(hand.stacks) == 8000


def test_empate_divide_e_a_ficha_que_sobra_vai_para_a_esquerda_do_botao():
    # O 3 pagou 25 e desistiu: 75 fichas para dividir entre 0 e 2
    hand = new_hand((25, 25, 25, 2000), blinds=(5, 10))
    set_cards(hand, "Ac Kd Qs Jh Tc", s0="2s 3d", s1="5s 6d", s2="2h 4d")
    play(hand, ("raise", 25), "fold", "call", "fold")
    to_showdown(hand)
    assert last(hand, "pot_awarded")["winners"] == [
        {"seat": 0, "amount": 30}, {"seat": 2, "amount": 30},
    ]
    hand = new_hand((25, 5, 25, 2000), blinds=(5, 10))
    set_cards(hand, "Ac Kd Qs Jh Tc", s0="2s 3d", s1="5s 6d", s2="2h 4d")
    play(hand, ("raise", 25), "fold", "call")
    to_showdown(hand)
    # Principal: 15 para os tres, 5 cada. Paralelo: 40 para 0 e 2.
    assert hand.stacks == [25, 5, 25, 2000]


def test_ficha_impar():
    hand = new_hand((2000, 2000, 2000, 2000), blinds=(5, 11))
    set_cards(hand, "Ac Kd Qs Jh Tc", s1="2s 3d", s2="2h 4d")
    play(hand, "call", "fold", "fold", "check")
    to_showdown(hand)  # pote de 27
    assert last(hand, "pot_awarded")["winners"] == [
        {"seat": 1, "amount": 14}, {"seat": 2, "amount": 13},
    ]


# ---------- Regras, cartas escondidas e contrato ----------

def test_regra_que_entra_entre_as_rodadas_muda_o_vencedor():
    def stacks_with(rules):
        hand = new_hand()
        set_cards(hand, "Kc 9s 6h 4d 3c", s0="As Ah", s1="7d 2c")
        play(hand, "fold", "fold", "call", "check")
        hand.advance()
        play(hand, "check", "check")
        hand.rules = rules
        to_showdown(hand)
        return hand.stacks
    assert stacks_with(NO_RULES) == [2020, 1980, 2000, 2000]
    assert stacks_with(EvalRules(upside_down=True)) == [1980, 2020, 2000, 2000]


def test_carta_escondida_de_npc_nao_sai_do_motor():
    dealt = [p for t, p in new_hand().events if t == "cards_dealt"]
    assert [p["seat"] for p in dealt] == [0, 1, 2, 3]
    assert None not in dealt[0]["cards"]
    assert all(p["cards"] == [None, None] for p in dealt[1:])


def random_move(rng, options):
    kinds = ["check"] * 6 if options.to_call == 0 else ["call"] * 5 + ["fold"] * 2
    if options.max_raise:
        kinds += ["raise"] * 3
    kind = rng.choice(kinds)
    if kind != "raise":
        return kind, 0
    top = options.max_raise if rng.random() < 0.25 else min(options.max_raise, options.min_raise * 3)
    return kind, rng.choice([options.min_raise, top, rng.randint(options.min_raise, top)])


def random_stacks(rng):
    return [rng.choice([rng.randint(1, 60), rng.randint(60, 600), 2000]) for _ in range(4)]


@pytest.mark.parametrize("group", range(4))
def test_maos_sorteadas_respeitam_as_invariantes(group):
    rng = random.Random(group)
    for seed in range(1000):
        stacks = random_stacks(rng)
        hand, total = new_hand(stacks, rng.randrange(4), seed), sum(stacks)
        steps = 0
        while not hand.over:
            hand.act(hand.to_act, *random_move(rng, hand.options())) \
                if hand.to_act is not None else hand.advance()
            assert min(hand.stacks) >= 0
            assert sum(hand.stacks) + (0 if hand.over else hand.pot) == total
            steps += 1
            assert steps < 500, "a mao nao termina"

        # Quem so le as mensagens, como a tela, tem de chegar as mesmas fichas
        seen = stacks.copy()
        for small, blind in ((1, 10), (2, 20)):
            seat = (hand.button + small) % 4
            seen[seat] -= min(blind, seen[seat])
        for type_, payload in hand.events:
            if type_ in ("action", "bet_returned"):
                seen[payload["seat"]] = payload["stack"]
            elif type_ == "pot_awarded":
                for w in payload["winners"]:
                    seen[w["seat"]] += w["amount"]
        assert seen == hand.stacks

        # Tudo cabe no contrato, menos bet_returned, que o servidor vai traduzir
        for i, (type_, payload) in enumerate(hand.events):
            if type_ != "bet_returned":
                server_message.validate_python({"seq": i, "t": 0, "type": type_, "payload": payload})


@pytest.mark.parametrize("group", range(4))
def test_bate_com_o_pokerkit(group):
    """As mesmas cartas e jogadas nos dois motores: mesmas opcoes e mesmas fichas no fim."""
    pk = pytest.importorskip("pokerkit")
    auto = pk.Automation
    rng = random.Random(100 + group)
    for seed in range(500):
        stacks, button = random_stacks(rng), rng.randrange(4)
        # Com um big blind curto, o PokerKit cobra so o que ele pagou. Aqui vale o blind inteiro.
        stacks[(button + 2) % 4] = max(20, stacks[(button + 2) % 4])
        hand = new_hand(stacks, button, seed)
        order = [p.seat for p in hand._from_button()]  # no PokerKit, 0 e o small blind
        state = pk.NoLimitTexasHoldem.create_state(
            (auto.ANTE_POSTING, auto.BET_COLLECTION, auto.BLIND_OR_STRADDLE_POSTING,
             auto.HOLE_CARDS_SHOWING_OR_MUCKING, auto.HAND_KILLING,
             auto.CHIPS_PUSHING, auto.CHIPS_PULLING),
            True, 0, (10, 20), 20, tuple(stacks[s] for s in order), 4,
        )
        for seat in order:
            state.deal_hole("".join(hand.players[seat].cards))
        while not hand.over:
            if hand.to_act is None:
                shown = len(hand.board)
                hand.advance()
                if len(hand.board) > shown:
                    if state.actor_index is not None:
                        # Com os outros all-in, ele ainda pede um check inutil ao big blind
                        assert state.checking_or_calling_amount == 0
                        state.check_or_call()
                    state.burn_card("??")
                    state.deal_board("".join(hand.board[shown:]))
                continue
            options = hand.options()
            assert order[state.actor_index] == options.seat
            assert state.checking_or_calling_amount == options.to_call
            assert state.can_complete_bet_or_raise_to() == (options.max_raise > 0)
            bet = hand.players[options.seat].bet
            if options.max_raise:
                assert state.min_completion_betting_or_raising_to_amount == bet + options.min_raise
            kind, amount = random_move(rng, options)
            hand.act(options.seat, kind, amount)
            if kind == "fold":
                state.fold()
            elif kind == "raise":
                state.complete_bet_or_raise_to(bet + amount)
            else:
                state.check_or_call()
        assert not state.status
        # Num empate, a ficha que nao divide pode ir para outro jogador
        for index, seat in enumerate(order):
            assert abs(state.stacks[index] - hand.stacks[seat]) <= 3, (seed, stacks, button)
