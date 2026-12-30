"""Como um NPC decide. Igual para todos; so mudam os numeros da personalidade.

1. Forca da mao: formula de Chen antes do flop, simulacao (`equity`) depois dele.
2. Preco: quanto custa continuar, comparado ao que da para ganhar.
3. Medo: aposta alta costuma ser mao boa, entao a chance estimada cai.
4. Leitura: contra quem blefa muito, o medo diminui; contra quem so aposta com mao boa, aumenta.
5. Sorteio: com a mesma mao, nem sempre a mesma jogada.
"""

import math
import random
from collections.abc import Sequence
from dataclasses import dataclass

from engine.evaluator import NO_RULES, EvalRules
from engine.hand import Hand, Options
from npc.equity import equity
from npc.personality import Personality
from npc.reads import NO_READS, Reads
from rules.history import moves

NOISE = 0.03


@dataclass(frozen=True)
class View:
    """Tudo o que o jogador da vez pode saber. Carta escondida dos outros vem como None."""

    options: Options
    cards: Sequence[str]
    board: Sequence[str]
    pot: int
    stack: int
    big_blind: int
    rules: EvalRules
    rivals: Sequence[Sequence[str | None]]
    rival_seats: Sequence[int]
    position: float         # 0 = primeiro a jogar, 1 = ultimo (ja viu o que os outros fizeram)
    aggressor: int | None   # quem fez a ultima aposta desta rodada
    reads: Reads


def look(hand: Hand, reads: Reads = NO_READS) -> View:
    """A mesa do ponto de vista de quem esta na vez."""
    options = hand.options()
    seat = options.seat
    order = hand.acting_order
    aggressor = None
    for move in moves(hand):
        if move.kind == "raise" and move.street == hand.street and move.seat != seat:
            aggressor = move.seat
    return View(
        options=options,
        cards=hand.players[seat].cards,
        board=hand.board,
        pot=hand.pot,
        stack=hand.players[seat].stack,
        big_blind=hand.blinds[1],
        rules=hand.rules,
        rivals=hand.rivals_seen_by(seat),
        rival_seats=[s for s in order if s != seat],
        position=order.index(seat) / (len(order) - 1),
        aggressor=aggressor,
        reads=reads,
    )


def chen(cards: Sequence[str]) -> int:
    """Nota de Chen para as 2 cartas iniciais: AA = 20, AK do mesmo naipe = 12, 7 e 2 = -1."""
    values = sorted(("23456789TJQKA".index(c[0]) + 2 for c in cards), reverse=True)
    high, low = values
    points = {14: 10, 13: 8, 12: 7, 11: 6}.get(high, high / 2)
    if high == low:
        return math.ceil(max(5, points * 2))
    if cards[0][1] == cards[1][1]:
        points += 2
    gap = high - low - 1
    points -= {0: 0, 1: 1, 2: 2, 3: 4}.get(gap, 5)
    if gap <= 1 and high < 12:
        points += 1  # pode virar sequencia para cima
    return math.ceil(points)


def choose(
    view: View, who: Personality, rng: random.Random, samples: int = 500
) -> tuple[str, int]:
    """Devolve a jogada no formato do motor: ("call", 0), ("raise", 120)..."""
    # A formula de Chen so vale para 2 cartas, sem regra que mude a avaliacao nem carta aberta
    plain = len(view.cards) == 2 and view.rules == NO_RULES
    if not view.board and plain and not any(card for rival in view.rivals for card in rival):
        return _before_flop(view, who, rng)
    return _by_chance(view, who, rng, samples)


def _trust(view: View, who: Personality) -> float:
    """Quanto acreditar na aposta: 1 = normal, menos contra quem blefa, mais contra quem nao."""
    if view.aggressor is None:
        return 1
    return 1 - who.adapt * view.reads.looseness(view.aggressor)


def _before_flop(view: View, who: Personality, rng: random.Random) -> tuple[str, int]:
    to_call = view.options.to_call
    points = chen(view.cards) + view.position + rng.gauss(0, 0.7)

    # Cada vez que o preco dobra, a mao precisa ser 1,3 ponto melhor
    price_up = 1.3 * math.log2(max(1, to_call / view.big_blind)) * _trust(view, who)
    if to_call and to_call / (view.pot + to_call) < 0.2:
        price_up -= 1.5  # barato para o tamanho do pote

    if points >= who.raise_from + price_up * 1.5 and rng.random() < who.aggression:
        return _raise(view, who, rng, strong=points >= 13)
    if not to_call:
        return "check", 0
    if points >= who.enter + price_up:
        return "call", 0
    if to_call <= view.big_blind and rng.random() < who.bluff * 0.25:
        return _raise(view, who, rng, strong=False)
    return "fold", 0


def _by_chance(
    view: View, who: Personality, rng: random.Random, samples: int
) -> tuple[str, int]:
    to_call = view.options.to_call
    chance = equity(view.cards, view.board, view.rivals, rng, view.rules, samples)
    hidden = sum(None in rival for rival in view.rivals) / len(view.rivals)

    # A simulacao supoe que os outros tem cartas quaisquer. Quem aposta alto costuma ter mais
    pressure = min(1, to_call / view.pot) if view.pot else 0
    chance -= 0.6 * pressure * (1 - chance) * hidden * _trust(view, who)
    chance += rng.gauss(0, NOISE) * hidden

    # Mao boa: bem acima da fatia justa. Com 2 na mao, 67%; com 4, 51%
    fair = 1 / (len(view.rivals) + 1)
    good = fair + 0.35 * (1 - fair) + (0.05 if to_call else 0)
    if chance >= good and rng.random() < who.aggression:
        return _raise(view, who, rng, strong=chance >= 0.8)

    if chance < good and rng.random() < _bluff_rate(view, who):
        return _raise(view, who, rng, strong=False)
    if not to_call:
        return "check", 0

    # Pagar 50 para disputar 200 no total custa 25%: com 30% de chance, vale
    price = to_call / (view.pot + to_call)
    curiosity = who.curiosity * (1 - 0.7 * to_call / view.stack)  # menos quando vale tudo
    return ("call", 0) if chance >= price - curiosity else ("fold", 0)


def _bluff_rate(view: View, who: Personality) -> float:
    """Blefar rende mais contra poucos, em ultimo lugar e contra quem costuma desistir."""
    folds = sum(view.reads.folds(s) for s in view.rival_seats) / len(view.rival_seats)
    crowd = {1: 1, 2: 0.6}.get(len(view.rivals), 0.3)
    rate = who.bluff * crowd * (0.6 + 0.8 * view.position)
    rate *= 1 + who.adapt * 2.5 * (folds - 0.4)
    return rate * (0.2 if view.options.to_call else 1)


def _raise(
    view: View, who: Personality, rng: random.Random, strong: bool
) -> tuple[str, int]:
    """Aumenta, se a regra e o bom senso deixam. Senao, paga ou da check."""
    options = view.options
    fallback = ("call", 0) if options.to_call else ("check", 0)
    if not options.max_raise:
        return fallback
    extra = (view.pot + options.to_call) * rng.uniform(*who.size)
    amount = options.to_call + round(extra / 10) * 10
    amount = max(options.min_raise, min(amount, options.max_raise))
    if amount > 0.5 * view.stack:
        # Metade do stack ja prende o jogador na mao: ou vai com tudo, ou nao aumenta
        if not strong:
            return fallback
        amount = options.max_raise
    return "raise", amount
