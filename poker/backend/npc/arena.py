"""Mede os NPCs em 2.000 maos. Rode em poker/backend, leva menos de 1 minuto:

    python -m npc.arena

O criterio: cada NPC ganha fichas contra um bot aleatorio e contra um que sempre paga.
"""

import random
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

from engine.hand import Hand
from npc.brain import View, choose, look
from npc.personality import PERSONALITIES
from npc.reads import Reads
from rules.history import moves

STACK, MATCH, PARTS = 2000, 10, 4


def random_bot(view: View, rng: random.Random) -> tuple[str, int]:
    options = view.options
    kinds = ["fold", "call" if options.to_call else "check"]
    if options.max_raise and rng.random() < 0.5:
        return "raise", rng.randint(options.min_raise, options.max_raise)
    return rng.choice(kinds), 0


def caller_bot(view: View, rng: random.Random) -> tuple[str, int]:
    return ("call" if view.options.to_call else "check"), 0


BOTS = {"aleatorio": random_bot, "sempre paga": caller_bot}


def play(names: list[str], hands: int, seed: int, samples: int = 60) -> Counter:
    """Joga e devolve as contas de cada lugar: fichas, entradas, aumentos e calls."""
    rng, count, reads = random.Random(seed), Counter(), Reads()
    for number in range(hands):
        if number % MATCH == 0:
            reads = Reads()  # partida nova: ninguem se conhece
        hand = Hand([STACK] * 4, number % 4, rng.randrange(2**31))
        while not hand.over:
            if hand.to_act is None:
                hand.advance()
                continue
            seat, view = hand.to_act, look(hand, reads)
            bot = BOTS.get(names[seat])
            move = bot(view, rng) if bot else choose(
                view, PERSONALITIES[names[seat]], rng, samples)
            hand.act(seat, *move)
        reads.record(hand)
        for player in hand.players:
            count["fichas", player.seat] += player.stack - STACK
        entered = {
            m.seat for m in moves(hand) if m.street == "preflop" and m.kind in ("call", "raise")
        }
        count.update(("entrou", seat) for seat in entered)
        count.update((m.kind, m.seat) for m in moves(hand))
    return count


def _job(job: tuple[list[str], int, int]) -> Counter:
    return play(*job)


def main(hands: int = 2000) -> None:
    tables = [[npc] + [bot] * 3 for npc in PERSONALITIES for bot in BOTS]
    tables.append(["sempre paga", *PERSONALITIES])
    jobs = [(names, hands // PARTS, seed) for names in tables for seed in range(PARTS)]
    with ProcessPoolExecutor() as pool:
        parts = list(pool.map(_job, jobs))
    for i, names in enumerate(tables):
        total = sum(parts[i * PARTS:(i + 1) * PARTS], Counter())
        # Counter apaga os negativos na soma, entao as fichas sao somadas a parte
        chips = [sum(p["fichas", s] for p in parts[i * PARTS:(i + 1) * PARTS]) for s in range(4)]
        print(f"\n{' x '.join(names)}")
        for seat, name in enumerate(names):
            raises, calls = total["raise", seat], total["call", seat]
            print(f"  {name:12} {chips[seat] / hands:+7.1f} fichas por mao"
                  f"   entra {total['entrou', seat] / hands:4.0%}"
                  f"   aumenta {raises / max(1, raises + calls):4.0%}")


if __name__ == "__main__":
    main()
