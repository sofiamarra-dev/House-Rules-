import random
from itertools import combinations

import pytest

from engine.cards import ALL_CARDS
from engine.evaluator import NO_RULES, NORMAL_ORDER, EvalRules, evaluate, winners

DEAD_HEARTS = EvalRules(dead_suit="h")
LOWEST_WINS = EvalRules(upside_down=True)
PAIRS_UP = EvalRules(small_is_big=True)

# Da mais forte para a mais fraca, cada uma escondida em 7 cartas
EXAMPLES = {
    "STRAIGHT FLUSH": "9h 8h 7h 6h 5h As Ad",
    "FOUR OF A KIND": "Qs Qh Qd Qc 4h 3s 2d",
    "FULL HOUSE": "Js Jd Jc 8h 8s 3d 2c",
    "FLUSH": "Ks Ts 7s 4s 2s Ah Qd",
    "STRAIGHT": "9d 8s 7c 6h 5d Ks 2c",
    "THREE OF A KIND": "7h 7s 7c Kd 2s 9h 4c",
    "TWO PAIR": "Ah Ac 5d 5s 9c 7h 2d",
    "PAIR": "Td Tc Ks 6h 3d 8s 2c",
    "HIGH CARD": "Ad Js 8c 6d 3h 9s 2c",
}


def ev(text, rules=NO_RULES):
    return evaluate(text.split(), rules)


def who_wins(rules=NO_RULES, **hands):
    """who_wins(a="As Ah", b="Kd Kc", board="...") -> "a", "b" ou "ab" no empate."""
    board = hands.pop("board").split()
    names = list(hands)
    seats = {i: hands[n].split() + board for i, n in enumerate(names)}
    return "".join(names[i] for i in winners(seats, rules))


# ---------- Poker normal ----------

@pytest.mark.parametrize("name", NORMAL_ORDER)
def test_reconhece_cada_combinacao(name):
    assert ev(EXAMPLES[name]).name == name


def test_ordem_normal():
    scores = [ev(EXAMPLES[name]).score for name in NORMAL_ORDER]
    assert scores == sorted(scores, reverse=True)
    assert len(set(scores)) == 9


def test_nota_do_exemplo_do_comentario():
    assert ev("As Ah Kd 9c 5s 3h 2d").score == (1, 14, 13, 9, 5, 0)


def test_carta_que_sobra_desempata():
    assert who_wins(a="As Kd", b="Ah Qd", board="Ac 9s 6h 4d 2c") == "a"


def test_mesma_mao_na_mesa_empata():
    assert who_wins(a="2s 3d", b="2h 4d", board="Ac Kd Qs Jh Tc") == "ab"


def test_as_vale_1_na_sequencia_baixa():
    assert ev("As 2d 3c 4h 5s Kd Qd").score[:2] == (4, 5)
    assert who_wins(a="As 2d", b="6s 2h", board="3c 4h 5s Kd Qd") == "b"


def test_sequencia_nao_da_a_volta():
    assert ev("Qs Kd Ac 2h 3s 7d 8c").name == "HIGH CARD"


def test_duas_trincas_viram_full_house():
    assert ev("Ks Kh Kd 9s 9h 9d 2c").score[:3] == (6, 13, 9)


def test_tres_pares_usam_os_dois_maiores_e_a_maior_carta():
    assert ev("As Ah Ks Kh Qs Qh 2d").score == (2, 14, 13, 12, 0, 0)


def test_flush_e_sequencia_separados_nao_sao_straight_flush():
    assert ev("9h 8h 7h 6h 5s Kh 2d").name == "FLUSH"


def test_extra_card_usa_8_cartas():
    assert ev("As Ks 2d Qs Js 9s 4h 3c").name == "FLUSH"
    assert ev("7s 7h 7d 7c As Kd 3h 2c").name == "FOUR OF A KIND"


def test_antes_do_flop_avalia_2_cartas():
    assert ev("As Ah").name == "PAIR"
    assert ev("As Kh").name == "HIGH CARD"


# ---------- Com as regras do Dealer ----------

def test_dead_suit_desfaz_o_flush():
    hands = {"a": "Ah 2h", "b": "Ks Kd", "board": "Kh 9h 4h 7c 3s"}
    assert who_wins(**hands) == "a"               # flush de copas ganha da trinca
    assert who_wins(DEAD_HEARTS, **hands) == "b"  # sem copas: "a" fica sem nada


def test_dead_suit_com_menos_de_5_cartas_vivas():
    assert ev("Ah Kh Qh 9h 4h 7c 3s", DEAD_HEARTS).score == (0, 7, 3, 0, 0, 0)


def test_dead_suit_com_todas_as_cartas_mortas():
    assert ev("Ah Kh", DEAD_HEARTS).score == (0, 0, 0, 0, 0, 0)
    assert who_wins(DEAD_HEARTS, a="Ah Kh", b="3h 2h", board="Qh Jh 9h 8h 7h") == "ab"


def test_ter_menos_cartas_vivas_perde_o_desempate():
    # Os dois tem par de 9. "a" completa com rei, 7 e 3; "b", so com 7 e 3.
    assert who_wins(DEAD_HEARTS, a="9s Kd", b="9c Kh", board="9d 7c 3s 5h 2h") == "a"


def test_lowest_wins_inverte_o_vencedor():
    hands = {"a": "As Ah", "b": "7d 2c", "board": "Kc 9s 6h 4d 3c"}
    assert who_wins(**hands) == "a"
    assert who_wins(LOWEST_WINS, **hands) == "b"


def test_lowest_wins_monta_a_melhor_mao_antes_de_comparar():
    # "a" nao pode fingir que nao tem o par: a mao dele continua sendo PAIR
    assert ev("As Ah Kc 9s 6h 4d 3c", LOWEST_WINS).name == "PAIR"


def test_lowest_wins_mantem_o_empate():
    assert who_wins(LOWEST_WINS, a="2s 3d", b="2h 4d", board="Ac Kd Qs Jh Tc") == "ab"


def test_lowest_wins_com_dead_suit():
    # Menos cartas vivas e uma mao menor, entao aqui ajuda
    rules = EvalRules(dead_suit="h", upside_down=True)
    assert who_wins(rules, a="9s Kd", b="9c Kh", board="9d 7c 3s 5h 2h") == "b"


def test_pairs_beat_flushes_ordem_completa():
    order = ["9h 8h 7h 6h 5h As Kd", *[EXAMPLES[n] for n in (
        "FOUR OF A KIND", "FULL HOUSE", "TWO PAIR", "PAIR", "FLUSH", "STRAIGHT",
    )], EXAMPLES["HIGH CARD"]]
    scores = [ev(hand, PAIRS_UP).score for hand in order]
    assert scores == sorted(scores, reverse=True)
    assert len(set(scores)) == len(scores)


def test_pairs_beat_flushes_par_ganha_de_flush():
    hands = {"a": "Ks 2s", "b": "Qd Qc", "board": "Ts 7s 4s 8h 3d"}
    assert who_wins(**hands) == "a"
    assert who_wins(PAIRS_UP, **hands) == "b"


def test_pairs_beat_flushes_trinca_conta_como_par():
    # Igual ao avaliador da gravacao da Sofia. Falta o grupo confirmar.
    assert ev(EXAMPLES["THREE OF A KIND"], PAIRS_UP).name == "PAIR"


def test_pairs_beat_flushes_com_dead_suit():
    rules = EvalRules(dead_suit="h", small_is_big=True)
    hands = {"a": "Ks 2s", "b": "Qd Qh", "board": "Ts 7s 4s 8h 3d"}
    assert who_wins(rules, **hands) == "a"  # a dama de copas morreu, e o par foi junto


# ---------- Entradas proibidas ----------

def test_recusa_regras_que_nao_podem_valer_juntas():
    with pytest.raises(ValueError):
        EvalRules(upside_down=True, small_is_big=True)


@pytest.mark.parametrize("suit", ["x", "", "sh"])
def test_recusa_naipe_invalido(suit):
    with pytest.raises(ValueError):
        EvalRules(dead_suit=suit)


@pytest.mark.parametrize("text", ["As", "As As", "2s 3s 4s 5s 6s 7s 8s 9s Ts"])
def test_recusa_mao_impossivel(text):
    with pytest.raises(ValueError):
        ev(text)


def test_recusa_pote_sem_ninguem():
    with pytest.raises(ValueError):
        winners({})


# ---------- Conferencia com sorteios ----------

@pytest.mark.parametrize("rules", [NO_RULES, PAIRS_UP], ids=["normal", "small_is_big"])
@pytest.mark.parametrize("size", [6, 7, 8])
def test_bate_com_testar_todos_os_grupos_de_5(size, rules):
    """O caminho lento e obvio: avaliar cada grupo de 5 e ficar com o melhor."""
    rng = random.Random(size)
    for _ in range(1000):
        cards = rng.sample(ALL_CARDS, size)
        slow = max(evaluate(five, rules).score for five in combinations(cards, 5))
        assert evaluate(cards, rules).score == slow, cards


@pytest.mark.parametrize("size", [7, 8])
def test_bate_com_o_pokerkit(size):
    """Sem regras, o vencedor tem de ser o mesmo do PokerKit."""
    pokerkit = pytest.importorskip("pokerkit")
    rng = random.Random(100 + size)
    seen = set()
    for _ in range(2000):
        cards = rng.sample(ALL_CARDS, size + size - 5)
        board, a, b = cards[:5], cards[5:size], cards[size:]
        ours = evaluate(a + board), evaluate(b + board)
        theirs = [pokerkit.StandardHighHand.from_game("".join(h), "".join(board)) for h in (a, b)]
        assert (ours[0].score > ours[1].score) == (theirs[0] > theirs[1]), cards
        assert (ours[0].score == ours[1].score) == (theirs[0] == theirs[1]), cards
        seen.update(h.name for h in ours)
    assert len(seen) >= 8  # o sorteio passou por quase todas as combinacoes
