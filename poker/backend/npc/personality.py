"""Os numeros de cada NPC. O codigo que decide e um so, em `brain.py`.

Nenhum erra de proposito: cada um tem um exagero, e e ele que da para explorar.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Personality:
    enter: float       # nota de Chen minima para entrar na mao (menor = entra mais)
    raise_from: float  # nota de Chen minima para aumentar antes do flop
    aggression: float  # com mao boa, quantas vezes aposta em vez de so pagar
    bluff: float       # vontade de apostar sem ter nada
    curiosity: float   # paga mesmo com a chance este tanto abaixo do preco justo
    size: tuple[float, float]  # aposta, em fracoes do pote
    adapt: float       # quanto muda o jogo pelo que viu dos outros, de 0 a 1


PERSONALITIES = {
    # Paga para ver. Explora-se apostando alto com mao boa; blefar contra ele nao adianta
    "Otto": Personality(enter=2.5, raise_from=11, aggression=0.35, bluff=0.03,
                        curiosity=0.10, size=(0.35, 0.6), adapt=0.1),
    # Pressiona sem ter nada. Explora-se pagando as apostas dela
    "Nina": Personality(enter=4, raise_from=6.5, aggression=0.8, bluff=0.35,
                        curiosity=0.0, size=(0.6, 1.0), adapt=0.2),
    # Le a mesa. Explora-se criando uma fama e jogando ao contrario
    "Iris": Personality(enter=6, raise_from=8.5, aggression=0.65, bluff=0.12,
                        curiosity=0.0, size=(0.5, 0.8), adapt=1.0),
}
