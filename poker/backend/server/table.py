"""A mesa ao vivo: faz as partidas andarem no tempo certo e avisa as telas.

Nao conhece WebSocket. Cada tela recebe uma fila de textos (`subscribe`), e as jogadas da
pessoa entram por `receive`. O jogo roda sozinho: se a pagina recarregar, a mao e o relogio
continuam, e a tela nova recebe tudo o que ja aconteceu na mao atual.
"""

import asyncio
import json
import logging
import random
import time
from datetime import datetime

from pydantic import ValidationError

from engine.evaluator import evaluate
from engine.hand import HUMAN, Event, Hand, IllegalAction, Options
from npc import simple
from npc.equity import equity
from server.config import Config
from server.contract import client_message, server_message

log = logging.getLogger("uvicorn.error")  # sai no terminal junto com o servidor


class Table:
    def __init__(self, config: Config, seed: int | None = None):
        self.config = config
        self.seed = random.randrange(2**31) if seed is None else seed
        self.stacks = [config.stack] * len(config.names)
        self.hand: Hand | None = None
        self.hand_number = 0  # nao zera entre partidas
        self.button = 0

        # Um sorteio para as cartas e outro para os NPCs: assim, a mesma semente da as
        # mesmas cartas mesmo que alguem jogue diferente
        self._deal_rng = random.Random(self.seed)
        self._npc_rng = random.Random(self.seed + 1)

        self._screens: set[asyncio.Queue[str]] = set()
        self._game: asyncio.Task | None = None
        self._start = time.monotonic()
        self._seq = 0
        self._hand_log: list[dict] = []  # mensagens da mao atual, para quem conectar no meio

        self._moves: asyncio.Queue[tuple[str, int]] = asyncio.Queue()
        self._turn: dict | None = None   # turn_started em aberto; None = nao e a vez da pessoa
        self._deadline = 0.0

        self._file = None
        if config.recordings:
            config.recordings.mkdir(parents=True, exist_ok=True)
            name = f"{datetime.now():%Y-%m-%d_%H%M%S}.jsonl"
            self._file = open(config.recordings / name, "a", encoding="utf-8")  # noqa: SIM115

    # ---------- Telas ----------

    def subscribe(self) -> asyncio.Queue[str]:
        """Liga uma tela. O jogo comeca, ou volta, quando ha alguem olhando."""
        screen: asyncio.Queue[str] = asyncio.Queue()
        for message in self._hand_log:
            if message["type"] != "turn_started":  # vezes antigas nao interessam
                screen.put_nowait(json.dumps(message))
        if self._turn:
            screen.put_nowait(json.dumps(self._message("turn_started", self._turn_now())))
        self._screens.add(screen)
        if self._game is None or self._game.done():
            self._game = asyncio.create_task(self._run())
            self._game.add_done_callback(self._report_crash)
        return screen

    def unsubscribe(self, screen: asyncio.Queue[str]) -> None:
        self._screens.discard(screen)

    def receive(self, text: str) -> None:
        """Mensagem que veio da tela. A invalida e ignorada: a tela nunca derruba o jogo."""
        try:
            message = client_message.validate_json(text)
        except ValidationError:
            log.warning("mensagem fora do contrato: %.200s", text)
            return
        if message.type != "player_action":
            log.info("%s ainda nao faz nada", message.type)
        elif message.payload.seat != HUMAN or self._turn is None:
            log.warning("jogada fora da vez: %.200s", text)
        else:
            self._moves.put_nowait((message.payload.kind, message.payload.amount))

    def close(self) -> None:
        if self._game:
            self._game.cancel()
        if self._file:
            self._file.close()

    @staticmethod
    def _report_crash(task: asyncio.Task) -> None:
        if not task.cancelled() and task.exception():
            log.error("o jogo parou", exc_info=task.exception())

    def _message(self, type_: str, payload: dict) -> dict:
        """Numera e confere com o contrato. Carta escondida de NPC para aqui com erro."""
        now = int((time.monotonic() - self._start) * 1000)
        message = server_message.validate_python(
            {"seq": self._seq, "t": now, "type": type_, "payload": payload}
        )
        self._seq += 1
        return message.model_dump(mode="json")

    def _send(self, type_: str, payload: dict) -> None:
        message = self._message(type_, payload)
        text = json.dumps(message)
        self._hand_log.append(message)
        for screen in self._screens:
            screen.put_nowait(text)
        if self._file:
            self._file.write(text + "\n")
            self._file.flush()

    def _send_snapshot(self) -> None:
        self._send("table_snapshot", {
            "seats": [
                {"seat": i, "name": name, "stack": self.stacks[i], "is_human": i == HUMAN}
                for i, name in enumerate(self.config.names)
            ],
            "button": self.button,
            "active_rules": [],
        })

    # ---------- Partida ----------

    async def _run(self) -> None:
        while self._screens:
            await self.play_match()
            await asyncio.sleep(self.config.after_match)

    async def play_match(self) -> None:
        size = self.config.hands_per_match
        # O front calcula HAND 7/10 pelo numero, entao toda partida comeca em 1, 11, 21...
        self.hand_number = -(-self.hand_number // size) * size
        self.stacks = [self.config.stack] * len(self.stacks)
        for _ in range(size):
            await self.play_hand()
            if not self.stacks[HUMAN]:
                break  # a pessoa quebrou: vira fita

    async def play_hand(self) -> None:
        # NPC que zerou volta. A pessoa nunca chega aqui zerada.
        self.stacks = [stack or self.config.stack for stack in self.stacks]
        self.button = (self.button + 1) % len(self.stacks)
        self.hand_number += 1

        self._hand_log.clear()
        self._send_snapshot()
        await asyncio.sleep(self.config.after_snapshot)

        self.hand = hand = Hand(
            self.stacks, self.button, self._deal_rng.randrange(2**31),
            self.hand_number, self.config.blinds,
        )
        self.stacks = hand.stacks  # ja sem os blinds, como a tela
        await self._show(hand.events)
        while not hand.over:
            if hand.to_act is None:
                await self._show(hand.advance())
            elif hand.to_act == HUMAN:
                await self._show(await self._human_turn(hand))
            else:
                await self._show(await self._npc_turn(hand))
        assert self.stacks == hand.stacks, "a tela e o motor discordam das fichas"

    async def _show(self, events: list[Event]) -> None:
        """Manda o que o motor devolveu, com uma pausa para cada animacao."""
        config = self.config
        dealt = 0
        for i, (type_, payload) in enumerate(events):
            if type_ == "bet_returned":
                self._returned = payload
                continue  # so aparece no fim da mao, em _show_award
            if type_ == "pot_awarded":
                if any(t == "cards_dealt" for t, _ in events[:i]):
                    await asyncio.sleep(config.before_award)
                self._show_award(payload)
                await asyncio.sleep(config.after_award)
                continue

            self._send(type_, payload)
            if type_ == "hand_started":
                self._returned = None
                await asyncio.sleep(config.after_hand_started)
            elif type_ == "street":
                await asyncio.sleep(config.after_street)
            elif type_ == "cards_dealt":
                dealt += 1
                await asyncio.sleep(config.after_reveal if payload["visible"] else config.after_card)
                if dealt == len(self.stacks) and not payload["visible"]:
                    await asyncio.sleep(config.after_deal)
            elif type_ == "action":
                self.stacks[payload["seat"]] = payload["stack"]
                folded = self.hand.players[HUMAN].folded
                await asyncio.sleep(config.after_human_fold if folded else config.after_action)

    def _show_award(self, payload: dict) -> None:
        """Entrega o pote, junto com a aposta que ninguem pagou.

        O contrato nao tem mensagem para essa devolucao. Se quem a recebe tambem ganhou, ela
        vai somada ao premio. Se perdeu, vai num table_snapshot colado, porque a tela le um
        stack que sai de zero como "IS BACK".
        """
        winners = [w.copy() for w in payload["winners"]]
        if back := self._returned:
            winner = next((w for w in winners if w["seat"] == back["seat"]), None)
            if winner:
                winner["amount"] += back["amount"]
            else:
                self.stacks[back["seat"]] += back["amount"]
                self._send_snapshot()
        for w in winners:
            self.stacks[w["seat"]] += w["amount"]
        self._send("pot_awarded", {**payload, "winners": winners})

    # ---------- Vez de cada um ----------

    def _choose(self, hand: Hand) -> tuple[str, int]:
        """Jogada do computador. Ele so recebe as proprias cartas."""
        player = hand.players[hand.to_act]
        return simple.choose(
            hand.options(), player.cards, hand.board, hand.pot,
            self._rivals(hand), self._npc_rng, hand.rules, self.config.samples,
        )

    async def _npc_turn(self, hand: Hand) -> list[Event]:
        events = hand.act(hand.to_act, *self._choose(hand))
        if not hand.players[HUMAN].folded:
            think = self.config.think[events[0][1]["kind"]]
            await asyncio.sleep(think + self._npc_rng.random() * self.config.think_extra)
        return events

    async def _human_turn(self, hand: Hand) -> list[Event]:
        """Espera a jogada da pessoa ate o tempo acabar."""
        config = self.config
        while not self._moves.empty():  # clique atrasado da vez anterior
            self._moves.get_nowait()
        self._deadline = time.monotonic() + config.turn_time
        self._turn = self._turn_info(hand)
        self._send("turn_started", self._turn_now())
        try:
            if config.autoplay:
                await asyncio.sleep(config.autoplay_think)
                return hand.act(HUMAN, *self._choose(hand))
            while True:
                left = max(0, self._deadline - time.monotonic())
                kind, amount = await asyncio.wait_for(self._moves.get(), left)
                try:
                    return hand.act(HUMAN, kind, amount)
                except IllegalAction as error:
                    log.warning("jogada recusada: %s", error)
                    self._send("turn_started", self._turn_now())  # a tela libera os botoes
        except TimeoutError:
            self._send("turn_timeout", {"seat": HUMAN})
            return hand.act(HUMAN, "fold" if hand.options().to_call else "check")
        finally:
            self._turn = None

    def _turn_now(self) -> dict:
        """turn_started com o tempo que ainda falta."""
        left = int((self._deadline - time.monotonic()) * 1000)
        return {**self._turn, "time_limit_ms": max(1, left)}

    def _turn_info(self, hand: Hand) -> dict:
        options, player = hand.options(), hand.players[HUMAN]
        raises = raise_options(options, hand.pot)
        rivals = self._rivals(hand)
        chance = equity(
            player.cards, hand.board, rivals, self._npc_rng, hand.rules, self.config.samples
        )
        relative = chance * (rivals + 1)  # 1 = uma mao comum
        config = self.config
        return {
            "seat": HUMAN,
            "actions": ["fold", "call" if options.to_call else "check", *["raise"][:len(raises)]],
            "to_call": options.to_call,
            "raise_options": raises,
            "hand_name": evaluate([*player.cards, *hand.board], hand.rules).name,
            "hand_strength": "WEAK" if relative < config.weak_below
            else "STRONG" if relative >= config.strong_from else "OK",
        }

    @staticmethod
    def _rivals(hand: Hand) -> int:
        return sum(not p.folded for p in hand.players) - 1


def raise_options(options: Options, pot: int) -> list[dict]:
    """HALF POT, POT e ALL IN, so os que a regra permite.

    O valor e tudo o que sai do stack: o que falta pagar mais o aumento.
    """
    if not options.max_raise:
        return []
    after_call = pot + options.to_call
    found = []
    for label, extra in (("HALF POT", after_call // 2), ("POT", after_call)):
        amount = options.to_call + extra
        if options.min_raise <= amount < options.max_raise:
            found.append({"label": label, "amount": amount})
    return [*found, {"label": "ALL IN", "amount": options.max_raise}]
