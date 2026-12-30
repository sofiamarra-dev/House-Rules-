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
from typing import Protocol

from pydantic import ValidationError

from ai.ollama import NoAnswer, Ollama
from audience.crowd import Audience, Crowd
from audience.story import Story, tell
from dealer.situation import Situation
from engine.evaluator import evaluate
from engine.hand import HUMAN, Event, Hand, IllegalAction, Options
from npc.brain import choose, look
from npc.equity import equity
from npc.personality import PERSONALITIES
from npc.reads import Reads
from rules.book import MAX_RULES, InvalidRule, Proposal, RuleBook
from rules.history import History
from server.config import Config
from server.contract import client_message, server_message

log = logging.getLogger("uvicorn.error")  # sai no terminal junto com o servidor


class Dealer(Protocol):
    """Quem escolhe as regras."""

    model: Ollama | None

    async def choose(self, table: Situation) -> Proposal | None:
        """None = nenhuma regra nova (PASS). Levanta NoAnswer se nao conseguiu escolher."""


class Table:
    def __init__(self, config: Config, seed: int | None = None, dealer: Dealer | None = None,
                 crowd: Crowd | None = None):
        self.config = config
        self.seed = random.randrange(2**31) if seed is None else seed
        self.stacks = [config.stack] * len(config.names)
        self.hand: Hand | None = None
        self.hand_number = 0  # nao zera entre partidas
        self.button = 0
        self.dealer = dealer
        self.rules = RuleBook(self.seed + 2, config.blinds[1])
        self.history = History(config.blinds[1])
        self.crowd = crowd  # None = pontos por `if`
        self.audience = Audience(config.audience_start, config.audience_goal)
        self.name = "YOU"
        self._plays: list[str] = []  # lance principal da pessoa em cada mao da partida
        self.reads = Reads()  # o que os NPCs notaram de cada jogador nesta partida

        # Um sorteio para as cartas e outro para os NPCs: assim, a mesma semente da as
        # mesmas cartas mesmo que alguem jogue diferente
        self._deal_rng = random.Random(self.seed)
        self._npc_rng = random.Random(self.seed + 1)

        self._choice: asyncio.Task | None = None  # o Dealer escolhendo a proxima regra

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
        if message.type == "start_game":
            self.name = message.payload.name
        elif message.type != "player_action":
            log.info("%s ainda nao faz nada", message.type)
        elif message.payload.seat != HUMAN or self._turn is None:
            log.warning("jogada fora da vez: %.200s", text)
        else:
            self._moves.put_nowait((message.payload.kind, message.payload.amount))

    def close(self) -> None:
        if self._game:
            self._game.cancel()
        if self._choice:
            self._choice.cancel()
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
            "active_rules": self.rules.active(),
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
        self.rules = RuleBook(self._deal_rng.randrange(2**31), self.config.blinds[1])
        self.history = History(self.config.blinds[1])
        self.reads = Reads()
        self.audience = Audience(self.config.audience_start, self.config.audience_goal)
        self._plays = []
        for played in range(1, size + 1):
            await self.play_hand()
            if self._match_over(played):
                break
            await self._announce_choice()
        escaped = self.audience.value >= self.audience.goal
        for rule in self.rules.live:  # a tela nao pode levar regra para a proxima partida
            self._send("rule_expired", {**rule.status(), "hands_left": 0})
        self.rules.live.clear()
        self._send("match_ended", {
            "result": "ESCAPED" if escaped else "TAPED", "name": self.name, "hands": played,
            "style": self.reads.style(HUMAN),
        })

    def _match_over(self, played: int) -> bool:
        return (played == self.config.hands_per_match or not self.stacks[HUMAN]
                or self.audience.value in (0, self.audience.goal))

    async def play_hand(self) -> None:
        # NPC que zerou volta. A pessoa nunca chega aqui zerada.
        self.stacks = [stack or self.config.stack for stack in self.stacks]
        stack_before = self.stacks[HUMAN]
        self.button = (self.button + 1) % len(self.stacks)
        self.hand_number += 1

        self._hand_log.clear()
        self._send_snapshot()
        # Quem conectar no meio desta mao tambem precisa saber das regras que ainda esperam
        self._hand_log += [
            self._message("rule_announced", rule.announcement()) for rule in self.rules.waiting()
        ]
        await asyncio.sleep(self.config.after_snapshot)

        self.hand = hand = Hand(
            self.stacks, self.button, self._deal_rng.randrange(2**31),
            self.hand_number, self.config.blinds,
        )
        self.stacks = hand.stacks  # ja sem os blinds, como a tela
        await self._show(hand.events)
        await self._show(self.rules.fire("NEXT_HAND", hand))
        while not hand.over:
            if hand.to_act is None:
                if hand.street == "river":
                    await self._show(self.rules.fire("ON_SHOWDOWN", hand))
                events = hand.advance()
                reaction = self._start_reaction(hand, stack_before)
                await self._show(events)
                if not hand.over and hand.street in ("flop", "turn"):
                    await self._show(self.rules.fire(f"ON_{hand.street.upper()}", hand))
            else:
                human = hand.to_act == HUMAN
                events = await (self._human_turn(hand) if human else self._npc_turn(hand))
                reaction = self._start_reaction(hand, stack_before)
                await self._show(events)
        assert self.stacks == hand.stacks, "a tela e o motor discordam das fichas"
        self.history.record(hand)
        self.reads.record(hand)
        change = await self._finish_reaction(*reaction)
        expired = self.rules.end_hand()
        self._ask_dealer()  # ele ja pensa enquanto a tela mostra a audiencia
        self._send("audience_changed", change)
        if self.crowd:
            self._send_metrics(self.crowd.model)
        await asyncio.sleep(self.config.after_audience)
        await self._show(expired)

    def _start_reaction(self, hand: Hand, stack_before: int) -> tuple[Story, asyncio.Task] | None:
        """A mao acabou de se decidir: pergunta a plateia ja, enquanto a tela revela as cartas."""
        if not hand.over:
            return None
        rules = [(r.effect, r.seat) for r in self.rules.live if r.active]
        story = tell(hand, stack_before, rules, self._plays)
        return story, asyncio.create_task(self._react(story))

    async def _react(self, story: Story) -> str | None:
        return await self.crowd.react(story) if self.crowd else None

    async def _finish_reaction(self, story: Story, task: asyncio.Task) -> dict:
        """Espera a plateia e soma os pontos. Devolve o que a tela precisa saber."""
        reaction = await task
        change = self.audience.add(reaction, story, self._plays[-1] if self._plays else None)
        self._plays.append(story.play)
        log.info("plateia: %s %+d -> %d | %s", reaction or "por if", change["change"],
                 change["value"], story.text)
        return change

    def _send_metrics(self, model: Ollama) -> None:
        self._send("metrics", {
            "model": model.model, "calls": model.calls, "latency_ms": model.latency_ms, "cost": 0,
        })

    def _ask_dealer(self) -> None:
        """Pede a proxima regra, sem esperar a resposta."""
        played = (self.hand_number - 1) % self.config.hands_per_match + 1
        if (self.dealer is None or played < self.config.warmup_hands or self._match_over(played)
                or len(self.rules.live) >= MAX_RULES):
            return
        stacks = [stack or self.config.stack for stack in self.stacks]  # NPC zerado ja volta
        self._targets = self.history.targets(stacks)
        self._choice = asyncio.create_task(self.dealer.choose(Situation(
            catalog=self.rules.catalog(self._targets), signals=self.history.signals(stacks),
            stacks=stacks, targets=self._targets, past=tuple(self.rules.past),
            live=len(self.rules.live), person=self.reads.summary(HUMAN),
        )))

    async def _announce_choice(self) -> None:
        """Espera o Dealer e anuncia. Falha ou proposta recusada nao mudam nada na mesa."""
        if self._choice is None:
            return
        self._send("dealer_status", {"status": "thinking"})
        choice, self._choice = self._choice, None
        try:
            proposal = await choice
        except NoAnswer as error:
            log.warning("Dealer sem resposta: %s", error)
            self._send("dealer_status", {"status": error.status})
            await asyncio.sleep(self.config.after_pass)
            return
        finally:
            if self.dealer.model:
                self._send_metrics(self.dealer.model)
        log.info("Dealer: %s", proposal or "PASS")
        if proposal is None:
            self._send("dealer_status", {"status": "ok", "intent": "PASS"})
            await asyncio.sleep(self.config.after_pass)
            return
        try:
            rule = self.rules.propose(proposal, self._targets)
        except InvalidRule as error:
            log.warning("regra recusada: %s", error)
            self._send("dealer_status", {"status": "invalid"})
            await asyncio.sleep(self.config.after_pass)
            return
        self._send("dealer_status", {
            "status": "ok", "intent": proposal.intent, "focus_seat": rule.seat,
        })
        self._send("rule_announced", rule.announcement())
        await asyncio.sleep(self.config.after_rule_announced)

    async def _show(self, events: list[Event]) -> None:
        """Manda o que o motor devolveu, com uma pausa para cada animacao."""
        config = self.config
        pauses = {
            "hand_started": config.after_hand_started,
            "street": config.after_street,
            "rule_active": config.after_rule_active,
            "rule_expired": config.after_rule_expired,
        }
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
            if type_ == "tax_paid":  # sem mensagem propria: a tela ve o stack cair e mostra TAX 40
                self.stacks[payload["seat"]] = payload["stack"]
                self._send_snapshot()
                await asyncio.sleep(config.after_tax)
                continue
            if type_ == "bounty_paid":
                self.stacks = payload["stacks"]
                self._send_snapshot()
                await asyncio.sleep(config.after_bounty)
                continue

            self._send(type_, payload)
            if type_ == "hand_started":
                self._returned = None
            if type_ in pauses:
                await asyncio.sleep(pauses[type_])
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
        """Jogada do computador. Ele so recebe as cartas dele e as que uma regra abriu."""
        name = self.config.names[hand.to_act]
        if hand.to_act == HUMAN:
            name = self.config.autoplay_as
        return choose(
            look(hand, self.reads), PERSONALITIES[name], self._npc_rng, self.config.samples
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
        rivals = hand.rivals_seen_by(HUMAN)
        chance = equity(
            player.cards, hand.board, rivals, self._npc_rng, hand.rules, self.config.samples
        )
        relative = chance * (len(rivals) + 1)  # 1 = uma mao comum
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


def raise_options(options: Options, pot: int) -> list[dict]:
    """HALF POT, POT e ALL IN, so os que a regra permite.

    O valor e tudo o que sai do stack: o que falta pagar mais o aumento.
    """
    if not options.max_raise:
        return []
    if options.limited:  # BET LIMIT: um botao so, com o maximo que a regra deixa
        return [{"label": "HALF POT", "amount": options.max_raise}]
    after_call = pot + options.to_call
    found = []
    for label, extra in (("HALF POT", after_call // 2), ("POT", after_call)):
        amount = options.to_call + extra
        if options.min_raise <= amount < options.max_raise:
            found.append({"label": label, "amount": amount})
    return [*found, {"label": "ALL IN", "amount": options.max_raise}]
