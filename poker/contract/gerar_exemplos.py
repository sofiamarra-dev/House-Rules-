"""Cria as gravacoes de exemplo (.jsonl) e confere cada linha.

Rode com: python gerar_exemplos.py
"""

from pathlib import Path

from mensagens import server_message

PASTA = Path(__file__).parent
NOMES = ["You", "Otto", "Nina", "Iris"]  # a ordem que o front desenha hoje


class Fita:
    def __init__(self, stacks):
        self.linhas, self.t = [], 0
        self.stacks, self.pot = list(stacks), 0

    def add(self, tipo, espera=1200, **payload):
        msg = {"v": 1, "seq": len(self.linhas), "t": self.t, "type": tipo, "payload": payload}
        self.linhas.append(server_message.validate_python(msg).model_dump_json())
        self.t += espera

    def mesa(self, button):
        seats = [
            {"seat": i, "name": n, "stack": self.stacks[i], "is_human": i == 0}
            for i, n in enumerate(NOMES)
        ]
        self.add("table_snapshot", seats=seats, button=button, active_rules=[])

    def cartas(self, seat, cards, visible):
        self.add("cards_dealt", 300, seat=seat, cards=cards, visible=visible)

    def acao(self, seat, kind, amount=0):
        self.stacks[seat] -= amount
        self.pot += amount
        self.add("action", seat=seat, kind=kind, amount=amount,
                 stack=self.stacks[seat], pot=self.pot)

    def vez(self, to_call, hand_name, strength):
        cheio = self.pot + to_call
        opcoes = [
            {"label": "HALF POT", "amount": to_call + cheio // 2},
            {"label": "POT", "amount": to_call + cheio},
            {"label": "ALL IN", "amount": self.stacks[0]},
        ]
        self.add("turn_started", 4000, seat=0,
                 actions=["fold", "call" if to_call else "check", "raise"],
                 to_call=to_call, raise_options=opcoes, time_limit_ms=20000,
                 hand_name=hand_name, hand_strength=strength)

    def premio(self, seat, hand_name):
        self.stacks[seat] += self.pot
        self.add("pot_awarded", 3000, winners=[{"seat": seat, "amount": self.pot}],
                 hand_name=hand_name)
        self.pot = 0
        assert sum(self.stacks) == 8000, "sumiram ou surgiram fichas"

    def salvar(self, nome):
        (PASTA / nome).write_text("\n".join(self.linhas) + "\n", encoding="utf-8")
        print(f"{nome}: {len(self.linhas)} mensagens")


ORIGINAIS = [
    {"name": "VERA", "style": "AGGRESSIVE"},
    {"name": "OTTO", "style": "CALLER"},
    {"name": "NINA", "style": "BLUFFER"},
    {"name": "BRUNO", "style": "ROCK"},
    {"name": "IRIS", "style": "ADAPTIVE"},
]


def mao_normal():
    """Mao 1: aquecimento, poker normal e sem regra."""
    f = Fita([2000] * 4)
    f.add("menu_state", 3000, tapes=ORIGINAIS, leaderboard=[])
    f.mesa(button=0)
    f.add("dealer_status", 300, status="watching")
    f.add("hand_started", hand=1, button=0, blinds=(10, 20), seed=101)
    f.acao(1, "post_blind", 10)
    f.acao(2, "post_blind", 20)
    f.cartas(0, ["Ks", "Qd"], False)
    for npc in (1, 2, 3):
        f.cartas(npc, [None, None], False)
    f.acao(3, "fold")
    f.vez(20, "HIGH CARD", "OK")
    f.acao(0, "raise", 70)
    f.acao(1, "call", 60)
    f.acao(2, "fold")
    f.add("street", name="flop", board=["Kh", "7d", "2c"])
    f.acao(1, "check")
    f.vez(0, "PAIR", "STRONG")
    f.acao(0, "bet", 80)
    f.acao(1, "call", 80)
    f.add("street", name="turn", board=["Kh", "7d", "2c", "3d"])
    f.acao(1, "check")
    f.vez(0, "PAIR", "STRONG")
    f.acao(0, "check")
    mesa = ["Kh", "7d", "2c", "3d", "5s"]
    f.add("street", name="river", board=mesa)
    f.acao(1, "check")
    f.vez(0, "PAIR", "STRONG")
    f.acao(0, "bet", 160)
    f.acao(1, "call", 160)
    f.cartas(0, ["Ks", "Qd"], True)  # showdown: quem ficou mostra
    f.cartas(1, ["8s", "7s"], True)
    f.premio(0, "PAIR")
    f.add("audience_changed", 3000, value=10, goal=100, change=10, reaction="LAUGH")
    f.salvar("exemplo_1_mao_normal.jsonl")


def mao_com_regra():
    """Mao 4: a regra muda no flop, e a pior mao vence. A plateia adora."""
    f = Fita([1940, 2100, 1980, 1980])
    f.mesa(button=3)
    f.add("dealer_status", 2000, status="thinking")
    f.add("dealer_status", 300, status="ok", intent="RAISE_STAKES", focus_seat=0)
    f.add("metrics", 300, model="gemma4:12b", calls=1, latency_ms=2300, cost=0)
    f.add("hand_started", hand=4, button=3, blinds=(10, 20), seed=104)
    f.acao(0, "post_blind", 10)
    f.acao(1, "post_blind", 20)
    f.cartas(0, ["4c", "2d"], False)
    for npc in (1, 2, 3):
        f.cartas(npc, [None, None], False)
    f.acao(2, "call", 20)
    f.acao(3, "fold")
    f.vez(10, "HIGH CARD", "WEAK")
    f.acao(0, "call", 10)
    f.acao(1, "check")
    # A regra cai na virada para o flop, nunca no meio das apostas
    f.add("rule_announced", 3500, rule_id="r1", effect="UPSIDE_DOWN", trigger="ON_FLOP",
          target_seat=None, duration=1, intent="RAISE_STAKES",
          evidence={"signal": "BLUFF_STREAK", "value": 2})
    f.add("rule_active", 300, rule_id="r1", hands_left=1)
    f.add("street", name="flop", board=["Kd", "9s", "6h"])
    f.vez(0, "HIGH CARD", "STRONG")
    f.acao(0, "bet", 30)
    f.acao(1, "fold")
    f.acao(2, "call", 30)
    f.add("street", name="turn", board=["Kd", "9s", "6h", "Qs"])
    f.vez(0, "HIGH CARD", "STRONG")
    f.acao(0, "bet", 60)
    f.acao(2, "call", 60)
    mesa = ["Kd", "9s", "6h", "Qs", "7c"]
    f.add("street", name="river", board=mesa)
    f.vez(0, "HIGH CARD", "STRONG")
    f.acao(0, "check")
    f.acao(2, "check")
    f.cartas(0, ["4c", "2d"], True)  # showdown: quem ficou mostra
    f.cartas(2, ["9c", "Jd"], True)
    f.premio(0, "HIGH CARD")
    f.add("rule_expired", rule_id="r1", hands_left=0)
    f.add("audience_changed", 3000, value=75, goal=100, change=30, reaction="OVATION")
    f.salvar("exemplo_2_regra_no_flop.jsonl")


def fim_de_partida():
    """A pessoa perde, vira fita e aparece na estante."""
    f = Fita([0, 3000, 2500, 2500])
    f.add("match_ended", 5000, result="TAPED", name="LEO", hands=12, style="BLUFFER")
    f.add("menu_state", tapes=ORIGINAIS + [{"name": "LEO", "style": "BLUFFER"}],
          leaderboard=[{"name": "ANA", "hands": 9}])
    f.salvar("exemplo_3_virou_fita.jsonl")


if __name__ == "__main__":
    mao_normal()
    mao_com_regra()
    fim_de_partida()
