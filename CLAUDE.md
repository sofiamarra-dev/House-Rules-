# House Rules: regras do projeto

Texas Hold'em com 3 NPCs e 1 pessoa. Uma IA local, o **Dealer**, observa a mesa e muda as regras.
Quem perde vira fita na estante do Dealer. Entrega em **03/01/2027**, sem adiamento.

**O que vale quando houver conflito:**

1. Jogo, backend e Dealer: `docs/SDD-v2.md` e as decisões de 28/12, em `poker/backend/CLAUDE.md`.
2. Visual da tela: as mudanças da Sofia de 26/12, descritas neste arquivo.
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
| `poker/contract/exemplo_*.jsonl` | Gravações de exemplo para a Sofia |
| `poker/backend/playground/` | Testa as escolhas do modelo sem precisar do jogo |
| `poker/backend/server/tocador.py` | Toca as gravações para o front pelo WebSocket, enquanto o motor não existe |

No repositório:

```
poker/contract/   schemas e gravações de exemplo
poker/backend/    server/ playground/   (faltam engine/ rules/ npc/ dealer/)
poker/web/        scene/ ui/ fx/ replay/ assets/
poker/replays/    gravações                             (ainda não existe)
```

O SDD também existe como documento online, e `docs/SDD-v2.md` é uma cópia de 28/12.
Se uma decisão mudar aqui, atualize a cópia e lembre o Yohas de atualizar o online.

## O que é

Uma pessoa joga no navegador contra 3 NPCs, com fichas fictícias, num telão. O Dealer não ocupa lugar nem joga cartas. Hoje o front ainda simula o jogador: as jogadas vêm da gravação e o único clique é olhar as próprias cartas.

**Mudanças visuais pedidas pela Sofia em 26/12, que o dossiê não traz:** mesa na largura toda, sem painéis laterais: fichas dos NPCs escritas junto da pilha, as do jogador numa barra no topo e as regras ativas em cartões no canto direito; Dealer ilustrado, da cintura para cima, na cabeceira; NPCs ilustrados; frase fixa `“My house. My rules.”`, nunca gerada pelo modelo; carta `CHAOS` na mão do Dealer, que é o verso da carta da regra nova e não tem efeito no jogo; cenário atrás da mesa (`scene/backdrop.ts`), que some na regra nova: cortina de palco por padrão, com `city` e `tvs` em teste por `?bg=` até a Sofia escolher.

**Fora do escopo:** multiplayer, dinheiro real, chat, voz, mobile.

## Estado em 28/12

- **Front:** em `poker/web/`, toca a gravação provisória `poker/contract/example-front.jsonl`. O que está pronto, o que falta e as dúvidas do formato estão em `FRONT.md`; atualize-o quando o front mudar.
- **Pronto no backend:** contrato de mensagens, gravações de exemplo, playground do Dealer e tocador de gravação. O front tocou as gravações 1 e 2 ao vivo pelo tocador, em navegador de teste.
- **Não iniciado:** motor, avaliador, efeitos, NPCs, Dealer e servidor real.
- O protótipo 2D antigo (HAND SWAP e afins) saiu do repositório: não o recrie nem use como referência.

## Propostas do backend para o front (28/12)

Definidas pelo Yohas. **Aguardam a Sofia**, que pode aceitar ou não. Ao decidir, tire a linha daqui e corrija o resto do arquivo.

| Tema | Proposta do backend | O que muda no front |
|---|---|---|
| Cartas dos NPCs | `cards_dealt` com `[null, null]` (3 `null` com EXTRA CARD) e `visible: false`. Os valores só vêm quando a carta é revelada: no showdown, por OPEN HAND ou se o NPC escolher mostrar | Nada: já desenha cartas viradas |
| Cartas da pessoa | Assento 0 com os valores e `visible: false`, ou seja, viradas na mesa | Nada: já mostra no clique |
| Mostrar as cartas | No fim da mão, quem desistiu ou ganhou sem showdown pode escolher mostrar. A pessoa envia `show_cards`; o backend revela com `visible: true` | Um botão para a pessoa escolher, com texto a definir |
| Blinds | Pagos à vista, com uma `action` do tipo `post_blind` para cada um, para ficar didático. O pagamento é automático | Parar de descontar no `hand_started`; tratar `post_blind` sem marcar que o assento já agiu; definir o texto na tela |
| Assentos | 0 é a pessoa. O backend sorteia 3 dos 5 NPCs e os lugares, com a semente da sessão, e envia os nomes no `table_snapshot` | Escolher desenho e cor pelo **nome**, não pelo assento (hoje fixo em `SEAT_NAMES`) |
| Bruno e Vera | Entram no sorteio quando tiverem desenho. Até lá, só Otto, Nina e Iris | Desenhar os dois e dar ao Bruno uma cor diferente da pessoa |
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
- **LLM:** Ollama. Começar por um modelo de até 3B e comparar com os maiores no Mac (o dossiê indicava `gemma4:12b` e `qwen3.5:9b`; o playground usou `qwen3.5:4b`). `think: false`, `format` com o JSON Schema do Pydantic, temperatura perto de 0,7, timeout de 6 s.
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
| `DEAD_SUIT` | DEAD SUIT | Um naipe é ignorado por inteiro; com menos de 5 cartas vivas, avalia o que sobrar | `ALL` | todos |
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
- Valores ainda em teste (tempo por jogada, mãos de observação) ficam em configuração.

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

**Personagem:** ilustração em SVG (`ui/dealer-art.ts`) a partir do desenho da Sofia: cabeça de TV, colete vinho, terno. Fala só por frases fixas da equipe, como a da borda da mesa. Rosto vindo dos dados: estática em `thinking`, uma expressão por `effect` da regra mais recente (pedido da Sofia; a `intent` aparece no carimbo), barras de cor em `timeout` ou `invalid`. Vira para o lado do jogador citado e bate a carta.

## NPCs e partida

Assento 0 é a pessoa (`YOU`, `#EFE9DA`). Os assentos 1 a 3 são sorteados a cada partida.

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
- Stack 2.000, blinds 10/20 fixos, no-limit, uma ação a cada 1,2 s.
- NPC que quebra volta com 2.000 na mão seguinte. A pessoa que quebra perde a partida e vira fita.
- A partida tem no máximo 10 mãos, em configuração: 1 de aquecimento e caos da mão 2 em diante. Acaba antes se a pessoa atingir a meta de audiência ou zerar as fichas.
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
| `--amber` | `#FFC247` | **Só** regra nova: carta e ícones |
| `--magenta` | `#FF3D81` | **Só** quem a regra atinge |
| `--cyan` | `#2EE6D6` | Replay, dados do Dealer, borda da mesa |
| `--rec` | `#FF4B3E` | **Só** o indicador ao vivo |
| `--suit-red` | `#D4164F` | Copas e ouros |
| `--felt-in`, `--felt-out` | `#3D3164`, `#1A1628` | Gradiente do tampo |
| `--void` | `#07060B` | Espessura da mesa e sombras 3D |
| `--screen` | `#08070C` | Tela de rosto do Dealer |
| `--wood`, `--wine` | `#8A4B2A`, `#6E1F3C` | TV e colete do Dealer |
| `--metal` | `#4A4560` | Pescoço e peças do Dealer |
| `--ok` | `#3CCB5A` | Verde das barras de cor |

Assentos: `--npc-you`, `--npc-otto`, `--npc-nina`, `--npc-iris`. `--npc-bruno` e `--npc-vera` também existem. Tokens em `poker/web/ui/tokens.css`.

### Fontes

- **Rubik Mono One** (`--font-title`): regra no centro 96 px, regra no cartão 32, carimbo 36, nome do NPC 32.
- **VT323** (`--font-osd`): pote 80 px, vencedor 56, fichas 48, topo 56, evidência e contador 48 (32 no cartão da regra), rodapé 32 (mínimo 24).
- **Space Grotesk** 500 ou 700 (`--font-body`): texto corrido 32 px.

### Forma

- Espaços: só 4, 8, 16, 24, 32, 48, 64, 96 px.
- Cantos: carta 10% da largura, painel 24 px, TV 26, carta da regra 30.
- Bordas: painel 2 px, carta e TV 8, carta da regra 10.
- Sombra dura, sem desfoque: `8px 8px 0 rgba(0,0,0,.55)`. Carta da regra: `20px 24px 0` magenta.
- Ícones dos efeitos: SVG 100×100, sem preenchimento, traço 7, pontas redondas. Âmbar no cartão da regra, `--ink` sobre a carta âmbar.

### Posições

| Zona | x, y | Tamanho |
|---|---|---|
| Topo | 48, 24 | 1824 × 72 |
| Mesa | 48, 112 | 1824 × 880 |
| Barra do jogador, mão e rua | 48, 112 | 1824 × 56 |
| Cartões das regras | até 1848, 184 | 332 × 192 cada |
| Ações do jogador | 468, 916 | 984 × 56 |
| Rodapé | 48, 1020 | 1500 × 40 |
| Selo Eldorado | 1616, 984 | 256 × 72 |

**3D leve:** câmera fixa, que só se move na regra nova, aproximando do alvo. Mesa com borda acolchoada e luz de trás, para os personagens fazerem sombra no tampo. NPCs são TVs ilustradas em SVG (`ui/npc-art.ts`), de pé em volta da mesa. Sem personagens modelados, sem física, sem câmera livre.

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

**Regra nova:** 0,0 s jogo pausa e tracking falha; 0,4 s carta cai e vira; 1,0 s nome enorme, alvo acende e o resto escurece; 2,0 s carimbo e número que motivou; 3,5 s carta voa para o canto direito e o jogo retoma.

### Filtro VHS

O texto nunca passa pelo filtro. Padrão: nível 2.

| Nível | Varredura | Ruído | Separação de cor | Extra |
|---|---|---|---|---|
| 0 | desligada | desligado | 0 px | nenhum |
| 1 | 0,10 | 0,03 | 1 px | nenhum |
| 2 | 0,18 | 0,06 | 2 px | bordas escurecidas |
| 3 | 0,28 | 0,10 | 4 px | tela curvada |

### Textos da tela

- Modo: `● LIVE` · `▶ REPLAY 0:12:44` · `◀◀ REW` · `❚❚ PAUSE`
- Mão: `HAND 0027` · `POT 1,240` · `VERA WINS 1,240` + nome da mão
- Ações: `FOLD` · `CHECK` · `CALL 40` · `BET 120` · `RAISE 300` · `ALL IN`
- Regra: `NEW RULE` · `VERA` · `2 HANDS LEFT` · `NO RULES ACTIVE`
- Carimbo: `PUNISH LEADER` · `RESCUE SHORT` · `EXPOSE` · `RAISE STAKES` · `COOL DOWN`
- Dealer: `TRACKING…` · `NO NEW RULE` · `NO SIGNAL`
- Mesa: `VERA IS BACK` · `NEW TABLE`
- Moldura: `HOUSE RULES` · `LATE NIGHT POKER` · `PREFLOP`, `FLOP`, `TURN`, `RIVER`
- Rodapé: `MODEL gemma4:12b · CALLS 14 · LATENCY 2.3 s · COST $0.00`

**Atalhos:** `R` ao vivo/replay, `F` tela cheia, `V` nível do VHS, `Space` pausa.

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
