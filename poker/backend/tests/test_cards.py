import pytest

from engine.cards import ALL_CARDS, Deck


def test_baralho_tem_52_cartas_diferentes():
    cards = Deck(seed=1).draw(52)
    assert len(set(cards)) == 52
    assert set(cards) == set(ALL_CARDS)


def test_mesma_semente_da_a_mesma_ordem():
    assert Deck(seed=7).draw(52) == Deck(seed=7).draw(52)


def test_sementes_diferentes_dao_ordens_diferentes():
    assert Deck(seed=7).draw(52) != Deck(seed=8).draw(52)


def test_carta_tirada_nao_volta():
    deck = Deck(seed=1)
    first, second = deck.draw(2), deck.draw(5)
    assert not set(first) & set(second)
    assert len(deck) == 45


@pytest.mark.parametrize("count", [-1, 0, 53])
def test_recusa_quantidade_impossivel(count):
    deck = Deck(seed=1)
    with pytest.raises(ValueError):
        deck.draw(count)
    assert len(deck) == 52
