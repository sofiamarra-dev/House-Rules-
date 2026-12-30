"""O Dealer: a IA que le a mesa e escolhe a proxima regra.

O codigo monta a lista do que e permitido agora e o modelo escolhe UMA linha dela:

    "FOLDS YOU RAISE TAX"
     sinal, alvo, intencao, efeito

As palavras sao curtas e poucas porque escrever e a parte lenta: um JSON com um campo para cada
coisa levou 12 s no PC do Yohas. Por isso o sinal so entra na linha quando ha mais de um, e o
codigo sorteia quando a regra comeca e quanto dura. Tirar a intencao tambem foi testado: ficou
rapido, mas as escolhas pioraram. A ordem importa: com a intencao antes do alvo, ele errava o
jogador. Nada do que o modelo escreve vai para a tela.
"""

import random
from collections.abc import Iterator

from ai.ollama import Ollama
from dealer.situation import Situation
from engine.hand import HUMAN
from rules.book import AGAINST_TARGET, DURATIONS, Evidence, Proposal

TEMPERATURE = 0.7
TIMEOUT = 7.5  # o 1,5 s inicial fica escondido pela audiencia: na tela, ele pensa ate 6 s
RECENT = 3     # um efeito so volta depois de outras 3 regras
PASS = "PASS"

NAMES = ("YOU", "OTTO", "NINA", "IRIS")
EFFECTS = {
    "OPEN_HAND": "OPEN", "THIRD_CARD": "EXTRA", "BET_LID": "LIMIT", "TABLE_TAX": "TAX",
    "BOUNTY": "WANTED", "DEAD_SUIT": "NOSUIT", "UPSIDE_DOWN": "LOWEST", "SMALL_IS_BIG": "PAIRS",
}
INTENTS = {
    "PUNISH_LEADER": "PUNISH", "RESCUE_SHORT": "RESCUE", "EXPOSE": "EXPOSE",
    "RAISE_STAKES": "RAISE", "COOL_DOWN": "COOL",
}
SIGNALS = {  # sinal -> (palavra, o que o modelo le)
    "LEADER_DOMINANCE": ("LEADER", "{who} tem {n}% de todas as fichas."),
    "BLUFF_STREAK": ("BLUFFS", "{who} foi pego blefando {n} vezes."),
    "FOLD_STREAK": ("FOLDS", "{who} desistiu de {n} mãos seguidas."),
    "BIG_POT": ("POT", "o último pote foi enorme, de {n} big blinds."),
    "SHORT_STACK": ("SHORT", "{who} está quase fora, só com {n} fichas."),
    "NO_SHOWDOWN": ("QUIET", "há {n} mãos ninguém mostra as cartas."),
}

# A pessoa (YOU) nao aparece nos exemplos: o modelo os imita, e ela era o alvo demais
PROMPT = """Você é o Dealer, anfitrião de um programa de poker caótico. Leia o que aconteceu e \
escolha a próxima regra da mesa.
A regra é uma piada com o que acabou de acontecer: acerte o jogador citado, com a regra que \
mais mexe com o jeito dele. O público precisa entender na hora.

Regras para um jogador:
- OPEN: ele joga com as cartas abertas, o pesadelo de quem blefa
- EXTRA: ele ganha uma carta a mais, a salvação de quem está quase fora
- LIMIT: ele só aposta até metade do pote, um freio em quem manda na mesa
- TAX: ele paga 40 fichas ao pote mesmo sem jogar, o que dói em quem só desiste ou está rico
- WANTED: há um prêmio para quem o vencer, e todos vão atrás dele
Regras para a mesa toda, com alvo ALL:
- NOSUIT: um naipe deixa de valer
- LOWEST: tudo ao contrário, a pior mão vence
- PAIRS: par ganha de flush

Intenções: PUNISH castiga o líder, RESCUE ajuda quem está mal, EXPOSE desmascara, RAISE põe \
fogo no jogo, COOL freia.

Responda uma linha só, nesta ordem: ALVO INTENÇÃO REGRA. Exemplos do formato:
"NINA COOL LIMIT"
"ALL RAISE LOWEST"
"OTTO EXPOSE OPEN"
Se houver mais de um acontecimento, comece pela palavra dele: "FOLDS IRIS RAISE TAX"."""


class AiDealer:
    def __init__(self, model: Ollama, seed: int | None = None):
        self.model = model
        self._rng = random.Random(seed)

    async def warm_up(self) -> None:
        await self.model.warm_up(PROMPT)

    async def choose(self, table: Situation) -> Proposal | None:
        """A regra escolhida, ou None para PASS. Levanta NoAnswer se o modelo falhar."""
        options = menu(table)
        if not options:
            return None
        line = await self.model.pick(
            PROMPT, describe(table), list(options), TEMPERATURE, TIMEOUT)
        return self._rng.choice(options[line]) if line != PASS else None


def menu(table: Situation) -> dict[str, list[Proposal]]:
    """Cada linha que o modelo pode escolher, com as regras que ela permite.

    As regras de uma linha so mudam em quando comecam e quanto duram.
    """
    signals = table.signals or [table.leader()]
    options: dict[str, list[Proposal]] = {}
    for effect, trigger, target in _interesting(table):
        seat = table.targets.get(target)
        who = "ALL" if seat is None else NAMES[seat]
        for signal in signals:
            for intent in _intents(effect, seat, table):
                line = f"{who} {INTENTS[intent]} {EFFECTS[effect]}"
                if len(signals) > 1:
                    line = f"{SIGNALS[signal.signal][0]} {line}"
                options.setdefault(line, []).extend(
                    Proposal(effect, trigger, target, hands, intent, signal)
                    for hands in DURATIONS)
    # So passa a vez se nada aconteceu e ja ha uma regra animando a mesa
    if options and table.live and not table.signals:
        options[PASS] = []
    return options


def _interesting(table: Situation) -> list[tuple[str, str, str]]:
    """Tira do catalogo o que e permitido, mas estraga o show."""
    leader = table.targets["CHIP_LEADER"]
    weak = {s.seat for s in table.signals if s.signal == "SHORT_STACK"}
    found = [
        (effect, trigger, target) for effect, trigger, target in table.catalog
        if not (effect in AGAINST_TARGET and table.targets.get(target) in weak)
        and not (effect == "THIRD_CARD" and table.targets[target] == leader)
    ]
    recent = {effect for effect, _ in table.past[-RECENT:]}
    found = [option for option in found if option[0] not in recent] or found
    last_two = [seat for _, seat in table.past[-2:]]
    if len(last_two) == 2 and None not in last_two:  # duas seguidas em um jogador so
        found = [option for option in found if option[2] == "ALL"] or found
    return found


def _intents(effect: str, seat: int | None, table: Situation) -> Iterator[str]:
    """So as intencoes que combinam com a regra: o carimbo da tela nao pode contradize-la."""
    if effect in AGAINST_TARGET and seat == table.targets["CHIP_LEADER"]:
        yield "PUNISH_LEADER"
    if effect == "OPEN_HAND":
        yield "EXPOSE"
    elif effect == "BET_LID":
        yield "COOL_DOWN"
    elif effect == "THIRD_CARD" and seat == table.targets["SHORT_STACK"]:
        yield "RESCUE_SHORT"
    else:
        yield "RAISE_STAKES"


def describe(table: Situation) -> str:
    """A mesa em poucas frases."""
    lines = ["Fichas: " + ", ".join(
        f"{name} {stack}" for name, stack in zip(NAMES, table.stacks, strict=True)) + "."]
    if table.past:
        lines.append("Últimas regras: " + ", ".join(
            f"{EFFECTS[effect]} {'ALL' if seat is None else NAMES[seat]}"
            for effect, seat in table.past[-6:]) + ".")
    if table.person:
        lines.append(f"{NAMES[HUMAN]} é a pessoa: {table.person}.")
    lines.append("O que acabou de acontecer:")  # por ultimo, porque e o que mais pesa
    if table.signals:
        lines += [_tell(signal) for signal in table.signals]
    else:
        lines += [_tell(table.leader()), "Nada de especial."]
    return "\n".join(lines)


def _tell(signal: Evidence) -> str:
    word, text = SIGNALS[signal.signal]
    who = "" if signal.seat is None else NAMES[signal.seat]
    return f"{word}: {text.format(who=who, n=signal.value)}"
