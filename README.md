# House Rules

🃏 Uma pessoa joga poker contra três NPCs, enquanto uma IA local, o **Dealer**, lê a partida e muda as regras no meio do jogo. É uma demo para telão, com fichas fictícias.

O objetivo é dar audiência ao programa. Ela começa em 50: com 100, a pessoa escapa; com 0, sai do ar. A partida tem até 10 mãos.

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

Ainda não dá para jogar. O front toca uma partida gravada, montada por nós e sem IA. Na vez do jogador, sobe um videocassete com as jogadas e 15 s no visor, mas as teclas ainda não são clicáveis.

O servidor já joga partidas de verdade e as mostra na tela, com os três NPCs e as 8 regras. O modelo local reage como plateia e escolhe as regras.

Para ver ao vivo, com o front aberto, o Python 3.12 ou mais novo e o [Ollama](https://ollama.com) aberto (sem ele o jogo anda, mas sem regra nova):

```
ollama pull qwen3.5:4b
pip install fastapi "uvicorn[standard]" pydantic
cd poker/backend
python -m uvicorn server.app:app --port 8000
```

Abra o endereço do front com `?mode=live`.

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
- **Backend (em construção):** Python, FastAPI e Ollama

## Documentos

- [FRONT.md](FRONT.md): o que está pronto no front, o que falta e o que combinar com o backend
- [CLAUDE.md](CLAUDE.md): regras do projeto, de jogo e de visual
- [docs/SDD-v2.md](docs/SDD-v2.md): decisões atuais
- [poker/backend/CLAUDE.md](poker/backend/CLAUDE.md): decisões, plano e comandos do backend
