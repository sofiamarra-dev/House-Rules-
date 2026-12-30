# House Rules: SDD v2

26 de dez. de 2026 · @Leonardo

Este documento registra o que muda em relação ao dossiê. O que não aparece aqui continua valendo como está lá. A entrega em 03/01 é inegociável.

## Perguntas em aberto para o Richard

1. Quem monta a mesa 3D: Yohas entrega uma base ou o front faz direto?
2. O objetivo pode ser sempre o mesmo, chegar à meta de audiência?
3. Sem ninguém jogando, o menu pode mostrar um replay ao fundo?
4. O Dealer pode mostrar uma frase em primeira pessoa, escrita por nós, quando o jogador demora?
5. Em que dia, antes de 03/01, dá para testar no Mac da empresa?
6. Quantas horas a demo fica rodando?
7. Até que nível vai a estante de fitas nesta entrega?

## Decisões

| Tema | Como fica | Situação |
| --- | --- | --- |
| Mesa | 4 lugares: 3 NPCs e a pessoa | Confirmado por Richard |
| Dealer | Agente de IA que muda as regras; não ocupa lugar nem joga cartas | Confirmado por Richard |
| Objetivo da partida | Atingir a meta de audiência; quem atinge sai na hora | Decidido pelo Yohas; Richard tinha confirmado objetivo variável, reconfirmar |
| Regras caóticas | Continuam durante a partida | Confirmado por Richard |
| Menu inicial | Existe, e o jogador informa o nome | Confirmado por Richard |
| Estante de fitas | Mostra quem já perdeu | Aprovada por Richard; nível em aberto |
| Narrativa | Breve: lugar caótico, só sai quem ganha do anfitrião | Confirmado por Richard |
| Experiência | Divertida e recompensadora, sem ser só frustrante | Confirmado por Richard |
| Tela | Navegador | Decidido, a princípio |
| Prazo | 03/01 | Decidido |
| Desenvolvimento | Windows; Mac só na empresa | Decidido |
| Jogador demora | 15 s; depois check, ou fold se houver aposta a pagar | Decidido em 30/12 |
| Ninguém jogando | Menu com um replay ao fundo | Proposta |
| Mesa 3D | Responsável a definir | Em aberto |

## Plano do backend até 03/01

Em 30/12, motor, regras, NPCs, plateia e Dealer já estão escritos; faltam a pessoa jogar pela tela, o teste no Mac e a gravação oficial. A tabela é a proposta de 28/12 para recuperar o atraso. A ordem é ter cedo um jogo simples de ponta a ponta e depois melhorar cada parte.

| Dia | Entrega | Pronto quando |
| --- | --- | --- |
| 28/12 | Enviar o contrato à Sofia; baralho e avaliador de mãos | O avaliador compara duas mãos corretamente |
| 29/12 | Motor: blinds, apostas, all-in e potes paralelos; servidor com NPCs simples e gravação em JSONL | A pessoa joga uma mão inteira pelo navegador |
| 30/12 | Os 8 efeitos, o conferidor de regras e as personalidades dos NPCs; reunião de corte | Cada efeito tem teste |
| 31/12 ou 01/01, se der | Dealer com Ollama no Windows e audiência | O Dealer escolhe uma regra válida |
| 02/01 | Ajustes, estante e teste no Mac | 1 hora rodando sem cair |
| 03/01 | Teste geral, gravação oficial e fim das mudanças | A demo roda inteira |

Sem trabalho em 31/12 e 01/01, o Dealer vai para 02/01, e a estante e o ajuste fino dos NPCs saem primeiro.

## Jogador humano

**Lugar na mesa.** A mesa tem 4 lugares: 3 NPCs e a pessoa. O dossiê previa 5 lugares, então o desenho da mesa muda. Sem ninguém jogando, a proposta é mostrar o menu com um replay ao fundo.

**Demora (30/12).** São 15 segundos. Ao fim do tempo, o motor dá check, ou fold se houver aposta a pagar.

**Frase do Dealer.** A ideia é algo como “você está acabando com o meu show”. O texto é fixo, nunca gerado pela IA, e em inglês na tela.

## Ajuda na tela

A equipe explica o jogo antes, e a tela só ajuda a decidir. São três botões, cada um com um texto curto em inglês.

| Botão | Texto proposto | O que faz |
| --- | --- | --- |
| FOLD | Give up this hand | Desiste e perde o que já apostou na mão |
| CHECK ou CALL 40 | Stay in | Continua: passa se não há aposta, ou paga o valor mostrado |
| RAISE | Bet more | Aumenta em metade do pote, no pote inteiro ou all-in. Com BET LIMIT, só metade do pote |

**Tabela de ajuda.** Lista as combinações da mais forte para a mais fraca e destaca a atual do jogador. A ordem acompanha a regra ativa: com LOWEST WINS, a lista inverte.

**Força da mão.** Mostra WEAK, OK ou STRONG em relação à mesa. O motor calcula com a mesma simulação que os NPCs usam e envia o resultado no `turn_started`. O jogador vê só o nível, sem a porcentagem, para a decisão continuar sendo dele.

## Narrativa: escapar da fita

Proposta: o jogador entra no programa do Dealer, um lugar caótico fora do tempo, e só sai se ganhar do anfitrião. Quem perde vira fita, e os NPCs são jogadores que já perderam.

1. A pessoa senta à mesa e digita um nome de até 5 letras.
2. Ela joga contra 3 TVs. Cada TV toca a fita de alguém que perdeu.
3. O Dealer muda as regras para manter o show interessante.
4. Se ela vence, escapa.
5. Se ela perde, é gravada em uma fita com suas letras e seu estilo.
6. A fita vai para a estante, e o Dealer pode usá-la nas próximas partidas.

**TV e fita.** A TV é o corpo na mesa, e a fita é quem joga. Trocar de NPC é trocar a fita, e a TV continua a mesma.

**As primeiras fitas.** A estante começa com cinco derrotados. O estilo de cada um explica como perdeu:

| Fita | Estilo | Como perdeu |
| --- | --- | --- |
| Vera | Agressiva | Apostou tudo na mão errada |
| Otto | Paga tudo | Pagou para ver uma vez a mais |
| Nina | Blefa | Alguém pagou o blefe dela |
| Bruno | Só joga mão boa | Esperou a mão perfeita até as fichas acabarem |
| Iris | Adapta-se | Imitou os outros até esquecer o próprio jogo |

**Derrota.** Quem zera as fichas perde, inclusive em um all-in. A derrota precisa ter peso: uma animação mostra o Dealer prendendo o jogador, e só dá para jogar de novo com a mesa reiniciada.

**Versão mais simples.** A falha de tracking atravessa a tela, a imagem da pessoa congela, e uma fita com as letras dela aparece na estante. Isso reaproveita efeitos já planejados.

**Vitória.** Ganhar do anfitrião é atingir a meta de audiência.

**A TV que quebra (Yohas, 29/12).** O jogador está preso dentro de uma TV. Conforme a audiência sobe, ele quebra a tela e vai saindo; na meta, escapa. Isso mostra a audiência sem depender só de uma barra.

**Decidido em 30/12:** segue o front da Sofia, e a TV só aparece na cena da fuga. Os estágios abaixo ficam como ideia para depois:

| Audiência | O que aparece |
| --- | --- |
| 0 a 24 | Vidro inteiro, a pessoa presa atrás dele |
| 25 a 49 | Primeira rachadura |
| 50 a 74 | Vidro muito rachado, uma mão para fora |
| 75 a 99 | Braço e cabeça para fora |
| 100 | O vidro estoura e ela escapa |

Se a audiência cai, o vidro se conserta. Na derrota, a tela fecha de vez e a pessoa vira mais uma cabeça de TV: os NPCs são quem nunca conseguiu quebrar o vidro.

## O que o Dealer muda

O Dealer muda só as **regras caóticas**: durante uma mão, na virada de uma rodada de apostas, ou no início da mão. Exemplo: par ganha de trinca.

**Como ele escolhe (30/12, aguarda a revisão do Yohas).** O código lista as regras permitidas naquele momento e o modelo escolhe uma linha: motivo, alvo, intenção e regra. O código sorteia quando ela começa e quanto dura, porque pedir tudo ao modelo levava 12 s; assim, leva cerca de 3,5 s. Antes de perguntar, o código tira da lista:

- castigo para quem está quase sem fichas, e ajuda para o líder;
- efeito que apareceu nas 3 últimas regras;
- regra para um jogador só, se as 2 últimas já foram assim.

Se o modelo falhar ou passar de 7,5 s, a mão segue sem regra nova.

**Para debater.** O Dealer pode citar o motivo de um jogador e acertar outro: numa partida, `YOU` desistiu 3 vezes e o BET LIMIT caiu na Nina, com "3 FOLDS IN A ROW" no cartão. Sugestão: motivo com dono só permite regra nele ou na mesa toda.

## Objetivo da partida: audiência

Decidido pelo Yohas em 29/12. Substitui os objetivos variados (DOUBLE UP, WIN HANDS, SURVIVE, KNOCKOUT).

O jogador sai pela **audiência**, não pelas fichas. Cada mão pode subir ou baixar a audiência dele. **Ao atingir a meta, ele escapa na hora.** Se a partida acabar antes disso, vira fita. As fichas são o combustível do show.

A roleta tem uma função só: mostrar a regra que o Dealer escolheu para a mão.

**Pontuação (30/12).** Começa em 50, escapa em 100 e perde em 0. A reação da IA é a pontuação:

| Reação | Audiência |
| --- | --- |
| BORED | -5 |
| MEH | 0 |
| LAUGH | +5 |
| GASP | +15 |
| OVATION | +25 |

**Plano B, por `if`,** para quando a IA não responder a tempo. Os valores são proposta, na mesma escala da IA. Conta só o melhor lance da mão, e repetir o mesmo lance em mãos seguidas não vale nada.

| Melhor lance da mão | Audiência |
| --- | --- |
| Desistir antes do flop | -5 |
| Ir até mostrar as cartas | +5 |
| Ganhar a mão | +10 |
| Ser pego blefando | +15 |
| Dar all-in | +25 |
| Ganhar no blefe | +25 |

O motor soma os pontos. Os valores ficam em configuração.

**Fim das 10 mãos sem chegar a 100.** A pessoa perde. A cena ainda depende da Sofia; a ideia é mostrar que ela não foi boa o suficiente.

**Zerar as fichas.** A pessoa vira fita na hora.

**Começo da partida.** 1 mão normal de aquecimento, e caos a partir da mão 2.

**A IA é a plateia (29/12).** No fim da mão, o motor escreve a história do que aconteceu com a pessoa, só com o que foi visto na mesa ou nas cartas dela. O modelo escolhe a reação em uma lista fechada: BORED, MEH, LAUGH, GASP ou OVATION. Passou no teste: 22 de 24 pares que um `if` pontuaria igual, e 3,9 s por resposta.

## Estante de fitas

Quem perde vira uma fita, que o Dealer guarda numa estante e pode colocar para jogar nas próximas partidas. Proposta em três níveis, cada um funcionando sem o seguinte:

| Nível | O que entrega | Trabalho |
| --- | --- | --- |
| 1. Estante | Fitas com o nome de cada derrotado | Backend salva a lista em arquivo; front desenha a estante |
| 2. Estilo | A etiqueta mostra como a pessoa jogou, como BLUFFER ou ROCK | Backend conta as jogadas |
| 3. Fita joga | A fita ocupa o lugar de um NPC e imita o estilo da pessoa | NPC recebe os números dela como personalidade |

**Como o estilo é medido.** O motor conta em quantas mãos a pessoa entrou, quantas vezes aumentou, quantas desistiu e quantos blefes foram revelados. Não há treino de modelo.

**Poucas mãos.** Com amostra pequena, o número medido é misturado ao de um NPC padrão, para a fita não ficar exagerada.

**Nomes.** Até 5 letras, com uma lista de palavras bloqueadas, porque o nome aparece no telão.

## Leaderboard

Proposta: quem perde vai para a estante, e quem escapa vai para o leaderboard. A ordem é pelo menor número de mãos até escapar.

## Duração da apresentação

Em aberto: entre 1 e 4 horas no total. O dossiê só pede teste de 1 hora sem intervenção. Se a apresentação durar 4 horas, o teste precisa cobrir 4 horas.

## O que muda nas mensagens

O dossiê só prevê mensagens do backend para o front. Com uma pessoa jogando, o front também envia. Os nomes abaixo são propostas.

| Mensagem nova | Direção | Conteúdo |
| --- | --- | --- |
| `menu_state` | backend para front | fitas da estante e leaderboard |
| `turn_started` | backend para front | ações permitidas, valor para pagar, opções de raise, tempo limite, combinação e força da mão |
| `turn_timeout` | backend para front | lugar |
| `audience_changed` | backend para front | audiência atual, meta, quanto mudou e reação da plateia (nula se a IA não respondeu) |
| `match_ended` | backend para front | escapou ou virou fita, nome, mãos jogadas, estilo |
| `start_game` | front para backend | nome do jogador |
| `player_action` | front para backend | lugar, ação, valor |
| `show_cards` | front para backend | lugar; enviada só se a pessoa quiser mostrar as cartas no fim da mão |

Duas mudanças em mensagens do dossiê: `cards_dealt` com carta escondida vai com `null` no lugar de cada carta (as da pessoa vão com valor), e `action` ganhou o tipo `post_blind` para as apostas obrigatórias. O servidor não envia `post_blind` nesta entrega: o front desconta os blinds no `hand_started` (30/12).

O motor confere toda jogada recebida e recusa a que não for permitida.

## Regras a testar em uma partida

**PAIRS BEAT FLUSHES.** Com par e dois pares acima do flush, eles também ganham de trinca e sequência. É consequência da regra, mas pode parecer injusto para quem tem uma trinca. A tela precisa deixar isso claro.

**Repetição de efeito.** O dossiê proíbe repetir um efeito em mãos seguidas, mas uma regra dura até 3 mãos. Leitura proposta: a regra dura o tempo dela, e o Dealer só não pode anunciar o mesmo efeito logo em seguida.

## Valores a ajustar nos testes

Ficam em um arquivo de configuração, para mudar sem mexer no motor. O grupo revê as regras quando todos estiverem presentes.

| Valor | Começa em |
| --- | --- |
| Mãos de aquecimento, sem regra | 1 |
| Tempo por jogada | 15 segundos |
| Regras seguidas contra o jogador | No máximo 1 |
| Até quando DEAD SUIT pode cair | Flop |
| Regras ativas ao mesmo tempo | No máximo 2 |
| Mãos por partida | 10 |
| Folds seguidos para `FOLD_STREAK` | 3 (o dossiê previa 5) |
| Mãos sem showdown para `NO_SHOWDOWN` | 3 (o dossiê previa 5) |

## Riscos

- **Mac:** a velocidade da IA e os 60 fps só podem ser medidos no Mac. Se o primeiro teste for no dia da entrega, não sobra tempo para corrigir.
- **Prazo:** o jogador humano acrescenta botões, tempo limite e mensagens nos dois sentidos sem mudar a data. Algo pode precisar sair do escopo.


## Decisões do backend (28/12, fechadas com o Yohas)

- Cada um começa com **2.000** fichas, como no dossiê, blinds 10/20. Total de 8.000. Valores se ajustam só na fase final.
- NPC que zera volta na mão seguinte com 2.000: ele já é uma fita. A soma só não muda **durante** uma mão.
- NPCs fixos nesta entrega (30/12): 1 Otto, 2 Nina, 3 Iris. Bruno e Vera ficam para depois.
- NPC é um código só com números de personalidade. Não erra de propósito: cada um tem uma fraqueza que dá para explorar.
- Objetivo único: atingir a meta de audiência (29/12). Detalhes em "Objetivo da partida: audiência".
- Depois do fold da pessoa, os NPCs jogam sem pausa e as animações aceleram.
- Partida salva no backend. Recarregar a página não para o relógio da jogada.
- O Dealer busca caos e diversão. Não recebe as cartas de ninguém.
- Modelo: começar por um de até 3B e comparar com os maiores no Mac. O motor só oferece opções permitidas.

O contrato fica em `poker/contract/mensagens.py`. Cartas viradas de NPC vão como `null`, as da pessoa vão com valor, e o contrato recusa o contrário.

- A partida começa com 10 mãos. O total fica em configuração, para poder passar a 30.
- **Mostrar cartas no fim da mão:** no showdown, quem ainda está na mão mostra. Quem desistiu, ou ganhou porque todos desistiram, só mostra se escolher. O backend revela com `cards_dealt` e `visible: true`.
- A escolha vem depois que a mão acaba, para não dar informação a quem ainda joga. Sem resposta, as cartas ficam escondidas.
- A pessoa escolhe por uma mensagem nova, `show_cards` (nome proposto). O NPC escolhe pela personalidade.
- Blefe mostrado por escolha conta em `BLUFF_STREAK`. Mostrar por escolha não conta como showdown em `NO_SHOWDOWN`.

## Propostas do backend para o front (28/12)

Aguardam a Sofia, que pode aceitar ou não.

| Tema | Proposta do backend | O que muda no front |
|---|---|---|
| Cartas dos NPCs | `cards_dealt` com `[null, null]` (3 `null` com EXTRA CARD) e `visible: false`. Os valores só vêm quando a carta é revelada: no showdown, por OPEN HAND ou se o NPC escolher mostrar | Nada: já desenha cartas viradas |
| Cartas da pessoa | Assento 0 com os valores e `visible: false`, ou seja, viradas na mesa | Nada: já mostra no clique |
| Mostrar as cartas | No fim da mão, quem desistiu ou ganhou sem showdown pode escolher mostrar. A pessoa envia `show_cards`; o backend revela com `visible: true` | Um botão para a pessoa escolher, com texto a definir |
| Falas do Dealer | Pode falar em primeira pessoa, com frases fixas escritas pela equipe, em inglês. Nunca texto do modelo | Decidir onde a frase aparece |
| Mensagens novas | `turn_started`, `player_action`, `audience_changed` e outras do SDD | Tratar as que chegam e enviar as jogadas |
