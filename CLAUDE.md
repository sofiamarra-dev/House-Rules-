# House Rules: regras do projeto

Texas Hold'em com 3 NPCs e 1 pessoa. Uma IA local, o **Dealer**, observa a mesa e muda as regras.
Quem perde vira fita na estante do Dealer. Entrega em **03/01/2027**, sem adiamento.

**O que vale quando houver conflito:**

1. Jogo, backend e Dealer: `docs/SDD-v2.md` e as decisões de 28/12, em `poker/backend/CLAUDE.md`.
2. Visual da tela: as mudanças da Sofia de 26 a 29/12, descritas neste arquivo.
3. O resto: `docs/DOSSIE-original.md` (22/12).

Os pontos da seção "Propostas do backend para o front" ainda dependem da Sofia: o backend segue a proposta, mas não altere o front sem o aceite dela. Não invente efeito, cor, texto de tela ou recurso fora destas listas.

## Equipe e contexto

Yohas faz o backend, Sofia faz o front, Richard decide e revisa. Responda em português do Brasil. A interface do jogo é em inglês.

**Vai mexer no backend, no motor, nos NPCs ou no Dealer? Leia antes `poker/backend/CLAUDE.md`.**

## Onde está cada coisa

| Caminho | O que é |
|---|---|
| `poker/backend/CLAUDE.md` | Contexto só do backend: decisões, Dealer, plano e próximo passo |
| `docs/SDD-v2.md` | Decisões atuais. **Vale sobre o dossiê** |
| `docs/DOSSIE-original.md` | Spec original de 22/12: regras, sinais, NPCs, visual |
| `poker/contract/mensagens.py` | Formato oficial das mensagens (Pydantic) |
| `poker/contract/*.schema.json` | O mesmo formato em JSON Schema, para o front gerar os tipos. Gerado por `gerar_schema.py`; não edite à mão |
| `poker/contract/exemplo_*.jsonl` | Gravações de exemplo para a Sofia |
| `poker/backend/playground/` | Testa as escolhas do modelo sem precisar do jogo |
| `poker/backend/server/tocador.py` | Toca as gravações para o front pelo WebSocket, sem usar o motor |
| `poker/backend/server/app.py` | O jogo ao vivo, com o motor |

No repositório:

```
poker/contract/   schemas e gravações de exemplo
poker/backend/    ai/ audience/ engine/ npc/ rules/ dealer/ server/ playground/ tests/
poker/web/        scene/ ui/ fx/ replay/ assets/
poker/replays/    gravações: live/ recebe as do servidor e fica fora do git
```

O SDD também existe como documento online, e `docs/SDD-v2.md` é uma cópia de 28/12, com as decisões de 30/12 já somadas.
Se uma decisão mudar aqui, atualize a cópia e lembre o Yohas de atualizar o online.

## O que é

Uma pessoa joga no navegador contra 3 NPCs, com fichas fictícias, num telão. O Dealer não ocupa lugar nem joga cartas. Hoje o front ainda simula o jogador: as jogadas vêm da gravação e os únicos cliques são olhar as próprias cartas, brincar com as fichas e abrir a ajuda.

**Mudanças visuais pedidas pela Sofia de 26 a 29/12, que o dossiê não traz:** mesa na largura toda, sem painéis laterais: fichas dos NPCs escritas junto da pilha, as do jogador numa barra no topo e as regras ativas em cartões no canto direito; Dealer em 3D, da cintura para cima, na cabeceira; NPCs em 3D; frase fixa `“My house. My rules.”`, nunca gerada pelo modelo; carta `CHAOS` na mão do Dealer, que é o verso da carta da regra nova e não tem efeito no jogo; cenário atrás da mesa (`scene/backdrop.ts`), que some na regra nova: um cassino visto numa TV de tubo, com luzes que piscam (28/12); cena de borda a borda, com uma barra só no topo e o rodapé por cima dela (29/12); quadro com altura fixa de 1080 e largura que acompanha a janela, de 16:9 até 2,4:1 (pedido de 28/12): a mesa se alarga junto e o telão 16:9 continua sendo a referência; e, também de 28/12, vez do jogador com 15 s, lista das mãos, roleta das regras e pote na cor de quem apostou, descritos abaixo. Nestes pontos vale este arquivo.

**Fora do escopo:** multiplayer, dinheiro real, chat, voz, mobile.

## Estado em 30/12

- **Front:** em `poker/web/`, toca a gravação provisória `poker/contract/example-front.jsonl`. O que está pronto, o que falta e as dúvidas do formato estão em `FRONT.md`; atualize-o quando o front mudar.
- **Pronto no backend:** motor da mão, os 8 efeitos com o conferidor, servidor ao vivo, os 3 NPCs com personalidade, a IA como plateia, o Dealer com IA (aguarda a revisão do Yohas), baralho e avaliador, contrato de mensagens, gravações de exemplo, playground do Dealer e tocador de gravação. O front tocou as gravações 1 e 2 ao vivo pelo tocador, em navegador de teste.
- **Ao vivo:** com o servidor, o front (`?mode=live`) e o Ollama ligados, a partida anda sozinha na tela, com `HOUSE_AUTOPLAY=1` no lugar da pessoa.
- **Falta entre front e backend:** o front enviar as jogadas (`player_action`) e mostrar a audiência que vem em `audience_changed`; hoje ele calcula a dele.
- **Falta no backend:** teste "tire a IA", 1 hora sem cair, teste no Mac e gravação oficial. A lista está em `poker/backend/CLAUDE.md`, "Andamento".
- **Para debater com o grupo:** a regra pode cair num jogador e citar o motivo de outro (mesma seção).
- O protótipo 2D antigo (HAND SWAP e afins) saiu do repositório: não o recrie nem use como referência.

## Propostas do backend para o front (28/12)

Definidas pelo Yohas. **Aguardam a Sofia**, que pode aceitar ou não. Ao decidir, tire a linha daqui e corrija o resto do arquivo.

| Tema | Proposta do backend | O que muda no front |
|---|---|---|
| Cartas dos NPCs | `cards_dealt` com `[null, null]` (3 `null` com EXTRA CARD) e `visible: false`. Os valores só vêm quando a carta é revelada: no showdown, por OPEN HAND ou se o NPC escolher mostrar | Nada: já desenha cartas viradas |
| Cartas da pessoa | Assento 0 com os valores e `visible: false`, ou seja, viradas na mesa | Nada: já mostra no clique |
| Mostrar as cartas | No fim da mão, quem desistiu ou ganhou sem showdown pode escolher mostrar. A pessoa envia `show_cards`; o backend revela com `visible: true` | Um botão para a pessoa escolher, com texto a definir |
| Falas do Dealer | Pode falar em primeira pessoa, com frases fixas escritas pela equipe, em inglês. Nunca texto do modelo | Decidir onde a frase aparece |
| Mensagens novas | `turn_started`, `player_action`, `audience_changed` e outras do SDD | Tratar as que chegam e enviar as jogadas |

O formato oficial é `poker/contract/mensagens.py`; `poker/web/replay/events.ts` é um rascunho e deve seguir o oficial.

## Inegociáveis

1. Sem chat, balões ou campo de resposta. O Dealer pode falar em primeira pessoa, só com frases fixas escritas pela equipe. Nenhum texto do LLM vai para a tela: ele devolve JSON com opções de um catálogo fechado.
2. Teste "tire a IA": se regra fixa ou sorteio der o mesmo efeito, o desenho está errado.
3. 100% local (Ollama), sem internet, em MacBook M4/M5 de 24 GB. Fontes e assets no repositório, nada de CDN.
4. Modo ao vivo e replay, trocados por atalho e identificados na tela.
5. Modelo lento ou inválido não trava a mão: ela segue sem regra nova.
6. Telão 16:9, tela cheia, rodapé com modelo, chamadas, latência e custo.
7. Arte original. Nada copiado do Balatro nem baixado de jogo, marca ou série. O logo da Eldorado é o oficial, sem alteração; nunca redesenhar.
8. Projeto independente do `core/`, com o mesmo formato de replay e rodapé.
9. Nunca cortar: os 8 efeitos, os 3 NPCs da mesa e o replay.
10. O valor de carta escondida de NPC nunca vai para o front.

## Arquitetura

O motor decide tudo, o Dealer só propõe, o front só desenha eventos e envia jogadas, que o motor confere. Desenvolvimento em Windows; a demo roda em Mac.

- **Backend:** Python 3.12, FastAPI, Uvicorn, Pydantic v2. Ferramentas: uv, Ruff, pytest, Hypothesis.
- **Motor e avaliador próprios.** PokerKit só como gabarito nos testes sem regras.
- **LLM:** Ollama. Começar por um modelo de até 3B e comparar com os maiores no Mac (o dossiê indicava `gemma4:12b` e `qwen3.5:9b`; o playground usou `qwen3.5:4b`). `think: false`, `format` com o JSON Schema do Pydantic, temperatura perto de 0,7, timeout de 6 s (7,5 s para o Dealer, que começa a pensar enquanto a tela mostra a audiência).
- **Front:** TypeScript, Vite, Three.js, postprocessing, GSAP, Fontsource. Textos em HTML por cima da cena 3D.
- **Servidor:** `ws://localhost:8000/ws`.

Sofia: design, mesa, animação e replay (`poker/web/`). Yohas: motor, regras, NPCs, Dealer e servidor, além da base 3D inicial (Y10) e das mensagens em código (Y1). O formato das mensagens é dos dois: não mude sem avisar.

## Sistema de regras

`regra = gatilho + alvo + efeito + duração`

- **Gatilho:** `NEXT_HAND`, `ON_FLOP`, `ON_TURN`, `ON_SHOWDOWN`
- **Alvo:** `CHIP_LEADER`, `SHORT_STACK`, `LAST_AGGRESSOR`, `TOP_BLUFFER`, `TOP_FOLDER`, `ALL`. Bluffer e folder contam as últimas 10 mãos. Empate: menor assento.
- **Duração:** 1, 2 ou 3 mãos

| Efeito | Na tela | O que faz | Alvo | Gatilhos |
|---|---|---|---|---|
| `OPEN_HAND` | PLAYS OPEN | Cartas do alvo viradas para todos; NPCs usam a informação | um jogador | todos menos showdown |
| `THIRD_CARD` | EXTRA CARD | 3ª carta; melhores 5 de 8 | um jogador | `NEXT_HAND`, `ON_FLOP` |
| `DEAD_SUIT` | DEAD SUIT | Um naipe é ignorado por inteiro; com menos de 5 cartas vivas, avalia o que sobrar | `ALL` | `NEXT_HAND`, `ON_FLOP` (SDD) |
| `UPSIDE_DOWN` | LOWEST WINS | Cada um monta a melhor mão normal; a menor vence, em cada pote | `ALL` | `NEXT_HAND`, `ON_FLOP` |
| `SMALL_IS_BIG` | PAIRS BEAT FLUSHES | Par e dois pares acima de flush | `ALL` | `NEXT_HAND`, `ON_FLOP` |
| `BET_LID` | BET LIMIT | Bet, ou valor acima do call no raise, até metade do pote; se o aumento mínimo passar disso, não aumenta | um jogador | todos menos showdown |
| `TABLE_TAX` | TAX | Paga 2 big blinds ao pote principal quando o gatilho dispara, só se estiver na mão | um jogador | `NEXT_HAND`, `ON_FLOP` |
| `BOUNTY` | WANTED | Se o alvo perde no showdown um pote que disputou, paga 3 big blinds, divididos entre os vencedores; fold não paga | um jogador | todos |

- Ordem em `SMALL_IS_BIG`: straight flush, quadra, full house, dois pares, par, flush, sequência, trinca, carta alta.
- Naipe do `DEAD_SUIT`: o motor sorteia com a semente da sessão e grava na fita.

### Invariantes (o validador rejeita a regra que quebrar)

1. A soma de fichas nunca muda **durante** uma mão e nenhum stack fica negativo. Entre mãos, a volta de um NPC quebrado soma 2.000.
2. Todo jogador ativo tem ao menos uma ação legal.
3. Regra só entra entre streets, nunca no meio de uma rodada de apostas.
4. No máximo 2 regras ativas. `UPSIDE_DOWN` e `SMALL_IS_BIG` não coexistem.
5. TAX e WANTED são limitados ao stack do alvo.
6. O mesmo efeito não se repete em mãos seguidas.

## Objetivo e valores em teste

- O **objetivo** é um só: atingir a meta de audiência, somada pelo motor a cada mão. Quem atinge sai na hora (Yohas, 29/12; ver `docs/SDD-v2.md`).
- As **regras caóticas** mudam durante a mão, só na virada entre rodadas de apostas. A roleta mostra só essas regras.
- Valores ainda em teste (tempo por jogada, hoje 15 s, e mãos de aquecimento) ficam em configuração.

## Dealer (a IA)

- Chamado ao fim de cada mão, em segundo plano (detalhes em `poker/backend/CLAUDE.md`). A regra entra no gatilho seguinte. Com 2 regras ativas, não é chamado.
- Recebe os sinais medidos pelo motor, o resumo da pessoa, as 6 últimas regras e o catálogo legal do momento. Nunca as cartas de ninguém.
- `intent`: `PUNISH_LEADER`, `RESCUE_SHORT`, `EXPOSE`, `RAISE_STAKES`, `COOL_DOWN` ou `PASS` (com `rule` nulo).

```json
{"signals": ["LEADER_DOMINANCE", "BLUFF_STREAK"], "intent": "EXPOSE",
 "rule": {"trigger": "ON_FLOP", "target": "TOP_BLUFFER", "effect": "OPEN_HAND", "duration": 2}}
```

| Sinal | Dispara com | Frase na tela |
|---|---|---|
| `LEADER_DOMINANCE` | 40% das fichas ou mais | 46% OF ALL CHIPS |
| `BLUFF_STREAK` | 2+ blefes revelados do mesmo jogador em 10 mãos | 3 BLUFFS CAUGHT |
| `FOLD_STREAK` | 3 folds seguidos de um jogador | 3 FOLDS IN A ROW |
| `BIG_POT` | pote de 40 big blinds ou mais | POT IS 62 BIG BLINDS |
| `SHORT_STACK` | 20 big blinds ou menos | ONLY 180 CHIPS LEFT |
| `NO_SHOWDOWN` | 3 mãos seguidas sem showdown | 3 HANDS, NO SHOWDOWN |

**Critério "tire a IA"**, em 30 decisões gravadas, comparadas com um Dealer aleatório e um de regras fixas: nenhum efeito passa de 35%; todo sinal citado existe no estado enviado; há decisões entre 2 ou mais sinais concorrentes; o mesmo estado com históricos diferentes gera regras diferentes em parte dos casos; Richard aponta a fita do LLM sem rótulo.

**Personagem:** boneco 3D (`scene/dealer.ts`, pedido de 28/12), com rosto e colete em SVG (`ui/dealer-art.ts`), a partir do desenho da Sofia: cabeça de TV, colete vinho, terno. Fala só por frases fixas da equipe, como a da borda da mesa. Rosto vindo dos dados: estática em `thinking`, sorriso ciano sem regra e, com regra, a tela preta com um rosto aceso por `effect` da mais recente (`ui/dealer-faces.ts`), só em ciano e creme, com traço de pincel que afina nas pontas (pedido de 29/12): olho gigante (`PLAYS OPEN`), três olhos, caveira, rosto invertido, um olho enorme e um miúdo, dentes cerrados, fichas nos olhos e olho na mira, com um tique a cada 3,1 s. Criaturas muito detalhadas e rostos chapados sobre ciano foram testados e recusados (pedidos da Sofia; a `intent` aparece no carimbo), barras de cor em `timeout` ou `invalid`. Vira a cabeça para quem tem a vez de jogar (28/12) e, no fim da mão, para o jogador citado; bate a carta. Usa luva de crupiê, com três dedos e polegar, e punho de camisa; em repouso, pose de mordomo: antebraço cruzado e dorso da mão para fora, encostado no paletó; as duas mãos são iguais e o polegar fica sempre para cima; ele segura a `CHAOS` com a palma e os três dedos atrás, as pontas dobradas na borda direita e o polegar na esquerda, sem cobrir o nome; sem a carta, a mão abre; a mão gira junto com o antebraço em todo gesto, e distribuir sai da pose de repouso e varre para o lado de quem recebe (29/12). Distribui as cartas com o braço livre e tem um surto diferente por `effect` (28/12); no `EXTRA CARD` saem duas cópias da cabeça, e a Sofia quer manter assim, só uma vez, quando a regra nova pousa (pedido de 29/12; antes repetia a cada rua). O surto dá a dica da regra (29/12): espia o alvo, a carta da mão dele vira o naipe e é riscada, a cabecinha cresce e empurra a grande, a tampa cai em cima dele, encara o alvo e bate a cabeça como caixa registradora (sem fichas voando: elas só saem na cobrança, da pilha para o pote), mira e dispara no alvo. Com a audiência em 80% ou mais ele fica biruta: treme e, a cada 4,2 s, tem um de três ataques, em ordem fixa (caixa-surpresa, pião, gargalhada), nunca em `thinking` nem no meio de um surto. A `CHAOS` nunca fica parada na mão (29/12): balança e, a cada 2,6 s, ele faz um truque, em ordem fixa: gira, joga para o alto, dá a volta na mão e ameaça bater na mesa.

## NPCs e partida

Assento 0 é a pessoa (`YOU`, `#EFE9DA`). Nesta entrega os outros são fixos: 1 Otto, 2 Nina, 3 Iris (30/12). Bruno e Vera ficam para depois.

| NPC | Perfil | Cor | Desenho no front |
|---|---|---|---|
| Otto | Paga muito, aumenta pouco | `#3CCB5A` | pronto |
| Nina | Blefadora, pressiona | `#FF8A3D` | pronto |
| Iris | Adapta pela leitura da mesa | `#5B8CFF` | pronto |
| Bruno | Só joga mão boa | `#EFE9DA` (igual à de `YOU`) | falta |
| Vera | Entra pouco, aposta forte | `#9B8CFF` | falta |

- NPCs jogam por cálculo e personalidade, **sem LLM e sem trapaça**: só veem cartas que a regra revelou. Decisão em até 300 ms.
- Preflop pela fórmula de Chen; do flop em diante, equity por Monte Carlo (500 a 1.000 amostras) com o mesmo avaliador do jogo. Se a regra ativa altera a avaliação (como naipe morto ou pior mão vence), equity também no preflop.
- Depois: pot odds e posição, leitura dos adversários, personalidade e ruído. O NPC não erra de propósito.
- Stack 2.000, blinds 10/20 fixos, no-limit. Entre uma ação e outra, 1,2 s mais o tempo em que o NPC pensa (pedido de 29/12, para o videocassete não subir toda hora; a decisão em si continua em até 300 ms): cerca de 1,8 s para fold, 2,2 check, 2,8 call, 3,6 bet, 3,8 raise e 4,6 all in, com até 0,9 s de variação.
- **Vez do jogador** (pedido de 28/12): 15 s para escolher. Contorno ciano nas cartas dele e o videocassete das jogadas (`ui/vcr.ts`, pedido de 29/12, no lugar dos botões fixos). Tem a mesma borda da mesa, roxa, acolchoada e arredondada, com friso `--suit-red`, e teclas `--paper` como as cartas, para não parecer solto. Só sobe na vez dele: teclas `FOLD` (parar), `CHECK` (pausar) ou `CALL` (tocar), `BET`/`RAISE` (avançar) e `ALL IN` (avançar até o fim); o visor conta de `0:15` a zero e pisca nos 5 s finais. Escolhida a jogada, a tecla afunda em ciano, o visor mostra o nome e a fita `YOU` entra no aparelho; 1,1 s depois ele desce. Varredura e cor separada só nos desenhos; a letra, `--font-osd` em 32 e 48 px, fica nítida. Se o tempo acabar, o motor dá CHECK, ou FOLD se houver aposta a pagar; o front só mostra o tempo. Embaixo das cartas, na borda da mesa, ficam um `YOU` pequeno (24 px, sem placa) e a última jogada; a placa magenta só entra quando a regra o atinge (29/12). Enquanto ele é simulado, a jogada da gravação sai em 4 s.
- NPC que quebra volta com 2.000 na mão seguinte. A pessoa que quebra perde a partida e vira fita.
- A partida tem no máximo 10 mãos, em configuração (no topo, `HAND 7/10`; o número da mão nas mensagens não zera): 1 de aquecimento e caos da mão 2 em diante. Acaba antes se a audiência chegar a 100 (escapa) ou a 0 (`OFF THE AIR`), ou se a pessoa zerar as fichas.
- **Mostrar cartas no fim da mão:** no showdown, quem ainda está na mão mostra. Quem desistiu, ou ganhou porque todos desistiram, só mostra se escolher. O backend revela com `cards_dealt` e `visible: true`.
- Até lá, cartas viradas para baixo, salvo se uma regra revelar. O jogador clica nas dele para olhar; elas voltam viradas em 3 s.

## Formato das mensagens

O formato oficial é `poker/contract/mensagens.py`. A tabela abaixo é a do dossiê, que o front lê hoje; as mensagens novas estão no SDD, em "O que muda nas mensagens".

Mesmo envelope no WebSocket e em cada linha da gravação JSONL. Fecha em 26/12; depois, só muda com aviso na daily.

```json
{"v": 1, "seq": 412, "t": 18250, "type": "rule_announced", "payload": {}}
```

`t` em ms desde o início da sessão. `seq` começa em 0 e só cresce. Cartas com 2 caracteres: `As`, `Td`, `7h`, `2c`.

| type | payload |
|---|---|
| `table_snapshot` | seats (seat, name, stack), button, active_rules |
| `hand_started` | hand, button, blinds, seed |
| `cards_dealt` | seat ou board, cards, visible |
| `action` | seat, kind, amount, stack, pot |
| `street` | name, board |
| `rule_announced` | rule_id, effect, trigger, target_seat (nulo se `ALL`), duration, intent, evidence (signal, value), suit (só `DEAD_SUIT`) |
| `rule_active`, `rule_expired` | rule_id, hands_left |
| `pot_awarded` | winners (seat, amount), hand_name |
| `dealer_status` | status (`thinking`, `ok`, `timeout`, `invalid`), intent e focus_seat quando houver |
| `metrics` | model, calls, latency_ms, cost |

`kind`: `fold`, `check`, `call`, `bet`, `raise`, `all_in`. `amount` é o que a ação colocou no pote; `stack` e `pot` são os valores depois dela.

## Visual: fita VHS de madrugada

Programa noturno de TV, seco e teatral. Falha de imagem é evento (regra nova, timeout), nunca ruído constante. Texto grande, contraste alto, uma informação principal por vez. Os valores abaixo valem sobre o moodboard; tamanhos para 1920×1080.

### Cores (use os tokens, nunca hex solto)

| Token | Hex | Uso |
|---|---|---|
| `--ink` | `#12101A` | Fundo; texto sobre âmbar ou creme; paus e espadas |
| `--shell` | `#241F36` | Painéis, TVs dos NPCs, verso das cartas |
| `--paper` | `#EFE9DA` | Cartas e texto principal |
| `--muted` | `#B8B2CC` | Rodapé e texto secundário |
| `--amber` | `#FFC247` | **Só** regra nova: carta, ícones e a fatia da roleta |
| `--magenta` | `#FF3D81` | **Só** quem a regra atinge |
| `--cyan` | `#2EE6D6` | Replay, dados do Dealer, vez do jogador |
| `--rec` | `#FF4B3E` | **Só** o indicador ao vivo |
| `--suit-red` | `#D4164F` | Copas e ouros, friso e valor do `CALL` no videocassete, friso da borda da mesa (pedido de 29/12), aro da roleta |
| `--felt-in`, `--felt-out` | `#3D3164`, `#1A1628` | Gradiente do tampo |
| `--void` | `#07060B` | Espessura da mesa e sombras 3D |
| `--screen` | `#08070C` | Tela de rosto do Dealer |
| `--wood`, `--wine` | `#8A4B2A`, `#6E1F3C` | TV e colete do Dealer |
| `--metal` | `#4A4560` | Pescoço e peças do Dealer |
| `--ok` | `#3CCB5A` | Verde das barras de cor |

Assentos: `--npc-you`, `--npc-otto`, `--npc-nina`, `--npc-iris`. `--npc-bruno` e `--npc-vera` também existem. Tokens em `poker/web/ui/tokens.css`.

### Fontes

- **Rubik Mono One** (`--font-title`): regra no centro 96 px, regra no cartão 32, carimbo 36, nome do NPC 32.
- **VT323** (`--font-osd`): pote 80 px, vencedor 56, fichas 48, topo 48 (barra inteira na mesma fonte e tamanho, nome em `--muted` e valor em `--paper`, medidas de 240 × 20; pedido de 29/12), evidência e contador 48 (32 no cartão da regra), rodapé 32 (mínimo 24).
- **Space Grotesk** 500 ou 700 (`--font-body`): texto corrido 32 px.

### Forma

- Espaços: só 4, 8, 16, 24, 32, 48, 64, 96 px.
- Cantos: carta 10% da largura, painel 24 px, TV 26, carta da regra 30.
- Bordas: painel 2 px, carta e TV 8, carta da regra 10.
- Sombra dura, sem desfoque: `8px 8px 0 rgba(0,0,0,.55)`. Carta da regra: `20px 24px 0` magenta.
- Ícones dos efeitos (`ui/icons.ts`, refeitos em 29/12 a pedido da Sofia): grade de 100×100, formas cheias e traço 7, lisos. Mostram a regra com cartas e fichas; coroa é sempre quem ganha: olho sobre duas cartas abertas, duas cartas e uma com mais, carta com naipe riscado, 2 coroado entre ás e rei, par coroado sobre cinco cartas do mesmo naipe, aposta que bate no teto, ficha que vai para o pote, jogador na mira com recompensa. Na carta da regra e na roleta têm imagem de fita (cor separada em `--suit-red` e `--cyan`, faixa fora do lugar); pequenos, ficam limpos. Âmbar no cartão da regra, `--ink` sobre a carta âmbar. Pixel art foi testado e recusado: destoava do jogo.

### Posições (em 1920×1080; em tela mais larga, as margens laterais se mantêm)

| Zona | x, y | Tamanho |
|---|---|---|
| Barra do topo: rosto e fichas do jogador, mão, rua e ajuda | 0, 0 | 1920 × 56 |
| Cena (de borda a borda, pedido de 29/12) | 0, 56 | 1920 × 1024 |
| Marca | 24, 72 | 400 × 72 |
| Audiência, no centro exato da barra do topo | meio, 0 | altura 56 |
| Cartões das regras | até 1896, 72 | 332 × 192 cada |
| Videocassete das jogadas (só na vez do jogador) | 632, 884 | 656 × 152 |
| Rodapé, avisos do Dealer e modo | 0, 1040 | 1920 × 40 |
| Selo Eldorado | a definir: o canto 1624, 928 voltou a ficar livre (29/12) | 256 × 72 |

**Ajuda** (`ui/help.ts`, pedido de 28/12, em teste): botão `HOW TO PLAY` na barra do topo (era `?`, trocado em 29/12) ou `H`. A mesa encolhe e vai para a direita, e a lista das mãos entra à esquerda (24, 152, 440 de largura), sem cobrir nada. A ordem segue `SMALL_IS_BIG` e `UPSIDE_DOWN`; o naipe do `DEAD_SUIT` escurece. O jogo não para; fecha com outro clique, em 20 s ou quando chega regra nova.

**3D leve:** câmera fixa, que só se move na regra nova, aproximando do alvo. A metade da frente da mesa é mais funda (`FRONT`, 1,26; pedido de 29/12): enche o quadro até perto do rodapé e afasta as cartas do jogador das da mesa; na vez dele, o videocassete sobe por cima da borda. Cada jogador tem uma área própria: TV, cartas, fichas e valor, nesta ordem, da borda para o centro. Otto e Iris ficam espelhados, um pouco abaixo do meio da mesa, para a Nina ter espaço; as cartas da mesa ficam no centro exato, com 3, 4 ou 5 cartas; a TV inclina no próprio eixo, para não parecer torta; as cartas dos NPCs ficam retas, de frente para o dono (`TURN`), fechadas ou abertas, nunca viradas para o público (pedido da Sofia); as fichas ficam na frente das cartas, sem tocar a borda, em fileira reta, com o número embaixo, e cada nome fica no centro da sua TV. Mesa com borda acolchoada e luz de trás, para os personagens fazerem sombra no tampo. NPCs são **pessoas presas numa TV de tubo** (`scene/npc-tv.ts`, pedido de 29/12): TV oca num pedestal, em tons chapados da cor do assento, com quarto, pessoa, mãos no vidro e reflexo em profundidades diferentes, desenhados em SVG (`ui/npc-art.ts`). Otto: boina e barba; Nina: cabelo repicado e argola; Iris: óculos redondos e cabelo comprido. Viram o rosto, e um pouco a TV, para quem tem a vez de jogar; sem ninguém jogando, olham para os lados. Esmurram o vidro quando a regra os atinge, comemoram, escorregam as mãos ao perder e se apagam no fold. O Dealer usa as mesmas peças (`scene/toon.ts`). Sentam do lado de fora da mesa, virados para ela, e nunca tocam a borda. Otto e Iris ficam um pouco mais altos e afastados (`LIFT` e `GAP`), para a TV não encostar na borda nem na tela. Sem física, sem câmera livre.

**Audiência** (`replay/audience.ts`, pedido de 29/12, em teste): o objetivo do jogador é dar audiência ao programa para escapar. Vai de 0 a 100 e começa em 50; na tela não há número: no centro da barra do topo fica `AUDIENCE` e uma barra (`ui/audience-sign.ts`) com três zonas, `LOW` em `--suit-red`, `MID` em `--paper` e `HIGH` em `--ok`, acesa até o valor, com a palavra da zona ao lado, na cor dela, com uma seta que marca o ponto e outra que aparece por 2 s quando ela sobe ou cai. O front calcula com as jogadas que já chegam; o formato das mensagens não mudou. Medidor de ponteiro e plateia foram testados e recusados pela Sofia: roubavam a cena da mesa.

**Decidido pelo Yohas em 30/12:** a IA reage como plateia, o motor soma e o backend envia por `audience_changed` (pontos em `docs/SDD-v2.md`). A conta abaixo é a do front e vale até a Sofia fazer a troca.

- Sobe: `ALL IN` +20, `RAISE` +7, `BET` +5, `CALL` +2; ganhar a mão, de +5 a +25 conforme o pote, mais 6 se apostou e levou sem mostrar cartas e mais 10 se havia regra contra ele. Desce: `CHECK` −2, `FOLD` −4. Jogada repetida em seguida: o ganho divide pelas vezes, a perda cresce até o triplo.
- **Cena da fuga** (`scene/escape-tv.ts` e `ui/escape-show.ts`), só quando a audiência chega a 100%; não há TV do jogador na tela no resto do jogo (pedido da Sofia). 1,4 s depois do vencedor da mão, a mesa escurece e o jogo espera 8,8 s: a TV violeta (`--npc-vera`) cai na frente da mesa; ele encara com raiva; o primeiro soco trinca o vidro e o segundo quebra; saem o braço e o tronco, em 3D; a TV incha e estoura; ele cai de pé ao lado, comemora e salta para fora da tela.
- **Dois finais**, só no fim da mão: com 100%, a cena da fuga e `YOU ESCAPED`; com 0%, falha de imagem, cassino apagado e o letreiro `OFF THE AIR`. A mão seguinte abre outro episódio, em 50%; partida nova e mesa nova também.
- **Cenário:** o brilho acompanha a audiência e as luzes trocam de 1,5 s (0%) a 0,3 s (100%), nunca mais rápido que isso.
- Teste pelo endereço: `?t=70000&audience=0` (fora do ar) e `?t=784500` (escapa).

**Pote** (pedido de 28/12): um montinho de colunas retas e encostadas, uma cor por coluna, na cor de quem apostou. Sem misturar cores nem entortar. As fichas do jogador são creme com listras e naipe em violeta (`--npc-vera`), como uma ficha branca de cassino.

### Movimento (GSAP)

| Gesto | Duração | Curva |
|---|---|---|
| Falha de tracking | 250 ms | linear |
| Carta da regra cai | 400 ms | power2.in |
| Carta vira | 300 ms | power2.inOut |
| Tremor (12 px, uma vez) | 200 ms | power1.out |
| Câmera vai e volta | 600 ms cada | power2.inOut |
| Número contando | 400 ms | power1.out |
| Rebobinar | 1.000 ms | linear |
| Dealer lança cartas | 200 ms até soltar, 340 ms entre jogadores | power2.in |
| Dealer vira a cabeça para quem joga | 400 ms | power2.inOut |
| Surto do Dealer | até 2 s | varia por regra |
| Truque com a carta `CHAOS` | até 1,5 s, 2,6 s de pausa | varia por truque |
| Cena da fuga | 8,8 s | roteiro em `escape-tv.ts` |
| Ficha voa (aposta ao pote, pote ao vencedor) | 500 ms, 55 ms entre fichas | arco |
| Cobrança da `TAX` (pedido de 29/12): o Dealer aponta para o alvo e 4 fichas saem da pilha dele para o pote, uma por vez, maiores e mais alto | 2 s; 800 ms por ficha, 160 ms entre elas | arco |
| Carta da mesa com o mouse em cima (pedido de 29/12) | levanta, inclina e flutua; volta ao sair | mola |
| Ficha com o mouse em cima, ou clicada | ondula; salta por 1 s | arco |

**Regra nova:** 0,0 s jogo pausa e a roleta freia; 0,75 s o Dealer trava a roleta na regra e a fatia acende; 1,0 s tracking falha; 1,4 s carta cai e vira; 2,0 s nome enorme, alvo acende e o resto escurece; 3,0 s carimbo e número que motivou; 4,5 s carta voa para o canto direito e o jogo retoma.

**Roleta das regras** (`scene/wheel.ts`, pedido de 28/12, em teste): 8 fatias, uma por efeito, atrás do Dealer. **Nunca sorteia:** ele a puxa em `thinking`, ela gira enquanto a IA pensa e para no efeito que veio em `rule_announced`, travada pela mão dele. Em `timeout`, `invalid` ou `PASS`, perde força e apaga. A fatia escolhida é a única em âmbar. Visual refeito em 29/12: em cada fatia, uma TV de tubo passa o símbolo da regra; naipes em neon por dentro, medalhões nas divisas, aro com 40 lâmpadas redondas.

### Filtro VHS

O texto nunca passa pelo filtro. Padrão: nível 2. A tecla `V` alterna os níveis e guarda o escolhido no navegador (`localStorage`).

| Nível | Varredura | Ruído | Separação de cor | Extra |
|---|---|---|---|---|
| 0 | desligada | desligado | 0 px | nenhum |
| 1 | 0,10 | 0,03 | 1 px | nenhum |
| 2 | 0,18 | 0,06 | 2 px | bordas escurecidas |
| 3 (suavizado em 29/12; era 0,28, 0,10 e 4 px) | 0,22 | 0,08 | 2,8 px | bordas escurecidas e tela curvada |

### Textos da tela

- Modo: `● LIVE` · `▶ REPLAY 0:12:44` · `◀◀ REW` · `❚❚ PAUSE`
- Mão: `HAND 7/10` · `POT 1,240` · `VERA WINS 1,240` + nome da mão
- Ações: `FOLD` · `CHECK` · `CALL 40` · `BET 120` · `RAISE 300` · `ALL IN`
- Cobrança: `TAX 40`, no lugar da última jogada de quem pagou
- Regra: `NEW RULE` · `VERA` · `2 HANDS LEFT` · `NO RULES ACTIVE`
- Carimbo: `PUNISH LEADER` · `RESCUE SHORT` · `EXPOSE` · `RAISE STAKES` · `COOL DOWN`
- Dealer: `TRACKING…` · `NO NEW RULE` · `NO SIGNAL`
- Mesa: `VERA IS BACK` · `NEW TABLE`
- Audiência: `AUDIENCE` · `LOW` · `MID` · `HIGH` · `YOU ESCAPED` · `OFF THE AIR`
- Ajuda: `HOW TO PLAY` · `BEST HANDS` · nomes das 9 mãos · `GIVE UP THE HAND` · `STAY FOR FREE` · `MATCH THE BET` · `BET MORE` · `BET EVERYTHING`
- Moldura: `HOUSE RULES` · `LATE NIGHT POKER` · `PREFLOP`, `FLOP`, `TURN`, `RIVER`
- Rodapé: `MODEL gemma4:12b · CALLS 14 · LATENCY 2.3 s · COST $0.00`

**Atalhos:** `R` ao vivo/replay, `F` tela cheia, `V` nível do VHS, `H` ajuda, `Space` pausa.

**Replay:** o front lê o JSONL direto, respeita o `t` de cada evento e funciona sem backend. A fita guarda o jogo inteiro.

## Pronto quando

Todo cartão: roda na branch principal, aceite verificado, passa no Ruff e nos testes, mostrado na daily. O README sobe a demo com um comando.

- A mesa joga 1 h sem intervenção.
- Saída inválida do Dealer nunca chega ao motor.
- Há um teste por efeito e por combinação proibida.
- 3 pessoas de fora entendem a regra nova em 3 s.
- `R` troca de modo sem recarregar.
- Sessão completa com a rede desligada; com o Ollama desligado, o jogo segue sem regra nova.
- 60 fps em 1920×1080.
- Em 2.000 mãos sem regras, cada NPC ganha de um bot aleatório e de um que sempre paga.

## Se faltar tempo, cortar nesta ordem

1. Som (opcional: só 3 sons próprios, sem música)
2. Animação de fichas
3. Gestos do Dealer (ficam só as telas)
4. Perfis distintos dos NPCs
5. Duas regras ativas ao mesmo tempo
6. Níveis do VHS (fica um só)

Depois do teste geral de 03/01/2027, só correção de falha.

## Ainda sem confirmação do Richard

- Objetivo único por audiência, no lugar da regra de vitória que muda a cada partida
- Quem monta a mesa 3D
- Menu com replay ao fundo quando ninguém joga
- Dealer falar em primeira pessoa (o Yohas é a favor, com frases fixas)

O grupo ainda vai rever as regras com todos presentes. Não trate estes pontos como decididos.
