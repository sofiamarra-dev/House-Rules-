> Dossiê original de 22/12, extraído do PDF. Quando divergir do SDD-v2.md, vale o SDD.

House Rules: bíblia, spec e tasks
 Dec 22, 2026 · Richard

Em português claro
Leia isto antes das tasks. São os termos que aparecem no projeto e o que cada um significa
na prática.

 Termo                     O que é                             Por que existe

 Dealer                    A IA do jogo. Olha a mesa e         É o centro da demo
                           escolhe a próxima regra numa
                           lista pronta. É também o
                           personagem com cabeça de TV.
                           (O canvas ainda o chama de
                           diretor.)

 Motor                     O código que joga o poker:          A IA não mexe em fichas nem
                           distribui, recebe apostas, decide   em cartas
                           quem ganhou e aplica as regras

 Formato das               Acordo escrito entre Yohas e        Cada um trabalha sem esperar
 mensagens (contrato)      Sofia sobre o que o backend         o outro
                           envia e o que o front recebe. Não
                           é contrato jurídico

 Envelope                  A parte que toda mensagem tem       O front sabe ler qualquer
                           igual: versão, número, tempo,       mensagem
                           tipo e conteúdo

 Gravação (fita, arquivo   Arquivo de texto com tudo o que     O replay é o plano B se o
 JSONL)                    aconteceu numa partida, uma         modelo ou o backend falhar no
                           linha por acontecimento. Não é      telão; o pedido da demo exige
                           vídeo

 Gravação de exemplo       Arquivo escrito à mão pelo Yohas    A Sofia monta a tela antes de o
                           com uma partida de mentira          motor existir

 Teste geral (ensaio)      Rodar a demo inteira no telão,      Achar problema enquanto dá
                           como no dia da apresentação         para corrigir

 Parar de mexer            Depois do teste geral só se         Evitar quebrar na véspera
 (congelar)                corrige falha

 Corte de escopo           Reunião para tirar o que não vai    Entregar menos, funcionando
                           ficar pronto

                                                                                              1 / 20
 Termo                      O que é                               Por que existe

 Imagem-guia (style         Uma imagem parada de como a           Aprovar o visual antes de
 frame)                     tela final deve ficar                 programar

 Tokens                     Os valores oficiais de cor, fonte e   Ninguém escolhe cor no olho
                            medida, com nome

Bíblia
House Rules (nome de trabalho) é uma mesa de Texas Hold’em com 5 NPCs e fichas
fictícias, em que uma IA, o Dealer, lê a mesa e muda as regras. A demo responde: o que
acontece quando um modelo inventa as regras em tempo real? Não é multiplayer e roda
sozinha, em ciclo. O público só assiste.

Inegociáveis
 • Sem chat, balões, primeira pessoa ou campo de resposta. Nenhum texto do LLM vai
    para a tela: ele devolve JSON com opções de um catálogo fechado.
 • Teste “tire a IA”: se regra fixa ou sorteio der o mesmo efeito, o desenho está errado.
 • 100% local (Ollama), sem internet, em MacBook M4/M5 de 24 GB. Fontes e assets
    ficam no repositório.
 • Modo ao vivo e replay, trocados por um atalho e identificados na tela.
 • Modelo lento ou inválido não trava a mão: ela segue sem regra nova.
 • Telão 16:9, tela cheia, interface em inglês, rodapé com modelo, chamadas, latência e
    custo.
 • Arte e identidade originais. Projeto independente do core/ , com o mesmo formato de
    replay e rodapé.
 • Entrega mínima: 5 NPCs, 8 efeitos combináveis, replay.

Direção de arte: fita VHS de madrugada
A mesa é um programa gravado em fita: texto de videocassete, linhas de varredura, falha de
tracking, rebobinar no replay. Do Balatro vem o princípio, não o desenho: cartas grandes e
táteis, números que saltam, cada efeito com impacto físico. O guia visual é a página
Moodboard VHS do canvas.

                                                                                                2 / 20
 Fazer                                             Evitar

 Arte própria de cartas, fichas e personagens      Copiar coringas, fundo em espiral, fonte ou
                                                   cartas do Balatro

 Falha de imagem como evento (regra nova,          Ruído constante que atrapalha a leitura
 timeout)

 Texto grande, contraste alto, uma informação      Painéis densos, texto pequeno
 principal por vez

Tom: programa noturno de TV, seco e teatral. Glossário: mão (uma rodada completa), street
(preflop, flop, turn, river), sinal (fato que o motor mede na mesa), regra (efeito montado pela
gramática), Dealer (a IA), fita (gravação JSONL).

Fora do escopo: multiplayer, jogador humano, dinheiro real, chat, voz, mobile.

Design system (valores oficiais)
Esta seção vale sobre o moodboard quando houver diferença. O moodboard mostra o clima;
os números são estes. Tamanhos pensados para 1920×1080.

Cores

 Token                 Hex                      Onde usar

 --ink                 #12101A                  Fundo da tela e texto sobre âmbar ou creme

 --shell               #241F36                  Painéis, corpo das TVs dos NPCs, verso das
                                                cartas

 --paper               #EFE9DA                  Cartas e texto principal

 --muted               #B8B2CC                  Rodapé e texto secundário

 --amber               #FFC247                  Só regra nova: carta da regra e ícones

 --magenta             #FF3D81                  Só quem a regra atinge: moldura e brilho

 --cyan                #2EE6D6                  Replay, dados do Dealer, borda da mesa

 --rec                 #FF4B3E                  Só o indicador ao vivo

 --suit-red            #D4164F                  Copas e ouros. Paus e espadas usam --ink

 --felt-in / --felt-   #3D3164 / #1A1628        Gradiente do tampo da mesa
 out

                                                                                                 3 / 20
 Token                 Hex                   Onde usar

 --void                #07060B               Espessura da mesa e sombras 3D

 --screen              #08070C               Fundo da tela de rosto do Dealer

 --wood / --wine       #8A4B2A /             TV de madeira e colete do Dealer
                       #6E1F3C

 --metal               #4A4560               Pescoço e peças do Dealer

 --ok                  #3CCB5A               Expressão RESCUE SHORT do Dealer

Cor de cada NPC (nome e moldura da TV; magenta, âmbar e ciano ficam reservados): Vera
#9B8CFF, Otto #3CCB5A, Nina #FF8A3D, Bruno #EFE9DA, Iris #5B8CFF.

Fontes
As três são livres (OFL) e entram no repositório pelo Fontsource, para funcionar sem
internet: @fontsource/rubik-mono-one , @fontsource/vt323 , @fontsource/space-
grotesk .

 Uso                                 Fonte                               Tamanho

 Nome da regra no centro             Rubik Mono One                      96 px

 Nome da regra na coluna             Rubik Mono One                      56 px

 Nome do NPC                         Rubik Mono One                      32 px

 Carimbo da intenção                 Rubik Mono One                      36 px

 Valor do pote                       VT323                               80 px

 Fichas do NPC                       VT323                               56 px

 Texto de videocassete no topo       VT323                               56 px

 Evidência e contador de mãos        VT323                               48 px

 Texto corrido                       Space Grotesk 500 ou 700            32 px

 Rodapé                              VT323                               32 px (mínimo 24)

Espaço, forma e sombra
 • Espaços só nestes valores: 4, 8, 16, 24, 32, 48, 64, 96 px.
 • Cantos: carta = 10% da largura; painel 24 px; TV 26 px; carta da regra 30 px.

                                                                                             4 / 20
 • Bordas: painel 4 px; carta e TV 8 px; carta da regra 10 px.
 • Sombra sempre dura, sem desfoque: 8px 8px 0 preto a 55%. Carta da regra: 20px 24px
    0 magenta.

Posições na tela

 Zona                                                    x, y            Largura × altura

 Topo (modo, mão, contador)                              48, 24          1824 × 72

 Mesa                                                    48, 112         1200 × 880

 Coluna da regra                                         1296, 112       576 × 848

 Rodapé                                                  48, 1020        1500 × 40

 Selo Eldorado (logo oficial, sem alteração)             1616, 984       256 × 72

Movimento (GSAP)

 Gesto                                             Duração               Curva

 Falha de tracking                                 250 ms                linear

 Carta da regra cai                                400 ms                power2.in

 Carta vira                                        300 ms                power2.inOut

 Tremor de tela (12 px, uma vez)                   200 ms                power1.out

 Câmera aproxima do alvo e volta                   600 ms cada           power2.inOut

 Número contando                                   400 ms                power1.out

 Rebobinar na troca de modo                        1.000 ms              linear

Filtro VHS (tecla V)
Valores de partida, ajustados no teste do telão. O texto nunca passa pelo filtro. Padrão: nível
2.

                                                                                            5 / 20
 Nível     Linhas de varredura      Ruído         Separação de cor     Extra

 0         desligado                desligado     0 px                 nenhum

 1         0,10                     0,03          1 px                 nenhum

 2         0,18                     0,06          2 px                 bordas escurecidas

 3         0,28                     0,10          4 px                 tela curvada

Textos da tela (em inglês, escritos por nós)

 Momento               Texto

 Modo                  ● LIVE · ▶ REPLAY 0:12:44 · ◀◀ REW · ❚❚ PAUSE

 Mão                   HAND 0027 · POT 1,240

 Ações                 FOLD · CHECK · CALL 40 · BET 120 · RAISE 300 · ALL IN

 Fim de mão            VERA WINS 1,240 + nome da mão

 Regra                 NEW RULE · VERA · 2 HANDS LEFT · NO RULES ACTIVE

 Carimbo               PUNISH LEADER · RESCUE SHORT · EXPOSE · RAISE STAKES · COOL
                       DOWN

 Dealer                TRACKING… · NO NEW RULE · NO SIGNAL

 Mesa                  VERA IS BACK · NEW TABLE

 Rodapé                MODEL gemma4:12b · CALLS 14 · LATENCY 2.3 s · COST $0.00

Ícones dos 8 efeitos
SVG em caixa 100×100, sem preenchimento, traço 7, pontas redondas. Âmbar na coluna, --
ink sobre a carta âmbar.

                                                                                            6 / 20
 <!-- OPEN_HAND · PLAYS OPEN -->
 <path d="M8 50Q50 10 92 50Q50 90 8 50Z"/><circle cx="50" cy="50" r="13"/>
 <!-- THIRD_CARD · EXTRA CARD -->
 <rect x="16" y="20" width="44" height="62" rx="6"/><path d="M76 34V66M60
 50H92"/>
 <!-- DEAD_SUIT · DEAD SUIT -->
 <path d="M50 10C90 45 96 66 70 70L50 62L30 70C4 66 10 45 50 10ZM50 62V90"/>
 <path d="M12 12L88 88"/>
 <!-- UPSIDE_DOWN · LOWEST WINS -->
 <path d="M50 10V84M22 58L50 86L78 58"/>
 <!-- SMALL_IS_BIG · PAIRS BEAT FLUSHES -->
 <rect x="12" y="24" width="34" height="52" rx="5"/><rect x="54" y="24"
 width="34" height="52" rx="5"/><path d="M30 8L50 2L70 8"/>
 <!-- BET_LID · BET LIMIT -->
 <path d="M14 26H86"/><path d="M50 88V42M32 58L50 40L68 58"/>
 <!-- TABLE_TAX · TAX -->
 <circle cx="50" cy="50" r="38"/><path d="M34 66L66 34"/><circle cx="37"
 cy="38" r="6"/><circle cx="63" cy="62" r="6"/>
 <!-- BOUNTY · WANTED -->
 <circle cx="50" cy="50" r="30"/><circle cx="50" cy="50" r="8"/><path d="M50
 4V28M50 72V96M4 50H28M72 50H96"/>

Arquivo de tokens (copiar para poker/web/ui/tokens.css)

 :root{
   --ink:#12101A; --shell:#241F36; --paper:#EFE9DA; --muted:#B8B2CC;
   --amber:#FFC247; --magenta:#FF3D81; --cyan:#2EE6D6; --rec:#FF4B3E;
   --suit-red:#D4164F; --felt-in:#3D3164; --felt-out:#1A1628;
   --void:#07060B; --screen:#08070C; --wood:#8A4B2A; --wine:#6E1F3C;
   --metal:#4A4560; --ok:#3CCB5A;
   --npc-vera:#9B8CFF; --npc-otto:#3CCB5A; --npc-nina:#FF8A3D;
   --npc-bruno:#EFE9DA; --npc-iris:#5B8CFF;
   --font-title:'Rubik Mono One',sans-serif;
   --font-osd:'VT323',monospace;
   --font-body:'Space Grotesk',sans-serif;
   --s1:4px; --s2:8px; --s3:16px; --s4:24px; --s5:32px; --s6:48px; --s7:64px;
 --s8:96px;
   --radius-panel:24px; --radius-tv:26px; --radius-rule:30px;
   --shadow:8px 8px 0 rgba(0,0,0,.55);
   --shadow-rule:20px 24px 0 var(--magenta);
 }

                                                                                7 / 20
Som e arquivos
 • Som é opcional e é o primeiro corte. Se entrar: três sons próprios (clique de fita, queda
   da carta, chiado), sem música.
 • Cartas, fichas, TVs e Dealer são desenho próprio. Nada baixado de jogo, marca ou série.
 • O logo oficial da Eldorado precisa ser entregue pelo Richard à Sofia até 30/12. Ninguém
   redesenha o logo.

Sistema de regras
O motor mede a mesa, o Dealer escolhe e combina, o motor confere e aplica. O Dealer
nunca escreve regra livre.

Gramática
regra = gatilho + alvo + efeito + duração

 Peça                                Opções

 Gatilho (quando passa a valer)       NEXT_HAND , ON_FLOP , ON_TURN , ON_SHOWDOWN

 Alvo                                 CHIP_LEADER , SHORT_STACK , LAST_AGGRESSOR ,
                                      TOP_BLUFFER , TOP_FOLDER , ALL

 Efeito                              um dos 8 abaixo

 Duração                             1, 2 ou 3 mãos

Os 8 efeitos

 Efeito            Na tela          O que muda no motor        Alvo         Gatilhos
                                                               permitido    permitidos

 OPEN_HAND         PLAYS OPEN       Cartas do alvo viradas     um jogador   todos menos
                                    para todos; NPCs usam a                 showdown
                                    informação

 THIRD_CARD        EXTRA CARD       Alvo recebe 3ª carta;      um jogador   NEXT_HAND ,
                                    melhores 5 de 8                         ON_FLOP

 DEAD_SUIT         DEAD SUIT        Um naipe deixa de contar   ALL          todos
                                    na avaliação

 UPSIDE_DOWN       LOWEST           A pior mão leva o pote     ALL          NEXT_HAND ,
                   WINS                                                     ON_FLOP

                                                                                          8 / 20
 Efeito           Na tela          O que muda no motor         Alvo         Gatilhos
                                                               permitido    permitidos

  SMALL_IS_BIG    PAIRS BEAT       Par e dois pares sobem      ALL           NEXT_HAND ,
                  FLUSHES          acima de flush                            ON_FLOP

  BET_LID         BET LIMIT        Alvo só aposta até          um jogador   todos menos
                                   metade do pote                           showdown

  TABLE_TAX       TAX              Alvo paga 2 big blinds ao   um jogador    NEXT_HAND ,
                                   pote                                      ON_FLOP

  BOUNTY          WANTED           Quem vencer o alvo na       um jogador   todos
                                   mão leva 3 big blinds
                                   dele

Invariantes (o validador rejeita a regra que quebrar)
 1. A soma de fichas nunca muda e nenhum stack fica negativo.
 2. Todo jogador ativo tem ao menos uma ação legal (check, call, fold ou all-in).
 3. Regra só entra entre streets, nunca no meio de uma rodada de apostas.
 4. No máximo 2 regras ativas. UPSIDE_DOWN e SMALL_IS_BIG não coexistem.
 5. Pagamento de TAX e WANTED é limitado ao stack do alvo.
 6. O mesmo efeito não se repete em mãos seguidas.

Papel do Dealer (a IA)
Entrada: sinais medidos pelo motor (domínio de fichas, taxa de blefe revelada, sequência de
folds, tamanho do pote, stack curto, mãos sem showdown), as 6 últimas regras e o catálogo
legal naquele momento. Saída:

 {
   "signals": ["LEADER_DOMINANCE", "BLUFF_STREAK"],
   "intent": "EXPOSE",
   "rule": {"trigger": "ON_FLOP", "target": "TOP_BLUFFER", "effect":
 "OPEN_HAND", "duration": 2}
 }

intent é um de PUNISH_LEADER , RESCUE_SHORT , EXPOSE , RAISE_STAKES , COOL_DOWN ,
ou PASS (sem regra). A tela mostra a intenção como carimbo, o nome da regra de um texto
nosso e o número do sinal (“46% of all chips”) vindo do motor.

Sinais (limites de partida, ajustados no card Y7):

                                                                                           9 / 20
 Sinal                    Quando dispara                           Frase na tela

 LEADER_DOMINANCE         Um jogador tem 40% das fichas ou mais    46% OF ALL CHIPS

 BLUFF_STREAK             2 ou mais blefes revelados do mesmo      3 BLUFFS CAUGHT
                          jogador em 10 mãos

 FOLD_STREAK              5 folds seguidos de um jogador           5 FOLDS IN A ROW

 BIG_POT                  Pote de 40 big blinds ou mais            POT IS 62 BIG BLINDS

 SHORT_STACK              Jogador com 20 big blinds ou menos       ONLY 180 CHIPS LEFT

 NO_SHOWDOWN              5 mãos seguidas sem mostrar cartas       5 HANDS, NO
                                                                   SHOWDOWN

Alvos: CHIP_LEADER tem mais fichas; SHORT_STACK tem menos; LAST_AGGRESSOR fez a
última aposta ou aumento; TOP_BLUFFER teve mais blefes revelados e TOP_FOLDER mais
folds nas últimas 10 mãos; ALL é a mesa toda. Empate: vale o menor número de assento.

Critério “tire a IA”
Em 30 decisões gravadas, comparadas com um Dealer aleatório e um de regras fixas:

 • Nenhum efeito passa de 35% das escolhas.
 • Todo sinal citado existe no estado enviado, e há decisões em que ele escolhe entre 2 ou
    mais sinais concorrentes.
 • O mesmo estado com históricos diferentes produz regras diferentes em pelo menos
    parte dos casos.
 • Richard olha as duas fitas sem rótulo e consegue apontar a do LLM. Se não conseguir,
    revisar sinais e prompt antes de polir.

NPCs com dificuldade realista
Os NPCs jogam por cálculo e personalidade, sem LLM e sem trapaça: só veem cartas que a
regra revelou.

Decisão a cada turno:

 1. Força: no preflop, tabela pela fórmula de Chen; do flop em diante, equity por Monte
    Carlo (500 a 1.000 amostras).
 2. Regras ativas: a simulação usa o mesmo avaliador do jogo. Assim o NPC se adapta
    sozinho a naipe morto ou pior mão vencendo. A tabela de preflop não vale nessas
    regras, então ali também se usa equity.

                                                                                          10 / 20
 3. Pot odds e posição: compara equity com o preço do call.
 4. Leitura dos adversários: frequência de entrada, agressão, fold diante de raise, blefes já
    revelados.
 5. Personalidade e ruído: estratégia mista, para não ser previsível.

 NPC            Perfil                     Como se comporta

 Vera           Sólida e agressiva         Entra pouco, aposta forte

 Otto           Pagador                    Paga muito, aumenta pouco

 Nina           Blefadora                  Entra em muitas mãos e pressiona

 Bruno          Pedra                      Só joga mão boa

 Iris           Adaptativa                 Ajusta pela leitura da mesa

Aceite: em 2.000 mãos sem regras, cada NPC ganha fichas contra um bot aleatório e contra
um bot que sempre paga. Decisão em até 300 ms. As taxas de entrada e agressão dos 5
perfis são visivelmente diferentes. Se faltar tempo, os 5 usam o mesmo perfil com
parâmetros levemente diferentes.

Ciclo da demo: quem quebra volta com stack novo na mão seguinte; a cada 30 mãos a mesa
reinicia.

Stack e arquitetura
Backend em Python decide o jogo, front em Three.js só desenha eventos.

arquitetura do poker

                                                                                          11 / 20
 Camada           Escolha                               Por quê

 Backend          Python 3.12, FastAPI, Uvicorn,        Schemas validam eventos e saída
                  Pydantic v2                           do LLM

 Ferramentas      uv, Ruff, pytest, Hypothesis          Hypothesis testa os invariantes
                                                        com mãos aleatórias

 Motor            Próprio, com avaliador próprio        Regras mudam durante a mão

 LLM              Ollama, gemma4:12b ; desafiante       Cabem com folga e a máquina é
                   qwen3.5:9b                           dividida por 3 demos

 Saída             format com o JSON Schema do          Resposta sempre no formato
 estruturada      Pydantic (docs)

 Front            TypeScript, Vite, Three.js            Cena 3D leve; textos em HTML por
                                                        cima, para ficarem nítidos

 Efeitos VHS      postprocessing: scanline, ruído,      Aplicados sobre a cena 3D
                  glitch, aberração cromática

 Animação         GSAP                                  Timeline para a virada da regra e a
                                                        câmera

 Fontes           VT323, Rubik Mono One, Space          Funcionam offline
                  Grotesk, via Fontsource

PokerKit: permite definir variantes, mas não encontrei suporte a mudar regra no meio da
mão. Fica só como gabarito nos testes do avaliador sem regras.

Modelo: gemma4:12b tem cerca de 8 GB e qwen3.5:9b até 7,6 GB. Escolher pelo teste no
Mac: 30 chamadas, % de JSON válido, latência p95 e variedade. Temperatura em torno de
0,7. Timeout do Dealer: 6 s.

Pastas
 • poker/contract/ : schemas e fitas de exemplo
 • poker/backend/ : engine/ , rules/ , npc/ , dealer/ , server/
 • poker/web/ : scene/ , ui/ , fx/ , replay/ , assets/

Formato das mensagens entre backend e frontend (dia 1)
Cada linha da gravação e cada mensagem ao vivo (WebSocket) têm o mesmo envelope,
mostrado abaixo. Antes de 26/12, Richard confere com o projeto Escritório para os dois
usarem o mesmo formato de gravação e rodapé.

                                                                                          12 / 20
 {"v": 1, "seq": 412, "t": 18250, "type": "rule_announced",
  "payload": {"rule_id": "r12", "effect": "OPEN_HAND", "target_seat": 0,
                "trigger": "ON_FLOP", "duration": 2, "intent": "EXPOSE",
                "evidence": {"signal": "BLUFF_STREAK", "value": 3}}}

Tipos: table_snapshot , hand_started , cards_dealt , action , street ,
 rule_announced , rule_active , rule_expired , pot_awarded , dealer_status
( thinking , ok , timeout , invalid ), metrics .

UI, UX e replay
A plateia precisa entender em 3 segundos o que mudou e quem foi afetado.

Zonas da tela (1920×1080): mesa à esquerda (cerca de 2/3), coluna da regra à direita, OSD
de fita no topo (modo, número da mão, contador), rodapé com métricas e selo da Eldorado
no canto inferior direito.

3D leve: mesa em perspectiva com câmera fixa. Cartas e fichas têm espessura, cada NPC é
uma TV (uma caixa com tela) e a câmera só se move na regra nova, aproximando do alvo.
Sem personagens modelados, física ou câmera livre. Texto, regra e rodapé ficam em camada
plana por cima, fora dos filtros pesados.

Sequência de uma regra nova

 Tempo        O que acontece

 0,0 s        Jogo pausa, falha de tracking atravessa a tela

 0,4 s        Carta da regra cai no centro e vira

 1,0 s        Nome da regra em letras enormes; alvo acende, o resto escurece

 2,0 s        Carimbo da intenção e o número que motivou

 3,5 s        Carta voa para a coluna lateral, com contador de mãos; jogo retoma

                                                                                      13 / 20
Estados que precisam de desenho

 Estado                             Sinal na tela

 Ao vivo                             ● LIVE em vermelho

 Replay                              ▶ REPLAY azul, contador de fita

 Troca de modo                      Rebobinar de 1 s

 Dealer pensando                    Pequeno TRACKING…

 Timeout ou inválido                Chuvisco curto, NO NEW RULE

 Alvo de regra                      Moldura e ícone do efeito no assento

Legibilidade: nome da regra com 96 px ou mais, números com 40 px ou mais, rodapé com
24 px. Filtros VHS têm 3 níveis e uma tecla desliga, para o telão.

Atalhos: R alterna ao vivo e replay, F tela cheia, V nível do VHS, Space pausa.

Replay: o front lê a fita JSONL e respeita o tempo t de cada evento. A fita guarda o jogo
inteiro, não só as decisões do LLM. Se o backend cair, o replay continua funcionando.

O anfitrião (a IA dentro do jogo)
É a IA do jogo em forma física, na cabeceira da mesa. Proposta: The Dealer, busto com
cabeça de TV de madeira, colete vinho e duas luvas soltas. É o único com corpo; os NPCs
continuam como TVs pequenas. Conceitos e telas na página Anfitrião do moodboard.

O rosto vem dos dados: estática enquanto dealer_status é thinking, uma expressão fixa
para cada intent e barras de cor em timeout ou resposta inválida. Ele vira para o jogador
citado nos sinais e bate a carta da regra na mesa. Não fala, não tem balão e não mostra texto
do modelo.

Spec: o que precisa estar verdadeiro

 ID        Requisito                                   Aceite

 RF1       A mesa joga sozinha em ciclo, com 5         1 h sem intervenção
           NPCs

 RF2       O Dealer muda regras usando só o            Saída inválida nunca chega ao motor
           catálogo

 RF3       Os 8 efeitos funcionam e combinam           Um teste por efeito e por combinação
           dentro dos invariantes                      proibida

                                                                                              14 / 20
 ID         Requisito                                Aceite

 RF4        A regra nova é entendida em 3 s          3 pessoas de fora explicam o que mudou

 RF5        Ao vivo e replay trocam por atalho       R troca sem recarregar; replay funciona
                                                     sem backend

 RNF1       Roda 100% local                          Sessão completa com a rede desligada

 RNF2       O modelo não trava a mão                 Ollama desligado: o jogo segue sem regra
                                                     nova

 RNF3       Fluidez no telão                         60 fps em 1920×1080

Parâmetros da partida (proposta)

 • Stack inicial de 2.000, blinds 10/20 fixos, no-limit.
 • Uma ação a cada 1,2 s, para a plateia acompanhar.
 • O Dealer é chamado uma vez ao fim de cada mão, em segundo plano. A regra entra no
      gatilho da mão seguinte. Com 2 regras ativas, não é chamado.
 • DEAD_SUIT: o motor sorteia o naipe com a semente da sessão e grava na fita.
 • Cartas dos NPCs aparecem viradas para baixo na tela até o showdown ou uma regra
      revelar.

                                                                                            15 / 20
Payload de cada evento

 type                            payload

 table_snapshot                  seats (seat, name, stack), button, active_rules

 hand_started                    hand, button, blinds, seed

 cards_dealt                     seat ou board, cards, visible

 action                          seat, kind, amount, stack, pot

 street                          name, board

 rule_announced                  rule_id, effect, trigger, target_seat (nulo se ALL), duration,
                                 intent, evidence, suit (só DEAD_SUIT)

 rule_active / rule_expired      rule_id, hands_left

 pot_awarded                     winners (seat, amount), hand_name

 dealer_status                   status, intent e focus_seat quando houver

 metrics                         model, calls, latency_ms, cost

Decisões de implementação

Propostas que fecham casos que a spec deixava em aberto. Podem ser revistas até 26/12;
depois só com aviso na daily.

 • Assentos: 0 Vera, 1 Otto, 2 Nina, 3 Bruno, 4 Iris.
 • Cartas nas mensagens: dois caracteres, valor e naipe ( As , Td , 7h , 2c ).
 • Ações: fold , check , call , bet , raise , all_in . amount é o que a ação colocou
   no pote; stack e pot são os valores depois da ação.
 • Tempo: t em milissegundos desde o início da sessão. seq começa em 0 e só cresce.
 • PASS: o Dealer responde com rule nulo.
 • SMALL_IS_BIG: straight flush, quadra, full house, dois pares, par, flush, sequência,
   trinca, carta alta.
 • UPSIDE_DOWN: cada jogador monta a melhor mão normal; a menor entre elas vence,
   em cada pote.
 • DEAD_SUIT: as cartas do naipe morto são ignoradas por inteiro; com menos de 5 cartas
   vivas, avalia o que sobrar.
 • BET_LID: bet, ou o valor acima do call em um raise, limitado a metade do pote. Se o
   aumento mínimo passar do limite, o alvo não pode aumentar.

                                                                                                  16 / 20
 • TABLE_TAX: cobrada quando o gatilho dispara, só se o alvo estiver na mão; vai para o
      pote principal.
 • BOUNTY: paga quando o alvo perde no showdown um pote que disputou; dividida entre
      os vencedores desse pote. Fold não paga.
 • Servidor: WebSocket em ws://localhost:8000/ws ; gravações em poker/replays/ ,
      exemplos em poker/contract/ .

Definição de pronto

Vale para todo cartão: roda na branch principal, tem o critério de aceite verificado, passa no
Ruff e nos testes e é mostrado na daily. O README sobe o demo com um comando.

Tasks
Sofia cuida de design, mesa, animação e replay. Yohas cuida de motor, regras, NPCs, Dealer
e servidor. Os dois combinam o formato das mensagens no primeiro dia e depois trabalham
sem esperar um pelo outro. A explicação passo a passo de cada task está no cartão do
Trello. As datas valem se os dois confirmarem 26-30/12 e 02-03/01.

Sofia

 ID       Data     Tarefa                              Pronto quando                  Depende

 S1       26/12    Estudar o visual, colocar cores,    Richard aprova a imagem na
                   fontes e medidas oficiais no        daily de 27
                   código e fazer a imagem-guia
                   da mesa

 S2       26/12    Criar o projeto do front e          Eventos aparecem em ordem      Y1
                   mostrar os eventos de uma           na tela
                   gravação de exemplo

 S3       27/12    Baralho, verso, fichas e 8 ícones   Legíveis a 5 m em tela cheia   S1
                   de efeito, todos originais

 S4       27/12    Montar a mesa 3D: 5 TVs dos         Dá para acompanhar uma mão     S2, Y10
                   NPCs, cartas comuns, pote e         inteira
                   câmera

 S5       28/12    Animação da regra nova: carta       Sequência de 3,5 s roda com    S3, S4
                   cai, vira, destaca o alvo e vai     os 8 efeitos
                   para a coluna

                                                                                               17 / 20
 ID     Data    Tarefa                              Pronto quando                     Depende

 S10    28/12   Dealer: personagem 3D, 9            Muda de expressão a cada          Y10, S1
                expressões na tela e luvas          situação da gravação de
                batendo a carta                     exemplo

 S6     29/12   Ligar o front no jogo ao vivo e     10 min de jogo ao vivo sem erro   Y7
                tratar falhas

 S7     29/12   Filtro VHS com os níveis da         60 fps no Mac e texto legível     S4
                tecla V

 S8     30/12   Replay, atalhos, textos do topo     R troca de modo sem               Y8
                e rodapé                            recarregar

 S9     02/01   Acabamento, teste no telão e        Checklist de legibilidade         S8
                selo Eldorado                       aprovado

Yohas

 ID     Data     Tarefa                              Pronto quando                    Depende

 Y1     26/12    Escrever o formato das              A Sofia consegue abrir a
                 mensagens em código e 2             gravação
                 gravações de exemplo à mão

 Y2     26/12    Testar os 2 modelos de IA no        30 chamadas com acertos e
                 Mac com uma mesa de mentira         tempo anotados

 Y10    26/12    Base 3D: cena, câmera, luz,         Carta vira em 3D a 60 fps no
                 mesa e virada de carta,             Mac
                 entregue para a Sofia

 Y3     26-      Motor: blinds, apostas, all-in,     10.000 mãos aleatórias sem       Y1
        27/12    potes paralelos e showdown          erro de regra

 Y4     27/12    Quem ganha a mão, inclusive         Bate com o PokerKit sem          Y3
                 com regras especiais                regras; testes por efeito

 Y5     28/12    Os 8 efeitos e o conferidor de      Cada efeito tem teste;           Y4
                 regras                              combinações proibidas são
                                                     recusadas

 Y6     28/12    NPCs: cálculo de chance e 5         Ganham de jogadores que          Y4
                 personalidades                      jogam sem pensar

 Y7     29/12    Ligar a IA de verdade (Dealer) e    O jogo roda sozinho com o        Y5, Y6
                 o servidor                          Ollama

                                                                                               18 / 20
 ID      Data      Tarefa                             Pronto quando                    Depende

 Y8      30/12     Salvar a partida em arquivo e      Uma sessão de 30 min salva       Y7
                   medir a IA para o rodapé           roda no front

 Y9      02/01     Ajustar NPCs e variar as           Critério “tire a IA” cumprido,   Y8
                   escolhas do Dealer; rodar 1 h      sem queda

03/01, os dois: teste geral no telão, salvar a gravação oficial (o plano B do replay) e parar de
mexer. Depois disso, só correção de falha.

Tasks de todos

 Data     Tarefa                                         Pronto quando

 23/12    Reunião de início: confirmar dias e horas      Sofia e Yohas confirmam a agenda

 26/12    Combinar o formato das mensagens entre         No fim do dia o formato não muda mais
          backend e front

 30/12    Decidir o que fica e o que sai                 Lista do que foi cortado

 03/01    Teste geral, salvar a gravação oficial e       Demo rodou inteira no telão e há um
          parar de mexer                                 replay salvo

Os 43 cartões estão no quadro House Rules.

Daily e mentoria
Daily de 15 minutos às 09:30 (Porto Alegre), com Sofia, Yohas e Richard, em todo dia de
construção: 26, 27, 28, 29 e 30/12, 02 e 03/01. Sugestão de kickoff em 23/12 no mesmo
horário. 26, 27/12 e 02, 03/01 caem em fim de semana e precisam do ok dos dois.

Roteiro: 2 min mostrando o que roda hoje, depois cada um diz o que fez, o que fará e o que
trava. Discussão longa fica para depois.

 Checkpoint      Richard revisa                          Sinal de alerta

 26/12           Formato das mensagens e teste dos       Formato ainda mudando no fim do dia
                 modelos

 28/12           Regras funcionando em teste; carta      Motor sem potes paralelos ou front
                 virando na tela                         sem mão completa

 29/12           Primeira mão ao vivo de ponta a ponta   Backend e front não se conectaram

                                                                                               19 / 20
 Checkpoint    Richard revisa                          Sinal de alerta

 30/12         O que fica e o que sai                  Replay não funciona

 02/01         Leitura no telão e replay salvo         Plateia de teste não entende a regra
                                                       em 3 s

O que cortar, nesta ordem
 1. Som
 2. Animação de fichas
 3. Gestos do anfitrião (ficam só as telas)
 4. Perfis distintos dos NPCs
 5. Duas regras ativas ao mesmo tempo
 6. Níveis do VHS (fica um só)

Os 8 efeitos, os 5 NPCs e o replay não são cortados.

Riscos
 • 3D: se a mesa 3D não estiver tocando uma mão completa na daily de 28/12, a câmera
    fica parada de vez e as animações são simplificadas.
 • Motor: se Y3 não fechar em 27/12, Richard ajuda a simplificar side pots e Sofia segue
    com gravações de exemplo escritas à mão.
 • Um modelo para três demos: testar as três juntas antes de 02/01.
 • Dealer repetitivo: medir variedade já em 29/12.

Em aberto
    Disponibilidade e horas por dia de Sofia e Yohas
    Envelope de replay e rodapé alinhados com o Escritório
    Resolução do telão

                                                                                              20 / 20
