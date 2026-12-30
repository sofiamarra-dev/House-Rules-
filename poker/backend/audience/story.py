"""Conta ao modelo o que a pessoa fez na mao, em poucas frases.

So entra o que ela viu: as cartas dela, a mesa e as cartas reveladas no showdown.
"""

from collections.abc import Collection, Sequence
from dataclasses import dataclass

from engine.evaluator import evaluate, winners
from engine.hand import HUMAN, Hand
from npc.brain import chen
from rules.history import caught_bluffing, moves

SMALL_HAND_BLINDS = 10  # 200 fichas. Abaixo disso, sem blefe nem all-in, a mao e morna

RANKS = {"A": "ás", "K": "rei", "Q": "dama", "J": "valete", "T": "10"}
PAIRS = {"A": "ases", "K": "reis", "Q": "damas", "J": "valetes", "T": "10"}
HANDS = {
    "HIGH CARD": "nada além de carta alta", "PAIR": "um par", "TWO PAIR": "dois pares",
    "THREE OF A KIND": "uma trinca", "STRAIGHT": "uma sequência", "FLUSH": "um flush",
    "FULL HOUSE": "um full house", "FOUR OF A KIND": "uma quadra",
    "STRAIGHT FLUSH": "um straight flush",
}
STREETS = {"preflop": "antes do flop", "flop": "no flop", "turn": "no turn", "river": "no river"}
NAMES = {1: "o Otto", 2: "a Nina", 3: "a Iris"}
RULES = {
    "OPEN_HAND": "{} joga com as cartas abertas", "THIRD_CARD": "{} recebeu uma carta extra",
    "BET_LID": "{} só pode apostar metade do pote", "TABLE_TAX": "{} pagou uma taxa ao pote",
    "BOUNTY": "há um prêmio para quem vencer {}", "DEAD_SUIT": "um naipe não vale nada",
    "UPSIDE_DOWN": "a pior mão vence", "SMALL_IS_BIG": "um par vale mais que um flush",
}
TIMES = {
    "fold_early": "desiste antes do flop", "fold_late": "desiste no meio da mão",
    "showdown": "perde no fim", "win": "ganha", "win_bluff": "ganha no blefe",
    "caught": "é pego blefando", "all_in": "aposta tudo",
}


@dataclass(frozen=True)
class Story:
    text: str
    play: str    # o lance principal, uma das chaves de TIMES
    dull: bool   # mao morna: a plateia nao pode exagerar


def tell(
    hand: Hand,
    stack_before: int,
    active_rules: Collection[tuple[str, int | None]] = (),
    past_plays: Sequence[str] = (),
) -> Story:
    """`active_rules`: (efeito, lugar atingido). `past_plays`: lances das maos anteriores."""
    me = hand.players[HUMAN]
    mine = [m for m in moves(hand) if m.seat == HUMAN]
    all_in = any(
        t == "action" and p["seat"] == HUMAN and p["kind"] == "all_in" for t, p in hand.events
    )
    award = next(p for t, p in hand.events if t == "pot_awarded")
    shown = award["hand_name"] is not None
    won = sum(w["amount"] for w in award["winners"] if w["seat"] == HUMAN)
    net = me.stack - stack_before
    small = SMALL_HAND_BLINDS * hand.blinds[1]
    big_pot = _pot(award) >= small

    text = [f"O jogador recebeu {_cards(me.cards)}{_quality(me.cards)}."]
    if stack_before <= small:
        text.append(f"Só tinha {stack_before} fichas, quase eliminado.")
    text += [
        f"Regra do Dealer nesta mão: {RULES[effect].format(_name(seat))}."
        for effect, seat in active_rules
    ]

    special = all_in
    if me.folded:
        early = mine[-1].street == "preflop"
        play = "fold_early" if early else "fold_late"
        text.append(_fold(hand, mine))
        if shown and _would_have_won(hand):
            special = big_pot
            text.append(f"Se tivesse ficado, teria ganhado o pote de {_pot(award)} fichas.")
        else:
            text.append("A mão seguiu sem ele.")
    else:
        text.append(_bets(hand, mine, all_in))
        nothing = bool(hand.board) and _has_nothing(hand)
        if not shown:
            bluff = nothing and any(m.kind == "raise" for m in mine)
            play = "win_bluff" if bluff else "win"
            special |= bluff and net >= small // 2
            text.append(
                f"{'Ele não tinha nada, mas todos' if bluff else 'Todos'} desistiram. "
                f"Ele ganhou {net} fichas."
            )
        else:
            caught = HUMAN in caught_bluffing(hand)
            play = "win" if won else "caught" if caught else "showdown"
            special |= caught
            turned = _last_card_changed(hand)
            special |= turned and big_pot
            text.append(_showdown(hand, award, net, caught, turned))
        if all_in:
            play = "all_in"
    if not me.stack:
        special = True
        text.append("Ficou sem nenhuma ficha.")

    streak = 1
    for old in reversed(past_plays):
        if old != play:
            break
        streak += 1
    if streak >= 2:
        text.append(f"É a {streak}ª mão seguida em que ele {TIMES[play]}.")
    dull = not special and abs(net) < small
    return Story(" ".join(text), play, dull)


def _name(seat: int | None) -> str:
    return "o jogador" if seat == HUMAN else NAMES.get(seat, "")


def _list(seats: Sequence[int]) -> str:
    names = [_name(s) for s in seats]
    return " e ".join([", ".join(names[:-1]), names[-1]] if len(names) > 1 else names)


def _capital(text: str) -> str:
    return text[0].upper() + text[1:]


def _cards(cards: Sequence[str]) -> str:
    ranks = sorted((c[0] for c in cards), key="23456789TJQKA".index, reverse=True)
    if len(ranks) == 2 and ranks[0] == ranks[1]:
        return f"par de {PAIRS.get(ranks[0], ranks[0])}"
    names = [RANKS.get(r, r) for r in ranks]
    return f"{', '.join(names[:-1])} e {names[-1]}"


def _quality(cards: Sequence[str]) -> str:
    if len(cards) != 2:
        return ""
    points = chen(cards)
    if points >= 14:
        return ", uma das melhores mãos iniciais"
    if points >= 10:
        return ", uma mão boa"
    return ", uma das piores mãos iniciais" if points <= 1 else ""


def _pot(award: dict) -> int:
    return sum(w["amount"] for w in award["winners"])


def _fold(hand: Hand, mine: list) -> str:
    paid = hand.players[HUMAN].paid
    last = mine[-1]
    raiser = None
    for move in moves(hand):
        if move == last:
            break
        if move.kind == "raise" and move.street == last.street and move.seat != HUMAN:
            raiser = move.seat
    pressure = f"{_capital(_name(raiser))} aumentou e ele" if raiser is not None else "Ele"
    entered = any(m.kind in ("call", "raise") for m in mine)
    cost = f", perdendo {paid} fichas" if entered else ""
    return f"{pressure} desistiu {STREETS[last.street]}{cost}."


def _bets(hand: Hand, mine: list, all_in: bool) -> str:
    raises = sum(m.kind == "raise" for m in mine)
    if all_in:
        rivals = [p.seat for p in hand.players if not p.folded and p.seat != HUMAN]
        answer = f" {_capital(_list(rivals))} {'foi' if len(rivals) == 1 else 'foram'} até o fim." \
            if rivals else ""
        return f"Apostou tudo, {hand.players[HUMAN].paid} fichas.{answer}"
    if raises:
        return f"Partiu para o ataque: aumentou {raises} {'vez' if raises == 1 else 'vezes'}."
    if any(m.kind == "call" for m in mine):
        return "Só pagou as apostas, sem aumentar nenhuma."
    return "Só passou a vez, sem apostar nada."


def _showdown(hand: Hand, award: dict, net: int, caught: bool, turned: bool) -> str:
    seats = [w["seat"] for w in award["winners"]]
    best = HANDS[award["hand_name"]]
    if HUMAN in seats:
        text = f"Ganhou com {best}" if seats[0] == HUMAN else "Ganhou só um pote paralelo"
        text += f" e {'levou' if net >= 0 else 'ainda perdeu'} {abs(net)} fichas."
        return text + (" Estava perdendo até a última carta virar." if turned else "")
    verb = "ganhou" if len(seats) == 1 else "ganharam"
    text = f"{_capital(_list(seats))} {verb} com {best}, e ele perdeu {-net} fichas."
    if caught:
        text += " Ele não tinha nada: foi pego blefando."
    return text + (" Estava ganhando até a última carta virar." if turned else "")


def _contenders(hand: Hand) -> list[int]:
    return [p.seat for p in hand.players if not p.folded]


def _wins(hand: Hand, seats: Sequence[int], board: Sequence[str]) -> bool:
    cards = {s: [*hand.players[s].cards, *board] for s in seats}
    return HUMAN in winners(cards, hand.rules)


def _last_card_changed(hand: Hand) -> bool:
    """O river trocou o vencedor, a favor ou contra a pessoa."""
    seats = _contenders(hand)
    return _wins(hand, seats, hand.board[:4]) != _wins(hand, seats, hand.board)


def _would_have_won(hand: Hand) -> bool:
    return _wins(hand, [HUMAN, *_contenders(hand)], hand.board)


def _has_nothing(hand: Hand) -> bool:
    cards = [*hand.players[HUMAN].cards, *hand.board]
    return evaluate(cards, hand.rules).name == "HIGH CARD"
