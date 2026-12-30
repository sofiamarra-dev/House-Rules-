"""Valores que mudam sem mexer no jogo. Tempos em segundos."""

from dataclasses import dataclass, field
from pathlib import Path


@dataclass(frozen=True)
class Config:
    # Partida
    names: tuple[str, ...] = ("You", "Otto", "Nina", "Iris")  # nomes que o front espera
    stack: int = 2000
    blinds: tuple[int, int] = (10, 20)
    hands_per_match: int = 10
    warmup_hands: int = 1       # maos sem regra no comeco

    # Vez da pessoa
    turn_time: float = 15
    autoplay: bool = False      # o computador joga pela pessoa, enquanto a tela nao tem botoes
    autoplay_think: float = 4
    autoplay_as: str = "Iris"

    # Ritmo pedido pela Sofia: o NPC pensa, joga, e a mesa respira
    think: dict[str, float] = field(default_factory=lambda: {
        "fold": 1.8, "check": 2.2, "call": 2.8, "bet": 3.6, "raise": 3.8, "all_in": 4.6,
    })
    think_extra: float = 0.9    # variacao maxima
    after_action: float = 1.2
    after_human_fold: float = 0.6  # os NPCs param de pensar e jogam em seguida

    # Pausas para a animacao de cada mensagem, iguais as da gravacao do front
    after_snapshot: float = 0.8
    after_hand_started: float = 0.6
    after_card: float = 0.25
    after_deal: float = 0.4
    after_street: float = 1.3
    after_reveal: float = 0.5
    before_award: float = 0.9
    after_award: float = 2.6
    after_match: float = 4
    after_tax: float = 2        # as fichas saem da pilha para o pote
    after_bounty: float = 0.9
    after_rule_active: float = 0.5
    after_rule_expired: float = 0.3
    after_rule_announced: float = 5.3  # a roleta para, a carta cai e vai para o canto
    after_pass: float = 1.2
    after_audience: float = 1.5

    samples: int = 500  # finais sorteados para estimar a chance de ganhar

    # Fraca, media ou forte: a chance de ganhar comparada a de uma mao comum
    weak_below: float = 0.8
    strong_from: float = 1.3

    # Plateia
    audience_start: int = 50    # com 0 a pessoa sai do ar
    audience_goal: int = 100    # com 100 ela escapa

    recordings: Path | None = None  # pasta das gravacoes; None nao grava
