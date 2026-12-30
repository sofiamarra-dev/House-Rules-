"""Uma mao de poker, das primeiras apostas ate alguem levar o pote.

O motor nunca espera ninguem. Ele guarda a mesa e diz o que falta acontecer:

    hand = Hand(stacks=[2000, 2000, 2000, 2000], button=0, seed=7)
    while not hand.over:
        if hand.to_act is not None:      # e a vez de alguem
            hand.act(hand.to_act, "call")   # ou "check", "fold", ("raise", 60)
        else:                            # a rodada de apostas acabou
            hand.advance()               # abre as proximas cartas, ou o showdown

A pausa antes do `advance` e o unico momento em que uma regra do Dealer pode entrar.

`act` e `advance` devolvem o que aconteceu, no formato do contrato: (type, payload).
As cartas escondidas dos NPCs saem como None, entao nao tem como vazarem para a tela.
"""

from collections.abc import Sequence
from dataclasses import dataclass, field

from engine.cards import Deck
from engine.evaluator import NO_RULES, EvalRules, evaluate, winners

SEATS = 4
HUMAN = 0
STREETS = {"preflop": ("flop", 3), "flop": ("turn", 1), "turn": ("river", 1)}

Event = tuple[str, dict]


class IllegalAction(ValueError):
    """Jogada que a regra nao permite. A mesa continua como estava."""


@dataclass
class Player:
    seat: int
    stack: int
    cards: list[str] = field(default_factory=list)
    bet: int = 0         # o que apostou nesta rodada
    paid: int = 0        # o que ja colocou no pote na mao inteira
    folded: bool = False
    acted: bool = False  # ja jogou nesta rodada


@dataclass(frozen=True)
class Options:
    """O que o jogador da vez pode fazer. Desistir pode sempre.

    Os valores sao as fichas que saem do stack dele nesta jogada, como no contrato.
    """

    seat: int
    to_call: int    # 0 = pode dar check
    min_raise: int  # 0 = nao pode aumentar
    max_raise: int
    limited: bool = False  # BET_LID: o maximo e metade do pote, e nao o stack


@dataclass(frozen=True)
class Pot:
    amount: int
    contenders: tuple[int, ...]  # quem pode ganhar este pote


class Hand:
    def __init__(
        self,
        stacks: Sequence[int],
        button: int,
        seed: int,
        number: int = 1,
        blinds: tuple[int, int] = (10, 20),
        rules: EvalRules = NO_RULES,
    ):
        if len(stacks) != SEATS or min(stacks) <= 0:
            raise ValueError("a mao precisa de 4 jogadores com fichas")
        if button not in range(SEATS):
            raise ValueError(f"lugar invalido para o botao: {button}")

        self.players = [Player(seat, stack) for seat, stack in enumerate(stacks)]
        self.button = button
        self.blinds = blinds
        self.rules = rules  # pode mudar entre as rodadas de apostas
        self.open_seats: set[int] = set()   # OPEN_HAND: joga com as cartas viradas para todos
        self.limited_seat: int | None = None          # BET_LID
        self.bounty: tuple[int, int] | None = None    # BOUNTY: (lugar, valor)
        self.street = "preflop"
        self.board: list[str] = []
        self.to_act: int | None = None
        self.over = False
        self.events: list[Event] = []  # tudo o que ja aconteceu na mao

        self._tax = 0          # fichas da TABLE_TAX no pote principal
        self._betting = False  # alguem ja jogou nesta rodada, e ela nao acabou
        self._deck = Deck(seed)
        self._emit("hand_started", hand=number, button=button, blinds=blinds, seed=seed)

        small, big = self._from_button()[:2]
        self._pay(small, min(blinds[0], small.stack))
        self._pay(big, min(blinds[1], big.stack))
        # Quem tem menos que o blind entra all-in, mas os outros pagam o blind inteiro
        self._current_bet = blinds[1]
        self._raise_size = blinds[1]  # tamanho do ultimo aumento: o proximo tem de ser igual ou maior

        for player in self._from_button():
            player.cards = self._deck.draw(2)
            self._emit_cards(player, visible=False)
        self._pass_turn(after=big.seat)

    # ---------- O que da para perguntar ----------

    @property
    def pot(self) -> int:
        """Tudo o que foi apostado na mao, inclusive na rodada atual."""
        return sum(p.paid for p in self.players) + self._tax

    @property
    def acting_order(self) -> list[int]:
        """Quem continua na mao, na ordem em que joga depois do flop."""
        return [p.seat for p in self._from_button() if not p.folded]

    @property
    def stacks(self) -> list[int]:
        return [p.stack for p in self.players]

    def rivals_seen_by(self, seat: int) -> list[list[str | None]]:
        """Cartas de cada adversario que continua na mao. None = carta que ele nao pode ver."""
        return [
            p.cards.copy() if p.seat in self.open_seats else [None] * len(p.cards)
            for p in self._in_hand() if p.seat != seat
        ]

    def options(self) -> Options:
        """Jogadas permitidas para quem esta na vez."""
        if self.to_act is None:
            raise IllegalAction("nao e a vez de ninguem")
        player = self.players[self.to_act]
        missing = self._current_bet - player.bet

        # Um all-in menor que o aumento minimo nao deixa quem ja jogou aumentar de novo
        reopened = not player.acted or missing >= self._raise_size
        # Aumentar so faz sentido se alguem tem fichas para pagar mais que a aposta atual
        has_rival = any(
            p.bet + p.stack > self._current_bet for p in self._in_hand() if p is not player
        )
        can_raise = player.stack > missing and reopened and has_rival

        min_raise = min(missing + self._raise_size, player.stack)
        max_raise = player.stack
        limited = player.seat == self.limited_seat
        if limited:
            # O limite vale so para o que passa do call. Pagar um all-in continua podendo
            max_raise = min(max_raise, missing + self.pot // 2)
            can_raise = can_raise and min_raise <= max_raise
        return Options(
            seat=player.seat,
            to_call=min(missing, player.stack),
            min_raise=min_raise if can_raise else 0,
            max_raise=max_raise if can_raise else 0,
            limited=limited,
        )

    def pots(self) -> list[Pot]:
        """Pote principal primeiro, depois os paralelos.

        Cada jogador so disputa ate o valor que colocou. Com 100, 500 e 500:
        300 para os tres e 800 so para os dois que colocaram 500.
        """
        pots, floor, tax = [], 0, self._tax
        for level in sorted({p.paid for p in self._in_hand()}):
            # Quem desistiu nao disputa, mas o que ele apostou fica no pote
            amount = sum(min(p.paid, level) - min(p.paid, floor) for p in self.players) + tax
            tax = 0  # a TABLE_TAX entra inteira no primeiro pote, que todos disputam
            contenders = tuple(p.seat for p in self._in_hand() if p.paid >= level)
            if amount:
                pots.append(Pot(amount, contenders))
            floor = level
        return pots

    # ---------- O que faz a mao andar ----------

    def act(self, seat: int, kind: str, amount: int = 0) -> list[Event]:
        """Joga pelo lugar `seat`. `amount` so vale em raise: quantas fichas ele coloca agora."""
        if self.over or seat != self.to_act:
            raise IllegalAction(f"nao e a vez do lugar {seat}")
        options, player, start = self.options(), self.players[seat], len(self.events)

        if kind == "fold":
            player.folded = True
            paid = 0
        elif kind == "check":
            if options.to_call:
                raise IllegalAction(f"ha {options.to_call} a pagar: nao da para dar check")
            paid = 0
        elif kind == "call":
            if not options.to_call:
                raise IllegalAction("nao ha aposta a pagar: use check")
            paid = options.to_call
        elif kind == "raise":
            if not options.max_raise:
                raise IllegalAction("nao pode aumentar agora")
            if not options.min_raise <= amount <= options.max_raise:
                raise IllegalAction(
                    f"o aumento vai de {options.min_raise} a {options.max_raise}, veio {amount}"
                )
            paid = amount
            kind = "raise" if self._current_bet else "bet"
        else:
            raise IllegalAction(f"jogada desconhecida: {kind!r}")

        if paid and paid == player.stack:
            kind = "all_in"
        self._pay(player, paid)
        player.acted = self._betting = True
        if player.bet > self._current_bet:
            # So um aumento completo muda o tamanho minimo do proximo
            self._raise_size = max(self._raise_size, player.bet - self._current_bet)
            self._current_bet = player.bet
        self._emit(
            "action", seat=seat, kind=kind, amount=paid, stack=player.stack, pot=self.pot
        )
        self._pass_turn(after=seat)
        return self.events[start:]

    def advance(self) -> list[Event]:
        """Depois de uma rodada de apostas: abre as proximas cartas ou faz o showdown."""
        if self.over or self.to_act is not None:
            raise IllegalAction("a rodada de apostas ainda nao acabou")
        start = len(self.events)
        if self.street == "river":
            self._showdown()
            return self.events[start:]

        self.street, count = STREETS[self.street]
        self.board += self._deck.draw(count)
        for player in self.players:
            player.bet, player.acted = 0, False
        self._current_bet, self._raise_size = 0, self.blinds[1]
        self._emit("street", name=self.street, board=self.board.copy())
        self._pass_turn(after=self.button)
        return self.events[start:]

    # ---------- O que as regras do Dealer podem fazer ----------
    # So entre rodadas de apostas. Quem ja desistiu nao e atingido.

    def open_hand(self, seat: int) -> list[Event]:
        """OPEN_HAND: vira as cartas do jogador para todos, ate o fim da mao."""
        def apply(player):
            self.open_seats.add(seat)
            self._emit_cards(player, visible=True)
        return self._change(seat, apply)

    def deal_extra(self, seat: int) -> list[Event]:
        """THIRD_CARD: mais uma carta. A mensagem leva as 3, como a tela espera."""
        def apply(player):
            player.cards += self._deck.draw(1)
            self._emit_cards(player, visible=seat in self.open_seats)
        return self._change(seat, apply)

    def charge(self, seat: int, amount: int) -> list[Event]:
        """TABLE_TAX: tira fichas do jogador para o pote principal, ate onde ele tem."""
        def apply(player):
            paid = min(amount, player.stack)
            if not paid:
                return
            # Nao conta como aposta: ninguem precisa pagar, e nao muda os potes paralelos
            player.stack -= paid
            self._tax += paid
            self._emit("tax_paid", seat=seat, amount=paid, stack=player.stack, pot=self.pot)
            if self.to_act is not None:  # quem ficou sem fichas perde a vez
                self._pass_turn(after=self.to_act - 1)
        return self._change(seat, apply)

    def _change(self, seat: int, apply) -> list[Event]:
        if self.over or self._betting:
            raise IllegalAction("regra so entra entre rodadas de apostas")
        start = len(self.events)
        if not self.players[seat].folded:
            apply(self.players[seat])
        return self.events[start:]

    # ---------- Por dentro ----------

    def _emit(self, type_: str, **payload) -> None:
        self.events.append((type_, payload))

    def _emit_cards(self, player: Player, visible: bool) -> None:
        can_see = visible or player.seat == HUMAN
        cards = player.cards.copy() if can_see else [None] * len(player.cards)
        self._emit("cards_dealt", seat=player.seat, cards=cards, visible=visible)

    def _from_button(self) -> list[Player]:
        """Os 4 jogadores, comecando pelo da esquerda do botao."""
        return [self.players[(self.button + i) % SEATS] for i in range(1, SEATS + 1)]

    def _in_hand(self) -> list[Player]:
        return [p for p in self.players if not p.folded]

    def _pay(self, player: Player, amount: int) -> None:
        player.stack -= amount
        player.bet += amount
        player.paid += amount

    def _pass_turn(self, after: int) -> None:
        """Acha o proximo a jogar. Se nao ha, a rodada acabou."""
        self.to_act = None
        if len(self._in_hand()) > 1:
            for i in range(1, SEATS + 1):
                player = self.players[(after + i) % SEATS]
                if self._must_act(player):
                    self.to_act = player.seat
                    return
        self._betting = False
        self._return_uncalled()
        if len(self._in_hand()) == 1:
            self._award(show=False)

    def _must_act(self, player: Player) -> bool:
        if player.folded or not player.stack:
            return False
        rivals = [p for p in self._in_hand() if p is not player]
        if not any(p.stack for p in rivals):
            # Todos os outros estao all-in: so joga se ainda deve alguma coisa
            return player.bet < max(p.bet for p in rivals)
        return not player.acted or player.bet < self._current_bet

    def _return_uncalled(self) -> None:
        """Devolve a parte da maior aposta que ninguem pagou. Ela nunca esteve em disputa."""
        second, top = sorted(self.players, key=lambda p: p.bet)[-2:]
        extra = top.bet - second.bet
        if extra:
            self._pay(top, -extra)
            self._emit("bet_returned", seat=top.seat, amount=extra, stack=top.stack, pot=self.pot)

    def _showdown(self) -> None:
        for player in self._from_button():
            if not player.folded:
                self._emit_cards(player, visible=True)
        self._award(show=True)

    def _award(self, show: bool) -> None:
        won: dict[int, int] = {}  # o ganhador do pote principal entra primeiro
        hand_name = None
        hunters: list[int] = []  # quem ganhou o primeiro pote que o alvo da BOUNTY perdeu
        for pot in self.pots():
            best = list(pot.contenders)
            if show:
                hands = {s: self.players[s].cards + self.board for s in pot.contenders}
                best = winners(hands, self.rules)
                hand_name = hand_name or evaluate(hands[best[0]], self.rules).name
                if self.bounty and self.bounty[0] in pot.contenders and self.bounty[0] not in best:
                    hunters = hunters or best
            for seat, amount in self._split(pot.amount, best).items():
                won[seat] = won.get(seat, 0) + amount
        for seat, amount in won.items():
            self.players[seat].stack += amount
        self.over = True
        self._emit(
            "pot_awarded",
            winners=[{"seat": s, "amount": a} for s, a in won.items()],
            hand_name=hand_name,
        )
        if hunters:
            self._pay_bounty(hunters)

    def _pay_bounty(self, hunters: list[int]) -> None:
        seat, price = self.bounty
        target = self.players[seat]
        amount = min(price, target.stack)
        if amount:
            target.stack -= amount
            for hunter, part in self._split(amount, hunters).items():
                self.players[hunter].stack += part
            self._emit("bounty_paid", seat=seat, amount=amount, stacks=self.stacks)

    def _split(self, amount: int, seats: list[int]) -> dict[int, int]:
        """Divide em partes iguais. A ficha que sobra vai para quem esta a esquerda do botao."""
        share, left_over = divmod(amount, len(seats))
        order = [p.seat for p in self._from_button() if p.seat in seats]
        return {seat: share + (i < left_over) for i, seat in enumerate(order)}
