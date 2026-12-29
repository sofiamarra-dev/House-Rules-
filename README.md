# House Rules

🃏 Uma mesa de poker que joga sozinha, enquanto uma IA, o **Dealer**, lê a partida e muda as regras no meio do jogo. É uma demo para telão: três NPCs e um jogador simulado, o público assiste e as fichas são fictícias.

O visual é o de uma fita VHS de madrugada: mesa e personagens em 3D num cassino visto por uma TV de tubo, com falhas de imagem a cada regra nova. Atrás do Dealer há uma roleta com as 8 regras, mas ela não sorteia nada: gira enquanto a IA pensa, e é o Dealer quem a trava na regra escolhida.

## Rodar

Precisa do [Node](https://nodejs.org) (testado com o 26).

```
cd poker/web
npm install
npm run dev
```

Abra o endereço que aparecer no terminal. Depois do `npm install`, funciona sem internet.

| Tecla | O que faz |
|---|---|
| `R` | Alterna entre replay e ao vivo |
| `V` | Muda o nível do filtro VHS |
| `H` ou o botão `HOW TO PLAY` | Lista das mãos do poker, que muda com as regras |
| `F` | Tela cheia |
| `Space` | Pausa |
| Clique nas suas cartas | Mostra as cartas por 3 s |
| Mouse ou clique nas fichas | Elas ondulam ou saltam |

## Situação

O front já toca uma partida gravada, do começo ao fim e em ciclo. Essa partida é um exemplo montado por nós, sem IA jogando. Na vez do jogador, os botões acendem e uma barra de 15 s aparece, mas eles ainda não são clicáveis. O backend, com o motor do jogo e o Dealer rodando em um modelo local, ainda não existe.

## As 8 regras do Dealer

| Regra | O que muda |
|---|---|
| PLAYS OPEN | Um jogador joga com as cartas viradas para todos |
| EXTRA CARD | Um jogador recebe uma terceira carta |
| DEAD SUIT | Um naipe deixa de contar |
| LOWEST WINS | A pior mão leva o pote |
| PAIRS BEAT FLUSHES | Par e dois pares valem mais que flush |
| BET LIMIT | Um jogador só aposta até metade do pote |
| TAX | Um jogador paga 2 big blinds ao pote |
| WANTED | Quem vencer o alvo no showdown leva 3 big blinds dele |

## Tecnologias

- **Front:** TypeScript, Vite, Three.js, postprocessing e GSAP
- **Backend (planejado):** Python, FastAPI e Ollama

## Documentos

- [FRONT.md](FRONT.md): o que está pronto no front, o que falta e o que combinar com o backend
- [CLAUDE.md](CLAUDE.md): regras do projeto, de jogo e de visual
