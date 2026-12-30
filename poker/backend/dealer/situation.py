"""O que o Dealer sabe quando escolhe uma regra. Nenhuma carta entra aqui."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from rules.book import Evidence


@dataclass(frozen=True)
class Situation:
    catalog: Sequence[tuple[str, str, str]]  # (efeito, gatilho, papel do alvo) permitidos agora
    signals: Sequence[Evidence]
    stacks: Sequence[int]
    targets: Mapping[str, int]               # papel -> lugar, como {"CHIP_LEADER": 2}
    past: Sequence[tuple[str, int | None]] = ()  # regras anteriores: (efeito, lugar ou None)
    live: int = 0                            # regras ja na mesa
    person: str = ""                         # resumo de como a pessoa joga

    def leader(self) -> Evidence:
        """A fatia de quem tem mais fichas. Serve de motivo quando nenhum sinal disparou."""
        most = max(self.stacks)
        return Evidence("LEADER_DOMINANCE", 100 * most // sum(self.stacks),
                        self.stacks.index(most))
