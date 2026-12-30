"""Formato das mensagens entre o backend (Yohas) e o front (Sofia).

Toda mensagem tem o mesmo envelope: v, seq, t, type e payload.
O `type` diz o que aconteceu, e o `payload` traz os dados.

Lugares: 0 e a pessoa. 1 a 3 sao NPCs, com os nomes no `table_snapshot`.
Cartas: valor e naipe, como "As", "Td", "7h", "2c".
"""

from typing import Annotated, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, model_validator

# ---------- Tipos usados em varias mensagens ----------

Seat = Annotated[int, Field(ge=0, le=3)]
Chips = Annotated[int, Field(ge=0)]
Card = Annotated[str, Field(pattern=r"^[2-9TJQKA][shdc]$")]
PlayerName = Annotated[str, Field(pattern=r"^[A-Z]{1,5}$")]

Effect = Literal[
    "OPEN_HAND", "THIRD_CARD", "DEAD_SUIT", "UPSIDE_DOWN",
    "SMALL_IS_BIG", "BET_LID", "TABLE_TAX", "BOUNTY",
]
Trigger = Literal["NEXT_HAND", "ON_FLOP", "ON_TURN", "ON_SHOWDOWN"]
Intent = Literal[
    "PUNISH_LEADER", "RESCUE_SHORT", "EXPOSE", "RAISE_STAKES", "COOL_DOWN", "PASS"
]
Signal = Literal[
    "LEADER_DOMINANCE", "BLUFF_STREAK", "FOLD_STREAK",
    "BIG_POT", "SHORT_STACK", "NO_SHOWDOWN",
]
Reaction = Literal["BORED", "MEH", "LAUGH", "GASP", "OVATION"]
Style = Literal["AGGRESSIVE", "CALLER", "BLUFFER", "ROCK", "ADAPTIVE"]


class Base(BaseModel):
    # Campo com nome errado vira erro, em vez de ser ignorado em silencio
    model_config = ConfigDict(extra="forbid")


# ---------- Conteudo (payload): backend -> front ----------

class SeatInfo(Base):
    seat: Seat
    name: str
    stack: Chips
    is_human: bool


class TableSnapshot(Base):
    seats: list[SeatInfo]
    button: Seat
    active_rules: list["ActiveRule"]


class HandStarted(Base):
    hand: int = Field(ge=1)
    button: Seat
    blinds: tuple[Chips, Chips]
    seed: int


class CardsDealt(Base):
    """Cartas de um jogador. As da mesa vem na mensagem `street`.

    Viradas para baixo (visible = false):
      - da pessoa (lugar 0): vao com valor, porque ela pode olhar
      - dos NPCs: vao como null, para ninguem espiar pelo navegador
    """

    seat: Seat
    cards: list[Card | None] = Field(min_length=2, max_length=3)
    visible: bool

    @model_validator(mode="after")
    def confere_cartas(self):
        pode_ver = self.visible or self.seat == 0
        if pode_ver and None in self.cards:
            raise ValueError("faltou o valor de uma carta que o front precisa mostrar")
        if not pode_ver and any(c is not None for c in self.cards):
            raise ValueError("carta escondida de NPC nao pode ir para o front")
        return self


class Action(Base):
    seat: Seat
    kind: Literal["post_blind", "fold", "check", "call", "bet", "raise", "all_in"]
    amount: Chips  # quanto esta acao colocou no pote
    stack: Chips   # fichas do jogador DEPOIS da acao
    pot: Chips     # pote DEPOIS da acao


class Street(Base):
    name: Literal["flop", "turn", "river"]
    board: list[Card] = Field(min_length=3, max_length=5)


class RaiseOption(Base):
    label: Literal["HALF POT", "POT", "ALL IN"]
    amount: Chips


class TurnStarted(Base):
    """Vez da pessoa: o front mostra os botoes."""

    seat: Seat
    actions: list[Literal["fold", "check", "call", "raise"]]
    to_call: Chips
    raise_options: list[RaiseOption]
    time_limit_ms: int = Field(gt=0)
    hand_name: str
    hand_strength: Literal["WEAK", "OK", "STRONG"]


class TurnTimeout(Base):
    seat: Seat


class Evidence(Base):
    signal: Signal
    value: int


class RuleAnnounced(Base):
    rule_id: str
    effect: Effect
    trigger: Trigger
    target_seat: Seat | None  # null = vale para todos
    duration: int = Field(ge=1, le=3)
    intent: Intent
    evidence: Evidence
    suit: Literal["s", "h", "d", "c"] | None = None  # so em DEAD_SUIT


class ActiveRule(RuleAnnounced):
    """Regra que ja estava valendo quando a tela conectou."""

    hands_left: int = Field(ge=0, le=3)


class RuleStatus(Base):
    rule_id: str
    hands_left: int = Field(ge=0, le=3)


class AudienceChanged(Base):
    """A plateia reagiu a mao. Quando `value` chega em `goal`, a pessoa escapa."""

    value: int = Field(ge=0)     # audiencia agora, nunca negativa
    goal: int = Field(ge=1)
    change: int                  # quanto mudou nesta mao, ja com o limite de zero
    reaction: Reaction | None    # null se a IA nao respondeu a tempo

    @model_validator(mode="after")
    def confere_audiencia(self):
        if self.value > self.goal:
            raise ValueError("a audiencia para na meta")
        if self.value - self.change < 0:
            raise ValueError("a mudanca nao bate com a audiencia atual")
        return self


class Winner(Base):
    seat: Seat
    amount: Chips


class PotAwarded(Base):
    winners: list[Winner] = Field(min_length=1)
    hand_name: str | None  # null quando todos os outros desistiram


class MatchEnded(Base):
    result: Literal["ESCAPED", "TAPED"]
    name: PlayerName
    hands: int = Field(ge=1)
    style: Style


class Tape(Base):
    name: str
    style: Style


class Escape(Base):
    name: PlayerName
    hands: int = Field(ge=1)


class MenuState(Base):
    tapes: list[Tape]          # estante: quem perdeu
    leaderboard: list[Escape]  # quem escapou, do menor numero de maos ao maior


class DealerStatus(Base):
    status: Literal["watching", "thinking", "ok", "timeout", "invalid"]
    intent: Intent | None = None
    focus_seat: Seat | None = None


class Metrics(Base):
    model: str
    calls: int = Field(ge=0)
    latency_ms: int = Field(ge=0)
    cost: float = Field(ge=0)


TableSnapshot.model_rebuild()  # ActiveRule foi definida depois


# ---------- Conteudo (payload): front -> backend ----------

class StartGame(Base):
    name: PlayerName


class ShowCards(Base):
    """A pessoa escolheu mostrar as cartas depois que a mao acabou."""

    seat: Seat


class PlayerAction(Base):
    seat: Seat
    kind: Literal["fold", "check", "call", "raise"]
    amount: Chips = 0  # so em raise: um dos valores de raise_options


# ---------- Envelopes ----------

class Envelope(Base):
    v: Literal[1] = 1
    seq: int = Field(ge=0)  # ordem da mensagem
    t: int = Field(ge=0)    # milissegundos desde o inicio


class MenuStateMsg(Envelope):
    type: Literal["menu_state"] = "menu_state"
    payload: MenuState


class TableSnapshotMsg(Envelope):
    type: Literal["table_snapshot"] = "table_snapshot"
    payload: TableSnapshot


class HandStartedMsg(Envelope):
    type: Literal["hand_started"] = "hand_started"
    payload: HandStarted


class CardsDealtMsg(Envelope):
    type: Literal["cards_dealt"] = "cards_dealt"
    payload: CardsDealt


class ActionMsg(Envelope):
    type: Literal["action"] = "action"
    payload: Action


class StreetMsg(Envelope):
    type: Literal["street"] = "street"
    payload: Street


class TurnStartedMsg(Envelope):
    type: Literal["turn_started"] = "turn_started"
    payload: TurnStarted


class TurnTimeoutMsg(Envelope):
    type: Literal["turn_timeout"] = "turn_timeout"
    payload: TurnTimeout


class RuleAnnouncedMsg(Envelope):
    type: Literal["rule_announced"] = "rule_announced"
    payload: RuleAnnounced


class RuleActiveMsg(Envelope):
    type: Literal["rule_active"] = "rule_active"
    payload: RuleStatus


class RuleExpiredMsg(Envelope):
    type: Literal["rule_expired"] = "rule_expired"
    payload: RuleStatus


class AudienceChangedMsg(Envelope):
    type: Literal["audience_changed"] = "audience_changed"
    payload: AudienceChanged


class PotAwardedMsg(Envelope):
    type: Literal["pot_awarded"] = "pot_awarded"
    payload: PotAwarded


class MatchEndedMsg(Envelope):
    type: Literal["match_ended"] = "match_ended"
    payload: MatchEnded


class DealerStatusMsg(Envelope):
    type: Literal["dealer_status"] = "dealer_status"
    payload: DealerStatus


class MetricsMsg(Envelope):
    type: Literal["metrics"] = "metrics"
    payload: Metrics


# Do front para o backend nao tem seq nem t: quem numera e o backend
class StartGameMsg(Base):
    v: Literal[1] = 1
    type: Literal["start_game"] = "start_game"
    payload: StartGame


class PlayerActionMsg(Base):
    v: Literal[1] = 1
    type: Literal["player_action"] = "player_action"
    payload: PlayerAction


class ShowCardsMsg(Base):
    v: Literal[1] = 1
    type: Literal["show_cards"] = "show_cards"
    payload: ShowCards


# O pydantic olha o `type` e escolhe sozinho a classe certa
ServerMessage = Annotated[
    Union[
        MenuStateMsg, TableSnapshotMsg, HandStartedMsg, CardsDealtMsg, ActionMsg,
        StreetMsg, TurnStartedMsg, TurnTimeoutMsg, RuleAnnouncedMsg, RuleActiveMsg,
        RuleExpiredMsg, AudienceChangedMsg, PotAwardedMsg,
        MatchEndedMsg, DealerStatusMsg, MetricsMsg,
    ],
    Field(discriminator="type"),
]
ClientMessage = Annotated[Union[StartGameMsg, PlayerActionMsg, ShowCardsMsg], Field(discriminator="type")]

server_message = TypeAdapter(ServerMessage)
client_message = TypeAdapter(ClientMessage)
