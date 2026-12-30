"""Avaliador: transforma as cartas de um jogador em uma nota que da para comparar.

    evaluate(["As", "Ah", "Kd", "9c", "5s", "3h", "2d"])
    -> name  = "PAIR"
       score = (1, 14, 13, 9, 5, 0)
                |  |   |---------- as cartas que desempatam: rei, 9 e 5
                |  |-------------- par de ases (as = 14)
                |----------------- forca da combinacao: par = 1

O Python compara a nota da esquerda para a direita: primeiro a combinacao, depois as cartas.
**A nota maior sempre vence**, com qualquer regra ativa. Notas iguais dividem o pote.
"""

from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass

from engine.cards import RANKS, SUITS

# "As" -> (14, "s"). Tabela pronta porque os NPCs vao avaliar milhares de maos por jogada.
_CARDS = {r + s: (value, s) for value, r in enumerate(RANKS, start=2) for s in SUITS}

# Da mais forte para a mais fraca. Os nomes sao os que aparecem na tela.
NORMAL_ORDER = (
    "STRAIGHT FLUSH", "FOUR OF A KIND", "FULL HOUSE", "FLUSH", "STRAIGHT",
    "THREE OF A KIND", "TWO PAIR", "PAIR", "HIGH CARD",
)
# SMALL_IS_BIG: dois pares e par sobem para cima do flush
SMALL_IS_BIG_ORDER = (
    "STRAIGHT FLUSH", "FOUR OF A KIND", "FULL HOUSE", "TWO PAIR", "PAIR",
    "FLUSH", "STRAIGHT", "THREE OF A KIND", "HIGH CARD",
)


@dataclass(frozen=True)
class EvalRules:
    """So as regras do Dealer que mudam quem vence. As outras nao passam por aqui."""

    dead_suit: str | None = None  # DEAD_SUIT: "s", "h", "d" ou "c"
    upside_down: bool = False     # UPSIDE_DOWN: a menor mao vence
    small_is_big: bool = False    # SMALL_IS_BIG: par e dois pares acima de flush

    def __post_init__(self):
        if self.dead_suit is not None and self.dead_suit not in tuple(SUITS):
            raise ValueError(f"naipe invalido: {self.dead_suit!r}")
        if self.upside_down and self.small_is_big:
            raise ValueError("UPSIDE_DOWN e SMALL_IS_BIG nao podem valer juntas")


NO_RULES = EvalRules()


@dataclass(frozen=True)
class HandValue:
    name: str
    score: tuple[int, ...]


def evaluate(cards: Sequence[str], rules: EvalRules = NO_RULES) -> HandValue:
    """Acha a melhor mao de ate 5 cartas entre 2 e 8 (as do jogador mais as da mesa)."""
    if not 2 <= len(cards) <= 8:
        raise ValueError(f"esperava de 2 a 8 cartas, vieram {len(cards)}")
    if len(set(cards)) != len(cards):
        raise ValueError(f"carta repetida em {list(cards)}")

    # DEAD_SUIT: as cartas do naipe morto somem antes de qualquer conta
    alive = [_CARDS[card] for card in cards if card[1] != rules.dead_suit]

    found = _find_combinations(alive)
    order = SMALL_IS_BIG_ORDER if rules.small_is_big else NORMAL_ORDER
    name = next(n for n in order if n in found)  # a mais forte que o jogador tem

    strength = len(order) - 1 - order.index(name)
    values = found[name]
    # Com DEAD_SUIT podem sobrar menos de 5 cartas. O 0 marca o lugar vazio, que perde de
    # qualquer carta, e deixa todas as notas do mesmo tamanho.
    score = (strength, *values, *[0] * (5 - len(values)))
    if rules.upside_down:
        # Trocar o sinal inverte a comparacao: 1 < 8, mas -1 > -8. Assim a menor mao vence,
        # e quem usa a nota continua procurando a maior.
        score = tuple(-n for n in score)
    return HandValue(name, score)


def winners(hands: dict[int, Sequence[str]], rules: EvalRules = NO_RULES) -> list[int]:
    """Lugares que ganham um pote. Mais de um lugar quer dizer empate.

    `hands` tem so quem disputa aquele pote: {lugar: cartas dele + cartas da mesa}.
    """
    if not hands:
        raise ValueError("ninguem disputa este pote")
    scores = {seat: evaluate(cards, rules).score for seat, cards in hands.items()}
    best = max(scores.values())
    return sorted(seat for seat, score in scores.items() if score == best)


def _find_combinations(alive: list[tuple[int, str]]) -> dict[str, list[int]]:
    """Todas as combinacoes que o jogador tem, com os valores que desempatam cada uma.

    Quem tem trinca tambem tem par. Na ordem normal isso nao muda nada, porque a trinca
    vem antes. Com SMALL_IS_BIG, a trinca passa a contar como par, que ali vale mais.
    """
    count = Counter(value for value, _ in alive)
    values = sorted(count, reverse=True)  # sem repetir, do maior para o menor

    def with_kickers(*used: int, kickers: int) -> list[int]:
        """Completa a mao com as maiores cartas que sobraram."""
        return [*used, *[v for v in values if v not in used][:kickers]]

    pairs = [v for v in values if count[v] >= 2]
    trips = [v for v in values if count[v] >= 3]
    quads = [v for v in values if count[v] == 4]

    found = {"HIGH CARD": values[:5]}
    if pairs:
        found["PAIR"] = with_kickers(pairs[0], kickers=3)
    if len(pairs) >= 2:
        found["TWO PAIR"] = with_kickers(pairs[0], pairs[1], kickers=1)
    if trips:
        found["THREE OF A KIND"] = with_kickers(trips[0], kickers=2)
        # O par do full house pode sair de uma segunda trinca
        other_pairs = [v for v in pairs if v != trips[0]]
        if other_pairs:
            found["FULL HOUSE"] = [trips[0], other_pairs[0]]
    if quads:
        found["FOUR OF A KIND"] = with_kickers(quads[0], kickers=1)
    if high := _straight_high(values):
        found["STRAIGHT"] = [high]

    # Com no maximo 8 cartas, so um naipe pode ter 5
    for suit in SUITS:
        suited = sorted((v for v, s in alive if s == suit), reverse=True)
        if len(suited) >= 5:
            found["FLUSH"] = suited[:5]
            if high := _straight_high(suited):
                found["STRAIGHT FLUSH"] = [high]
    return found


def _straight_high(values: list[int]) -> int | None:
    """Maior carta da melhor sequencia, ou None. O as tambem vale 1, em A-2-3-4-5."""
    present = set(values)
    if 14 in present:
        present.add(1)
    for high in range(14, 4, -1):
        if all(high - i in present for i in range(5)):
            return high
    return None
