# House Rules: contexto do backend

Só o que interessa a quem mexe em `poker/backend/`. O `CLAUDE.md` da raiz continua valendo: regras do jogo, efeitos, sinais, NPCs, mensagens e propostas para o front estão lá. Não repita aqui o que já está na raiz.

Se uma decisão mudar, atualize este arquivo e `docs/SDD-v2.md`. Se ela afetar o front, atualize também a raiz.

## Com quem você está trabalhando

Yohas ("Dunstable" no Discord) faz o **backend**: motor, regras, NPCs, Dealer e servidor.
Sofia faz o front. Richard ("richas") decide e revisa.

- Responda em português do Brasil. A interface do jogo é em inglês.
- Explique do básico, com exemplos numéricos, e uma pergunta por vez.
- Ele conhece Python e FastAPI. Está aprendendo poker, WebSocket e IA. Nunca usou Three.js.
- Ao terminar uma parte, diga como rodar e o que ele deve ver.

## Decisões do backend (28/12, fechadas com o Yohas)

- Cada um começa com **2.000** fichas, como no dossiê, blinds 10/20. Total de 8.000. Valores se ajustam só na fase final.
- NPC que zera volta na mão seguinte com 2.000: ele já é uma fita. A soma só não muda **durante** uma mão.
- NPCs fixos nesta entrega (30/12): 1 Otto, 2 Nina, 3 Iris. Sem sorteio; Bruno e Vera ficam para depois.
- NPC é um código só com números de personalidade. Não erra de propósito: cada um tem uma fraqueza que dá para explorar.
- **Objetivo único (29/12):** atingir a meta de audiência e sair na hora. Pontuação e dúvidas em `docs/SDD-v2.md`, "Objetivo da partida: audiência". O motor soma, sem IA. Não há mais objetivo escolhido por `if`.
- Depois do fold da pessoa, os NPCs jogam sem pausa e as animações aceleram.
- Partida salva no backend. Recarregar a página não para o relógio da jogada.
- O Dealer busca caos e diversão. Não recebe as cartas de ninguém.
- Modelo: começar por um de até 3B e comparar com os maiores no Mac. O motor só oferece opções permitidas.
- **Mostrar cartas no fim da mão:** no showdown, quem ainda está na mão mostra. Quem desistiu, ou ganhou porque todos desistiram, só mostra se escolher. O backend revela com `cards_dealt` e `visible: true`.
- A escolha vem depois que a mão acaba, para não dar informação a quem ainda joga. Sem resposta, as cartas ficam escondidas.
- A pessoa escolhe por uma mensagem nova, `show_cards` (nome proposto). O NPC escolhe pela personalidade.
- Blefe mostrado por escolha conta em `BLUFF_STREAK`. Mostrar por escolha não conta como showdown em `NO_SHOWDOWN`.

O contrato fica em `poker/contract/mensagens.py`. Cartas viradas de NPC vão como `null`, as da pessoa vão com valor, e o contrato recusa o contrário.

O JSON Schema sai em `poker/contract/servidor.schema.json` e `front.schema.json`, para a Sofia gerar os tipos do TypeScript. `tests/test_contract.py` tem um exemplo válido e um inválido de cada mensagem e falha se o schema ficar velho. O schema não leva as regras que comparam campos (carta escondida de NPC, audiência acima da meta): só o Pydantic confere.

## Quando o Dealer age (28/12)

O Yohas quer que o Dealer **pareça analisar cada movimento** da pessoa. São três camadas:

1. **A cada clique:** o back atualiza o resumo da pessoa (sem IA) e manda `dealer_status` com `focus_seat`, para o Dealer olhar e reagir.
2. **No fim de cada mão:** o back envia o resumo atualizado ao modelo, que escolhe a regra seguinte.
3. **Depois, se der tempo:** chamar o modelo em segundo plano durante a mão, para a regra cair na próxima virada de rodada. Uma chamada por vez. Se não responder a tempo, segue sem regra.

O modelo não tem histórico: tudo vai no resumo, com o total da partida e o último movimento.
A partida tem no máximo 10 mãos, em configuração: 1 de aquecimento e caos da mão 2 em diante. Acaba antes se a audiência chegar a 100 ou a 0, ou se a pessoa zerar as fichas.

**Prioridade do Yohas (29/12):** o modelo precisa ser melhor que `if`/`else`. A IA como plateia passou no teste e entra no jogo (ver SDD).

## Playground do Dealer (`poker/backend/playground/`)

`python -m uvicorn playground:app --port 8001`, com o Ollama aberto. Achados até agora, com 5 perguntas por perfil:

- Formato: 0 erros em 60 respostas. Tempo: cerca de 3 s no PC do Yohas (RX 6600).
- Com `think: false`. Pensando, o modelo escreve demais.
- Acertos na escolha do objetivo: 3 de 15 com a instrução original e 8 de 15 com a reescrita.
- Não ofereça uma opção sem enviar o dado para escolher (era o caso do KNOCKOUT).
- Um terceiro teste deu 8 de 15 de novo, provavelmente ainda com números. Enviar em frases (caixa na tela) continua sem teste.
- O mesmo teste varia de uma rodada para outra. Com 5 perguntas por perfil, diferenças de 1 ou 2 são ruído.
- Modelo usado: `qwen3.5:4b`, temperatura 0.7.
- A escolha de objetivo saiu do jogo em 29/12. A IA escolhe só as regras caóticas; a aba de objetivo do playground ficou sem uso.
- Regras caóticas, 1 teste (15 respostas, 0 erros, 3,4 s): boa com a pessoa disparada (4 de 5 miram nela) e blefando (4 de 5 OPEN_HAND nela).
- Ruim com a pessoa quase sem fichas: nenhuma ajuda para ela, 2 PASS e 1 BET_LID contra ela.
- Nenhuma regra para todos (DEAD_SUIT, UPSIDE_DOWN, SMALL_IS_BIG) apareceu em 15.
- Próxima melhoria (proposta): o back filtra as opções antes de perguntar. Não oferecer castigo contra quem está em SHORT_STACK, tirar o PASS quando há sinal, e oferecer só regras para todos se as 2 últimas miraram em um jogador.

### IA como plateia: teste 1 (29/12, `qwen3.5:4b`, temperatura 0.7, 24 respostas)

- Percebeu a diferença em 3 de 4 pares que o `if` pontuaria igual. Foi unânime no all-in com ases contra o all-in com 7 e 2.
- Falhou no fold covarde: não viu a ironia de largar damas por causa de um blefe.
- Instável em mãos mornas: ganhar 30 fichas rendeu OVATION uma vez em três.
- O motivo é pouco confiável: COMEBACK apareceu em 11 de 24, quase sempre sem virada.
- 0 erros de formato, mas 9,9 s por resposta, acima do limite de 6 s. Antes eram 3 s. Suspeita: rodou no processador; conferir com `ollama ps`.

### IA como plateia: teste 2 (29/12, mesmas histórias, 24 respostas)

- 4 de 4 pares. Somando os dois testes, 7 de 8. O fold das damas foi visto como IRONY em 3 de 3.
- Continua instável em mãos mornas: ganhar 30 fichas deu GASP, BORED e OVATION. O back deve limitar as reações possíveis nesses casos.
- COMEBACK em 13 de 24: não mostrar o motivo na tela.
- 9,0 s por resposta. **O tempo é o que falta resolver** antes de entrar no jogo.

### IA como plateia: testes 3 e 4 (29/12) e tempo

- 4 de 4 e 3 de 4 pares. No total dos quatro testes, 14 de 16.
- Rodou em 100% GPU. De 7,7 s, 6,3 s foram para escrever 27 tokens, cerca de 4 por segundo; ler 201 tokens levou 1,4 s.
- Ganhar 30 fichas rendeu OVATION em 5 de 10 respostas, quase sempre com o motivo COMEBACK.
- Mudança: o modelo passou a responder só a reação, sem o motivo.
- **Teste 5, já sem o motivo:** 4 de 4 pares, 3,9 s (ler 0,7 s, escrever 3,2 s para 14 tokens), 0 erros. Ganhar 30 fichas não rendeu mais OVATION. Total: 18 de 20.
- **Teste 6, temperatura 0.2:** 4 de 4 pares. Total: 22 de 24. As respostas repetidas ficaram mais próximas: o fold das damas variou entre GASP e OVATION, e o quarto blefe, entre MEH e LAUGH. **Use 0.2 na plateia e 0.7 no Dealer.**
- Ganhar 30 fichas voltou a render OVATION, 1 vez em 3. A temperatura não resolve: o back precisa limitar as reações em mão morna (só BORED, MEH e LAUGH).
- A mesa 3D estava fechada em todos os testes. Falta medir com ela aberta, porque no telão as duas rodam juntas.
- São duas chamadas por mão: primeiro a plateia; a regra seguinte roda em segundo plano.

## Juntar com o front da Sofia

**Feito em 28/12:** `server/tocador.py` manda as gravações pelo `/ws`, e o front mostrou as duas mãos, com LOWEST WINS caindo no flop.

- O front desconta os blinds no `hand_started`, e fica assim (30/12). O servidor não envia `post_blind`; o tocador já pula.
- O front ignora, sem quebrar: `menu_state`, `turn_started` e `audience_changed`.
- Não altere nem envie nada para a branch da Sofia (`front-3d`) sem o Yohas pedir. Use uma branch própria.

**Feito em 30/12:** o motor joga ao vivo na tela dela, com NPCs, regras, plateia e Dealer. Falta o caminho de volta: o front ainda não envia `player_action`, então ninguém joga pela tela. As diferenças entre o front e o contrato estão no `CLAUDE.md` da raiz, em "Propostas do backend para o front".

## Situação em 30/12

A Sofia enviou duas atualizações em 29/12 na `front-3d` (`17e14fe` e `60e8616`): audiência no topo, cena da fuga, `OFF THE AIR`, partida de 10 mãos e o videocassete das jogadas na vez da pessoa. Leia o `CLAUDE.md` e o `FRONT.md` de lá antes de ligar o motor.

### Decidido pelo Yohas em 30/12

- **Audiência:** a IA reage, o motor soma e o back envia por `audience_changed`. O front só mostra.
- Começa em 50, escapa em 100, perde em 0 (`OFF THE AIR`). BORED -5, MEH 0, LAUGH +5, GASP +15, OVATION +25.
- **IA não respondeu a tempo:** o motor pontua por `if`. Tabela proposta no SDD, "Objetivo da partida: audiência".
- **TV da pessoa:** só na cena da fuga, como a Sofia fez.
- **Blinds:** descontados direto pelo front. **NPCs:** Otto, Nina e Iris, fixos.
- **Tempo:** 15 s; depois check, ou fold se houver aposta a pagar.
- **Semente:** continua no `hand_started`. É uma demo; não vale se preocupar com trapaça.

### Falta validar com a Sofia

- As teclas do videocassete enviarem `player_action` (e ler as opções de `turn_started`). **É o mais urgente.**
- Trocar a conta de `audience.ts` pelo `audience_changed`. Até lá as duas contas correm separadas: a barra não mostra a audiência da IA, e a tela pode mostrar um final que o motor não deu, ou o contrário.
- Fim das 10 mãos sem chegar a 100: perde. A ideia é uma cena de "não foi bom o suficiente", diferente do `OFF THE AIR`.
- Trinca contar como par em PAIRS BEAT FLUSHES. O avaliador já faz assim, igual à gravação dela.
- Estante de fitas: o Yohas quer manter.
- O que mostrar enquanto a plateia pensa. Ideia: o Dealer olha para a plateia.

### Tempo da IA

- **Feito:** a plateia é chamada assim que a mão se decide, durante a revelação das cartas, e o Dealer, enquanto a tela mostra a audiência.
- Numa partida do Yohas em 30/12, com a tela aberta, cada chamada levou de 0,7 a 1,1 s, contra cerca de 3,5 s nas medições anteriores. Motivo desconhecido: não conte com esse tempo.
- Ideal do Yohas: a plateia reagir a cada jogada da pessoa. O tempo em que os NPCs pensam pode cobrir a chamada. Testar no playground antes; até lá, uma reação por mão.

## Plano

A entrega é em 03/01. O Yohas quer entender o código, mas pelo prazo você escreve e testa, e ele revisa parte por parte.

O que era de 30/12, 31/12 e 01/01 ficou escrito em 30/12: motor, regras, NPCs, plateia e Dealer. Resta:

| Dia | Entrega | Pronto quando |
|---|---|---|
| Quando a luz normalizar | Teste "tire a IA" | 30 decisões gravadas e comparadas |
| Até 02/01 | Pessoa jogando pela tela, com a Sofia; ajuste da audiência com gente jogando | Uma partida inteira jogada no videocassete |
| 02/01 | Teste no Mac, com modelos maiores | 1 hora sem cair |
| 03/01 | Teste geral e gravação oficial | A demo roda inteira |

**Cortes:** Bruno e Vera saíram (30/12). Mostrar cartas por escolha ainda sem decisão.

## O que está feito e o próximo passo

As 7 partes do backend estão escritas, com testes. O que fazer agora está em "Andamento", no fim desta seção.

1. **Pronta (30/12).** `engine/cards.py` e `engine/evaluator.py`: baralho com semente e melhores 5 de 7 cartas (ou 8, com EXTRA CARD). O avaliador recebe as regras ativas como parâmetro desde o início, porque `UPSIDE_DOWN`, `SMALL_IS_BIG` e `DEAD_SUIT` mudam quem vence. Não use biblioteca pronta; PokerKit só confere os resultados nos testes, sem regras.
2. **Pronta (30/12).** `engine/hand.py`: blinds, rodadas de aposta, all-in, potes paralelos e showdown. O motor **não espera a pessoa**: ele guarda o estado, diz de quem é a vez e continua quando a jogada chega.
   - Uso: `act()` na vez de alguém, `advance()` quando a rodada de apostas acaba. A pausa entre os dois é onde a regra do Dealer entra.
   - Os eventos já saem no formato do contrato, com carta de NPC em `null`. A exceção é `bet_returned` (a parte da aposta que ninguém pagou): o servidor a soma ao prêmio, ou a envia em um `table_snapshot` se quem recebe perdeu a mão.
3. **Pronta (30/12).** `server/`: WebSocket em `ws://localhost:8000/ws`, com as mensagens de `poker/contract/mensagens.py`. A pessoa tem 15 s; se acabar, check, ou fold se houver aposta a pagar.
   - `server/table.py` conduz a partida e não conhece WebSocket; `server/app.py` só liga as telas; tempos e valores em `server/config.py`.
   - `npc/equity.py` estima a chance de ganhar por sorteio.
   - Cada partida começa em mão 1, 11, 21..., porque o front calcula `HAND 7/10` pelo número.
   - Jogada recusada: o back envia `turn_started` de novo, com o tempo que falta.
   - Ainda não é enviado: `menu_state`. `start_game` só guarda o nome, e `show_cards` é ignorado: a partida começa quando uma tela conecta.
4. **Pronta (30/12).** Os 8 efeitos em jogo e o conferidor.
   - `rules/book.py`: `catalog()` lista o que o Dealer pode escolher agora, `propose()` confere e anuncia, `fire()` aplica no gatilho, `end_hand()` gasta a duração. Depois de começar, a regra vale nas mãos seguintes desde o início. Se a mão acaba antes do gatilho, a regra espera.
   - `rules/history.py`: mede os 6 sinais e diz quem é o líder, quem mais desistiu etc., só com o que a mesa viu. Blefe revelado: apostou depois do flop, foi ao showdown, perdeu, e as cartas dele não somaram nada à mesa.
   - `dealer/random_dealer.py` sorteia as regras. É só para teste e para a comparação "tire a IA". O Dealer de verdade precisa ter o mesmo `choose()`.
   - Escolhas que seguem o SDD: DEAD_SUIT só até o flop; no máximo 1 regra seguida contra a pessoa (EXTRA CARD ajuda, então não conta).
5. **Pronta (30/12).** As personalidades dos NPCs.
   - `npc/personality.py` tem os números de cada um; `npc/brain.py` decide, igual para todos; `npc/reads.py` lembra o que cada jogador mostrou na partida.
   - `python -m npc.arena` mede o critério de 2.000 mãos em menos de 1 minuto. Rode sempre que mexer nos números.
   - Com regra que muda a avaliação, ou carta aberta, a fórmula de Chen dá lugar à simulação já antes do flop.
6. **Escrita em 30/12, aguarda a revisão do Yohas.** A IA como plateia.
   - `audience/story.py` conta a mão em português; `audience/crowd.py` pergunta e soma os pontos; `ai/ollama.py` fala com o modelo.
   - A pergunta sai assim que a mão se decide, enquanto a tela revela as cartas. Medido: 3,2 s (mediana de 17 mãos) e 4,2 s com a tela aberta.
   - Mão morna (menos de 200 fichas, sem all-in nem blefe) só oferece BORED, MEH e LAUGH.
   - Pontos aumentados em 30/12 (eram +10 e +15): na simulação, quase ninguém escapava. Agora, cerca de 10% de quem é cauteloso e 40% de quem é ousado. Ajustar com gente jogando.
   - Depois da audiência o back envia `metrics`; no fim da partida, `match_ended`.
7. **Escrita em 30/12, aguarda a revisão do Yohas.** O Dealer com IA.
   - `dealer/situation.py` é o que o Dealer sabe (nenhuma carta); `dealer/ai_dealer.py` monta a lista do que é permitido e o modelo escolhe uma linha, como `FOLDS IRIS RAISE TAX` (motivo, alvo, intenção, regra). O motivo só entra quando há mais de um.
   - O código sorteia quando a regra começa e quanto dura: escrever é a parte lenta, e o JSON completo levava 12 s.
   - O código tira da lista o que estraga o show: castigar quem está quase fora, ajudar o líder, repetir um efeito das 3 últimas regras, e uma terceira regra seguida em um jogador só.
   - `PASS` só aparece sem sinal e com regra já na mesa.
   - Ele começa a pensar enquanto a tela mostra a audiência. Limite de 7,5 s. Falhou ou demorou: `timeout` ou `invalid`, e o jogo segue sem regra nova.
   - Medido com `qwen3.5:4b`, 27 decisões: mediana de 3,5 s, máximo de 6,4 s, 0 inválidas; os 8 efeitos apareceram, nenhum acima de 19%.
   - Em 5 perguntas por caso: Iris quase sem fichas, ajuda para ela em 5 de 5; Otto disparado, regra contra ele em 5 de 5. Fraco: Nina pega blefando 3 vezes não recebeu PLAYS OPEN em nenhuma.
   - Plateia: responder só a palavra, sem o campo `choice`, é mais de 1 s mais rápido, mas quase tudo vira GASP. Ficou com o campo.

### Andamento (atualize a cada etapa: a luz pode cair)

- [x] Parte 7 escrita, 292 testes passando, 1 minuto ao vivo no navegador com plateia e Dealer reais, sem erro. Commit `4f90b26`, enviado para `backend-yohas` em 30/12.
- [ ] Teste "tire a IA": 30 decisões gravadas contra o Dealer que sorteia e um de regras fixas (este ainda não existe). Adiado pelo Yohas até a luz normalizar.
- [ ] Ajustar a audiência com gente jogando. Na partida de 30/12, com o computador no lugar da pessoa, ela ficou entre 40 e 55.
- [ ] Teste no Mac e 1 hora sem cair. O mais longo até agora foi cerca de uma partida.
- [ ] Gravação oficial. O servidor grava cada sessão em `poker/replays/live/`, fora do git; a escolhida precisa sair dessa pasta.
- [ ] Yohas passar para o SDD online as mudanças da cópia, em "O que o Dealer muda".

Ainda não atendidos pelo servidor: `show_cards` (espera decisão) e `menu_state` (menu e estante de fitas).

**Para debater (30/12, sem correção por enquanto, a pedido do Yohas):** o Dealer pode citar o motivo de um jogador e acertar outro. Na partida gravada, `YOU` desistiu 3 vezes seguidas e o BET LIMIT caiu na Nina, com "3 FOLDS IN A ROW" no cartão: parecia que ela tinha desistido. Sugestão: se o motivo tem dono, a regra só pode cair nele ou na mesa toda. Alternativa: o cartão dizer de quem é o motivo, o que mexe no contrato e no front.

## Cartões do Trello (30/12)

O quadro é do grupo, e só o Yohas mexe nele. Ao fechar um cartão, atualize esta tabela e diga a ele para onde mover.

**Cartões do Yohas em aberto:**

| Cartão | Coluna | O que falta para fechar |
|---|---|---|
| Y2 · Comparar os dois modelos de IA | In progress | Comparar o `qwen3.5:4b` com os maiores. Depende do Mac |
| Y8 · Salvar partidas e medir a IA | In progress | Uma sessão de 30 minutos reproduzida no front com o servidor desligado |
| Y7 · Ligar a IA que escolhe as regras | Review | Revisão do Yohas |
| Y7 · Servidor do jogo ao vivo | Review | Pausa pelo espaço e um comando único no README, que o cartão pede e ainda não existem |
| Y12 · IA como plateia | Review | Revisão do Yohas |
| Y9 · Provar que a IA faz diferença | To-do | É o teste "tire a IA" |
| Y9 · Uma hora rodando sem cair | To-do | Depende do Mac |
| Y11 · Dealer cita um jogador e pune outro | To-do | Decidir a correção (ver "Para debater") |

**Fechados:** Y1 (mensagens: teste válido e inválido por tipo e JSON Schema, 30/12), Y3 (motor), Y4 (avaliador), Y5 (regras), Y6 (NPCs) e Y10 (base e carta 3D, feitas pela Sofia no front).

**De todos, em aberto:** formato das mensagens (fecha com o ok da Sofia), decidir o que entra na entrega, final das 10 mãos e estante de fitas, teste final em 03/01.

As descrições antigas dos cartões ainda falam em 5 jogadores, ninguém jogando, 30 mãos e 5 folds seguidos. Valem as decisões deste arquivo e do SDD.

## Comandos

```
pip install fastapi "uvicorn[standard]" pydantic pytest pokerkit ruff

cd poker/backend             # testes do motor
python -m pytest
python -m ruff check ai audience engine npc rules dealer tests

cd poker/backend             # jogo de verdade: http://localhost:5173/?mode=live
python -m uvicorn server.app:app --port 8000
# para o computador jogar pela pessoa, antes disso: $env:HOUSE_AUTOPLAY="1" (PowerShell)
# para ver regras sorteadas, sem IA: $env:HOUSE_RANDOM_RULES="1"

cd poker/contract            # recria e confere as gravações
python gerar_exemplos.py

cd poker/contract            # exporta o JSON Schema; rode sempre que mudar o mensagens.py
python gerar_schema.py

cd poker/backend/server      # só toca as gravações, sem jogo
python -m uvicorn tocador:app --port 8000

cd poker/backend/playground  # http://localhost:8001, com o Ollama aberto
python -m uvicorn playground:app --port 8001
```
