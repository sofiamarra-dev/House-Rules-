"""Um teste por efeito e um por combinacao proibida."""

import random

import pytest

from engine.hand import Hand, IllegalAction, Pot
from npc import simple
from rules.book import DURATIONS, EFFECTS, TRIGGERS, Evidence, InvalidRule, Proposal, RuleBook
from rules.history import History

# O 0 paga 10, o 1 paga 20 e o 2 joga primeiro. Lugar 2 e o lider, 1 e o menor
TARGETS = {"CHIP_LEADER": 2, "SHORT_STACK": 1}


def proposal(effect, target=None, trigger="NEXT_HAND", duration=1):
    target = target or ("CHIP_LEADER" if EFFECTS[effect][0] else "ALL")
    return Proposal(effect, trigger, target, duration, "RAISE_STAKES", Evidence("BIG_POT", 50))


def with_rule(effect, stacks=(2000, 2000, 2000, 2000), **options):
    """Mao nova com a regra ja valendo."""
    book, hand = RuleBook(1), Hand(stacks, 3, 1)
    book.propose(proposal(effect, **options), TARGETS)
    return book, hand, book.fire("NEXT_HAND", hand)


def play(hand, *moves):
    for move in moves:
        kind, amount = move if isinstance(move, tuple) else (move, 0)
        hand.act(hand.to_act, kind, amount)


def to_showdown(hand):
    while not hand.over:
        if hand.to_act is None:
            hand.advance()
        else:
            play(hand, "call" if hand.options().to_call else "check")


def set_cards(hand, board, **cards):
    for name, text in cards.items():
        hand.players[int(name[1])].cards = text.split()
    hand._deck._cards = board.split()


def of(hand, type_):
    return [p for t, p in hand.events if t == type_]


# ---------- Os 8 efeitos ----------

def test_plays_open_mostra_as_cartas_e_os_npcs_usam():
    _, hand, events = with_rule("OPEN_HAND")
    assert [t for t, _ in events] == ["rule_active", "cards_dealt"]
    assert events[1][1] == {"seat": 2, "cards": hand.players[2].cards, "visible": True}
    assert hand.rivals_seen_by(1) == [[None, None], hand.players[2].cards, [None, None]]


def test_extra_card_da_a_terceira_carta_sem_revelar():
    _, hand, events = with_rule("THIRD_CARD")
    assert len(hand.players[2].cards) == 3
    assert events[1][1] == {"seat": 2, "cards": [None] * 3, "visible": False}


def test_extra_card_conta_no_showdown():
    _, hand, _ = with_rule("THIRD_CARD")
    set_cards(hand, "Kc 9s 6h 4d 3c", s0="Qs Qh", s1="7d 2c", s2="2s 5h As")
    hand.players[2].cards = ["As", "2s", "Ah"]
    play(hand, "call", "fold", "call", "check")
    to_showdown(hand)
    assert of(hand, "pot_awarded")[0]["winners"] == [{"seat": 2, "amount": 60}]


@pytest.mark.parametrize("effect, field", [
    ("UPSIDE_DOWN", "upside_down"), ("SMALL_IS_BIG", "small_is_big"),
])
def test_regra_de_avaliacao_chega_ao_avaliador(effect, field):
    _, hand, _ = with_rule(effect)
    assert getattr(hand.rules, field)


def test_lowest_wins_da_o_pote_a_menor_mao():
    _, hand, _ = with_rule("UPSIDE_DOWN")
    set_cards(hand, "Kc 9s 6h 4d 3c", s0="As Ah", s1="7d 2c")
    play(hand, "fold", "fold", "call", "check")
    to_showdown(hand)
    assert of(hand, "pot_awarded")[0]["winners"][0]["seat"] == 1


def test_pairs_beat_flushes_da_o_pote_ao_par():
    _, hand, _ = with_rule("SMALL_IS_BIG")
    set_cards(hand, "Ts 7s 4s 8h 3d", s0="Ks 2s", s1="Qd Qc")
    play(hand, "fold", "fold", "call", "check")
    to_showdown(hand)
    assert of(hand, "pot_awarded")[0] == {
        "winners": [{"seat": 1, "amount": 40}], "hand_name": "PAIR"}


def test_dead_suit_sorteia_o_naipe_com_a_semente():
    suits = [RuleBook(seed).propose(proposal("DEAD_SUIT"), {}).suit for seed in range(40)]
    assert set(suits) == set("shdc")
    assert suits[7] == RuleBook(7).propose(proposal("DEAD_SUIT"), {}).suit
    book, hand, _ = with_rule("DEAD_SUIT")
    assert hand.rules.dead_suit == book.live[0].suit


def test_bet_limit():
    _, hand, _ = with_rule("BET_LID")
    # Preflop: pote de 30, entao pode subir 15, menos que o minimo de 20: nao aumenta
    assert (hand.options().seat, hand.options().max_raise) == (2, 0)
    play(hand, "call", "call", "call", "check")
    hand.advance()
    play(hand, "check", "check")
    # Flop: pote de 80, entao aposta ate 40
    assert (hand.options().min_raise, hand.options().max_raise) == (20, 40)
    with pytest.raises(IllegalAction):
        play(hand, ("raise", 41))
    play(hand, ("raise", 40), ("raise", 200), "fold", "fold")
    # Pagar nunca tem limite. Subir: 160 a pagar mais metade do pote de 320
    assert (hand.options().to_call, hand.options().max_raise) == (160, 320)


def test_bet_limit_nao_impede_pagar_all_in():
    _, hand, _ = with_rule("BET_LID")
    play(hand, "call", ("raise", 2000), "fold", "fold")
    assert hand.options().to_call == 1980
    play(hand, "call")
    assert hand.pot == 4030


def test_tax_vai_para_o_pote_principal():
    _, hand, events = with_rule("TABLE_TAX")
    assert events[1] == ("tax_paid", {"seat": 2, "amount": 40, "stack": 1960, "pot": 70})
    assert hand.options().to_call == 20  # nao conta como aposta dele
    play(hand, "call", "call", "call", "check")
    assert hand.pots() == [Pot(120, (0, 1, 2, 3))]


def test_tax_para_no_que_o_alvo_tem():
    _, hand, events = with_rule("TABLE_TAX", stacks=(2000, 2000, 25, 2000))
    assert events[1][1]["amount"] == 25
    assert hand.to_act == 3  # sem fichas, ele perde a vez, mas ainda disputa o que pagou
    play(hand, "call", "call", "check")
    assert hand.pots() == [Pot(25, (0, 1, 2, 3)), Pot(60, (0, 1, 3))]
    to_showdown(hand)
    assert sum(hand.stacks) == 6025


def test_tax_nao_cobra_quem_desistiu():
    book, hand = RuleBook(1), Hand([2000] * 4, 3, 1)
    book.propose(proposal("TABLE_TAX", trigger="ON_FLOP"), TARGETS)
    play(hand, "fold", "call", "call", "check")
    hand.advance()
    assert [t for t, _ in book.fire("ON_FLOP", hand)] == ["rule_active"]
    assert hand.stacks[2] == 2000


def bounty_hand(stacks=(2000, 2000, 2000, 2000), **cards):
    _, hand, _ = with_rule("BOUNTY", stacks=stacks)
    set_cards(hand, "Kc 9s 6h 4d 3c", **cards)
    return hand


def test_wanted_paga_quem_venceu_o_alvo():
    hand = bounty_hand(s0="As Ah", s1="7d 2c", s2="Qs Qh")
    play(hand, "call", "fold", "call", "check")
    to_showdown(hand)
    assert of(hand, "bounty_paid")[0]["amount"] == 60
    assert hand.stacks == [2100, 1980, 1920, 2000]  # ganhou 40 dos outros e mais 60


def test_wanted_divide_entre_os_vencedores():
    hand = bounty_hand(s0="As Qh", s1="Ad Qc", s2="7s 2h")
    play(hand, "call", "fold", "call", "check")
    to_showdown(hand)
    assert hand.stacks == [2040, 2040, 1920, 2000]


def test_wanted_para_no_que_o_alvo_tem():
    hand = bounty_hand((2000, 2000, 50, 2000), s0="As Ah", s1="7d 2c", s2="Qs Qh")
    play(hand, "call", "fold", "call", "check")
    to_showdown(hand)
    assert of(hand, "bounty_paid")[0]["amount"] == 30
    assert hand.stacks[2] == 0


@pytest.mark.parametrize("moves, cards", [
    (["fold", "fold", "call", "check"], {"s2": "Qs Qh"}),                   # o alvo desistiu
    (["call", "fold", "call", "check"], {"s0": "7s 2h", "s2": "As Ah"}),    # o alvo ganhou
])
def test_wanted_nao_cobra(moves, cards):
    hand = bounty_hand(**{"s0": "Js 5h", "s1": "7d 2c", **cards})
    play(hand, *moves)
    to_showdown(hand)
    assert not of(hand, "bounty_paid")


# ---------- Quando comeca e quando acaba ----------

def finish(book, hand):
    to_showdown(hand)
    return book.end_hand()


def test_regra_dura_o_numero_de_maos_e_sai():
    book, hand, _ = with_rule("UPSIDE_DOWN", duration=2)
    assert finish(book, hand) == []
    hand = Hand([2000] * 4, 0, 2)
    assert book.fire("NEXT_HAND", hand) == [("rule_active", {"rule_id": "r1", "hands_left": 1})]
    assert hand.rules.upside_down
    assert finish(book, hand) == [("rule_expired", {"rule_id": "r1", "hands_left": 0})]
    hand = Hand([2000] * 4, 1, 3)
    assert book.fire("NEXT_HAND", hand) == []
    assert not hand.rules.upside_down


def test_regra_do_flop_espera_o_flop_e_depois_vale_desde_o_inicio():
    book, hand = RuleBook(1), Hand([2000] * 4, 3, 1)
    book.propose(proposal("UPSIDE_DOWN", trigger="ON_FLOP", duration=2), {})
    assert book.fire("NEXT_HAND", hand) == []
    assert book.active() == []
    play(hand, "fold", "fold", "fold")  # acabou antes do flop: nao gasta duracao
    assert book.end_hand() == []
    hand = Hand([2000] * 4, 0, 2)
    book.fire("NEXT_HAND", hand)
    assert not hand.rules.upside_down
    book.fire("ON_FLOP", hand)
    assert hand.rules.upside_down
    finish(book, hand)
    hand = Hand([2000] * 4, 1, 3)
    book.fire("NEXT_HAND", hand)
    assert hand.rules.upside_down


def test_regra_nao_entra_no_meio_das_apostas():
    book, hand = RuleBook(1), Hand([2000] * 4, 3, 1)
    book.propose(proposal("TABLE_TAX"), TARGETS)
    play(hand, "call")
    with pytest.raises(IllegalAction):
        book.fire("NEXT_HAND", hand)
    assert hand.stacks == [1990, 1980, 1980, 2000]


# ---------- Conferidor ----------

ONE_PLAYER = [e for e, (single, _) in EFFECTS.items() if single]


@pytest.mark.parametrize("effect, trigger", [
    (e, t) for e, (_, allowed) in EFFECTS.items() for t in TRIGGERS if t not in allowed
])
def test_recusa_gatilho_proibido(effect, trigger):
    with pytest.raises(InvalidRule):
        RuleBook(1).propose(proposal(effect, trigger=trigger), TARGETS)


@pytest.mark.parametrize("effect", EFFECTS)
def test_recusa_alvo_proibido(effect):
    wrong = "ALL" if effect in ONE_PLAYER else "CHIP_LEADER"
    with pytest.raises(InvalidRule):
        RuleBook(1).propose(proposal(effect, target=wrong), TARGETS)


@pytest.mark.parametrize("change", [
    {"effect": "HAND_SWAP"}, {"duration": 0}, {"duration": 4}, {"target": "TOP_BLUFFER"},
    {"trigger": "ON_RIVER"},
])
def test_recusa_o_que_nao_existe(change):
    fields = {"effect": "BOUNTY", "trigger": "NEXT_HAND", "target": "CHIP_LEADER", "duration": 1}
    book = RuleBook(1)
    with pytest.raises(InvalidRule):
        book.propose(Proposal(**{**fields, **change}, intent="EXPOSE",
                              evidence=Evidence("BIG_POT", 50)), TARGETS)
    assert not book.live


@pytest.mark.parametrize("first, second", [
    ("UPSIDE_DOWN", "SMALL_IS_BIG"), ("SMALL_IS_BIG", "UPSIDE_DOWN"), ("DEAD_SUIT", "DEAD_SUIT"),
])
def test_recusa_combinacao_proibida(first, second):
    book = RuleBook(1)
    book.propose(proposal(first), {})
    with pytest.raises(InvalidRule):
        book.propose(proposal(second), {})


def test_recusa_a_terceira_regra():
    book = RuleBook(1)
    book.propose(proposal("DEAD_SUIT"), TARGETS)
    book.propose(proposal("BOUNTY"), TARGETS)
    with pytest.raises(InvalidRule):
        book.propose(proposal("THIRD_CARD"), TARGETS)
    assert book.catalog(TARGETS) == []


def test_mesmo_efeito_so_volta_depois_de_uma_mao_de_folga():
    book, hand, _ = with_rule("DEAD_SUIT")
    finish(book, hand)
    with pytest.raises(InvalidRule):
        book.propose(proposal("DEAD_SUIT"), {})
    finish(book, Hand([2000] * 4, 0, 2))
    book.propose(proposal("DEAD_SUIT"), {})


def test_no_maximo_uma_regra_seguida_contra_a_pessoa():
    me = {"CHIP_LEADER": 0, "SHORT_STACK": 0, "LAST_AGGRESSOR": 3}
    book = RuleBook(1)
    book.propose(proposal("BOUNTY"), me)
    with pytest.raises(InvalidRule):
        book.propose(proposal("TABLE_TAX"), me)
    book.propose(proposal("THIRD_CARD"), me)  # ajuda, entao pode


def test_tudo_do_catalogo_e_aceito():
    catalog = RuleBook(1).catalog(TARGETS)
    assert {c[0] for c in catalog} == set(EFFECTS)
    for effect, trigger, target in catalog:
        RuleBook(1).propose(proposal(effect, target, trigger), TARGETS)


# ---------- Sinais e papeis ----------

def test_papeis_na_mesa_e_empate_fica_com_o_menor_lugar():
    history = History()
    assert history.targets([2000, 3000, 3000, 500]) == {"CHIP_LEADER": 1, "SHORT_STACK": 3}
    hand = Hand([2000] * 4, 3, 1)
    play(hand, ("raise", 60), "fold", "fold", "fold")
    history.record(hand)
    targets = history.targets(hand.stacks)
    assert (targets["LAST_AGGRESSOR"], targets["TOP_FOLDER"]) == (2, 0)
    assert "TOP_BLUFFER" not in targets


def test_all_in_so_para_pagar_nao_e_agressao():
    history, hand = History(), Hand([2000, 2000, 2000, 50], 3, 1)
    play(hand, ("raise", 60), "call", "fold", "fold")
    to_showdown(hand)
    history.record(hand)
    assert history.targets(hand.stacks)["LAST_AGGRESSOR"] == 2


def test_sinais_de_fichas():
    signals = {s.signal: s.value for s in History().signals([3700, 180, 2120, 2000])}
    assert signals == {"LEADER_DOMINANCE": 46, "SHORT_STACK": 180}
    assert History().signals([2000] * 4) == []


def test_sinais_de_folds_e_maos_sem_showdown():
    history = History()
    for _ in range(3):
        hand = Hand([2000] * 4, 3, 1)
        play(hand, ("raise", 60), "fold", "fold", "fold")
        history.record(hand)
    signals = {s.signal: s.value for s in history.signals([2000] * 4)}
    assert signals == {"FOLD_STREAK": 3, "NO_SHOWDOWN": 3}


def test_blefe_revelado_e_pote_grande():
    history = History()
    for _ in range(2):
        hand = Hand([2000] * 4, 3, 1)
        set_cards(hand, "Kc 9s 6h 4d 3c", s0="As Ah", s1="7d 2c", s2="Qs Jh")
        play(hand, "call", "fold", "call", "fold")
        hand.advance()
        play(hand, "check", ("raise", 500), "call")  # o 2 aposta sem ter nada
        to_showdown(hand)
        history.record(hand)
    signals = {s.signal: s.value for s in history.signals([2000] * 4)}
    assert signals == {"BLUFF_STREAK": 2, "BIG_POT": 53}
    assert history.targets([2000] * 4)["TOP_BLUFFER"] == 2


# ---------- Invariantes com regras sorteadas ----------

@pytest.mark.parametrize("group", range(3))
def test_fichas_fecham_com_qualquer_combinacao_de_regras(group):
    rng = random.Random(group)
    seen = set()
    for seed in range(400):
        stacks = [rng.choice([rng.randint(1, 80), rng.randint(80, 800), 2000]) for _ in range(4)]
        book, hand = RuleBook(seed), Hand(stacks, rng.randrange(4), seed)
        targets = {"CHIP_LEADER": rng.randrange(4), "SHORT_STACK": rng.randrange(4)}
        for _ in range(2):
            effect = rng.choice(sorted({c[0] for c in book.catalog(targets)}))
            trigger, target = rng.choice([c[1:] for c in book.catalog(targets) if c[0] == effect])
            book.propose(proposal(effect, target, trigger, rng.choice(DURATIONS)), targets)
            seen.add(effect)

        total = sum(stacks)

        def check(total=total, hand=hand):
            assert min(hand.stacks) >= 0
            assert sum(hand.stacks) + (0 if hand.over else hand.pot) == total
            if not hand.over:
                assert sum(p.amount for p in hand.pots()) == hand.pot
        book.fire("NEXT_HAND", hand)
        check()
        while not hand.over:
            if hand.to_act is None:
                if hand.street == "river":
                    book.fire("ON_SHOWDOWN", hand)
                hand.advance()
                if not hand.over and hand.street != "river":
                    book.fire(f"ON_{hand.street.upper()}", hand)
            else:
                player = hand.players[hand.to_act]
                hand.act(player.seat, *simple.choose(
                    hand.options(), player.cards, hand.board, hand.pot,
                    hand.rivals_seen_by(player.seat), rng, hand.rules, samples=4))
            check()
    assert seen == set(EFFECTS)
