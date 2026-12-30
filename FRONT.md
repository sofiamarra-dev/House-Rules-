# House Rules: o que já existe no front

Para o Leonardo. Situação em 29/12/2026.

O front novo está em `poker/web/`. Ele mostra a mesa de poker em 3D com 3 NPCs (Otto, Nina e Iris) e o jogador (YOU), o Dealer na cabeceira, e toca sozinho uma partida gravada, do começo ao fim e em ciclo. Ainda não está ligado a um backend real: a partida é um exemplo que nós montamos, sem IA jogando.

## Como rodar

Precisa do Node instalado (testado com o 26).

```
cd poker/web
npm install
npm run dev
```

Abra o endereço que aparecer no terminal. Depois do `npm install`, não precisa de internet.

| Tecla | O que faz |
|---|---|
| `R` | Alterna entre replay e ao vivo |
| `V` | Muda o nível do filtro VHS (0 a 3) e guarda o escolhido no navegador |
| `H` ou o botão `HOW TO PLAY` | Abre e fecha a lista das mãos |
| `F` | Tela cheia |
| `Space` | Pausa |
| Mouse ou clique numa pilha de fichas | As fichas ondulam ou saltam |
| Mouse numa carta da mesa | A carta levanta, inclina e flutua |
| Clique nas suas cartas | Levanta e mostra; voltam viradas em 3 s ou num segundo clique |

Para ir direto a um momento da gravação, ponha o tempo em milissegundos no endereço. Exemplos: `?t=73000` (roleta e regra nova com alvo), `?t=11500` (vez do jogador), `?t=386000` (o Dealer não responde a tempo) `?t=788500` (regra para a mesa toda), `?t=784500` (escapa) e `?t=70000&audience=0` (sai do ar). O `audience` força a audiência inicial, só para teste.

## O que mudou em relação à primeira versão

A primeira versão era um jogo 2D em que uma pessoa enfrentava um rival por vez. Era só um protótipo e já saiu do repositório. O dossiê pede outra coisa: uma demo em 3D que joga sozinha enquanto o público assiste.

| | Protótipo antigo | Front novo (`poker/web/`) |
|---|---|---|
| Linguagem | JavaScript puro | TypeScript com Vite |
| Mesa | Imagens 2D | Three.js |
| Animação | CSS | GSAP |
| Efeito de fita | CSS | postprocessing |
| Fontes | Arquivos soltos | Fontsource |
| Quem decide o jogo | O próprio navegador | Ninguém no front: ele só desenha as mensagens que recebe |

Do protótipo veio a lógica de comparar mãos, usada só para montar a gravação. O HAND SWAP ficou de fora. A carta Caos voltou só como visual: fica na mão do Dealer e é o verso da carta da regra nova.

## O que está pronto

- **Mesa na largura toda:** o Dealer na cabeceira, as fichas de cada NPC escritas junto da pilha, as do jogador numa barra no topo (com a fatia dele do total) e as regras ativas em cartões no canto direito.
- **Largura adaptável:** em janela mais larga que 16:9, o quadro e a mesa se alargam, sem faixas vazias dos lados (até 2,4:1). Cartas, textos e personagens não mudam de tamanho.
- **Mesa 3D:** borda acolchoada, metade da frente mais funda (as cartas do jogador ficam longe das da mesa e o quadro fica cheio até perto do rodapé), sombras dos personagens no tampo, cartas com espessura, fichas, pote e câmera fixa.
- **Cenário:** um cassino visto numa TV de tubo, com letreiros de naipes, caça-níqueis e luzes que piscam. Some durante a regra nova.
- **Fichas animadas** (`scene/chips.ts`): voam da pilha ao pote nas apostas e do pote a quem ganha. O pote é um montinho de colunas retas e encostadas, cada uma na cor de quem apostou. Com o mouse em cima, a pilha ondula; com um clique, as fichas saltam e voltam.
- **NPCs presos em TVs de tubo** (`scene/npc-tv.ts`): cada um é uma pessoa dentro de uma TV oca, com as mãos no vidro, nos tons da cor dele, e 5 reações (`ui/npc-art.ts`). Respiram, piscam e batem no vidro.
- **Dealer em 3D** (`scene/dealer.ts`): o desenho da Sofia com volume e braços articulados, com uma expressão para cada uma das 8 regras, além de repouso, estática, barras de cor e sem sinal. Vira a cabeça para quem tem a vez de jogar e, no fim da mão, para o jogador citado; bate a carta, distribui as cartas com o braço livre e surta de um jeito em cada regra (`freak`), quando ela chega e a cada rua. A carta CHAOS balança na mão e, entre pausas, ele faz truques com ela (`juggle`).
- **Jogador simulado:** na vez dele, sobe um videocassete (`ui/vcr.ts`) com as teclas FOLD, CHECK/CALL, BET/RAISE e ALL IN e 15 s correndo no visor; as cartas ganham contorno. As teclas ainda não são clicáveis: as jogadas vêm da gravação e saem em 4 s. Só dá para clicar nas cartas, nas fichas e na ajuda.
- **Ajuda** (`ui/help.ts`): lista das mãos ao lado da mesa, que encolhe para dar lugar. Muda de ordem com as regras do Dealer e fecha sozinha em 20 s ou quando chega uma regra nova.
- **Audiência** (`replay/audience.ts`, em teste): sobe com jogadas ousadas e desce com check e fold. O nível aparece no centro da barra do topo (`ui/audience-sign.ts`), e o cassino brilha e pisca junto. Com 100%, a cena da fuga (`scene/escape-tv.ts`, `ui/escape-show.ts`): a TV cai na frente da mesa, o jogador a quebra e sai, e a gravação espera. Com 0%, `OFF THE AIR`. A conta é só do front; se virar regra oficial do jogo, deve passar para o motor (conversar com o Yohas).
- **Partida de 10 mãos:** o topo mostra `HAND 7/10`, calculado do número da mão, e a audiência volta a 50% a cada partida. A mesa com stacks novos depende do motor (Yohas); a gravação provisória não reinicia os stacks na mão 21.
- **Roleta das regras** (`scene/wheel.ts`): o Dealer a gira enquanto a IA pensa e a trava com a mão na regra escolhida. Não há sorteio: ela só mostra o que veio na mensagem. Sem regra nova, apaga. Cada fatia é uma TV de tubo com o símbolo da regra em imagem de fita.
- **Regra nova:** sequência de 4,5 s, contando a parada da roleta. A carta cai e vira, o alvo acende, a câmera se aproxima e a carta vai para o canto direito. Os 8 efeitos têm nome e ícone (`ui/icons.ts`), que mostra a regra com cartas e fichas.
- **Animações do Dealer:** cada regra tem um surto que dá a dica do que ela faz, uma vez, quando é escolhida. Com a audiência em 80% ou mais, ele fica biruta.
- **Cobrança da TAX:** o Dealer aponta para quem paga, as fichas saem da pilha para o pote e aparece `TAX 40` junto do nome. A taxa vai para o pote, nunca para o Dealer.
- **Filtro VHS:** níveis 0 a 3. Os textos ficam fora do filtro.
- **Replay:** lê o arquivo de gravação e recomeça no fim, sem backend.
- **Textos:** topo, cartões de regras e rodapé com modelo, chamadas, latência e custo.
- **Ao vivo:** conecta em `ws://localhost:8000/ws`, ignora mensagem fora do formato e tenta de novo se a conexão cair. Só foi testado com um servidor simulado.

## O que falta

- Ligar no backend de verdade e deixar 10 minutos sem erro.
- Medir os 60 fps no MacBook. Até agora só rodou em um navegador de teste sem placa de vídeo, que não serve para medir isso.
- Testar a leitura no telão, a 5 metros.
- Colocar o logo oficial da Eldorado, que ainda não recebemos. O espaço dele está vazio.
- Tornar o jogador jogável: depende do motor e de uma mensagem do front para o backend, que não existe no formato atual. O motor também precisa contar os 15 s e, se o tempo acabar, dar CHECK, ou FOLD se houver aposta a pagar.
- Aprovar com o Richard o que não está no dossiê: 3 NPCs + jogador, mesa sem painéis laterais, frase fixa, carta CHAOS, cenário, lista das mãos, tempo de 15 s para jogar, roleta das regras e audiência com os dois finais.
- Mostrar a regra nova a 3 pessoas de fora e perguntar se a roleta parece sorteio. Ela não pode parecer: quem escolhe é a IA.

Os números do rodapé no replay (modelo, latência) também são de exemplo, não medições.

## O que precisa ser combinado com o backend

O dossiê deixa estes pontos em aberto. O front já assume uma resposta para cada um; se o backend fizer diferente, é preciso ajustar. O formato fecha em 26/12.

1. **TAX e WANTED:** nenhum evento informa a cobrança. O front espera um `table_snapshot` logo depois, com as fichas novas.
2. **Cartas da mesa:** o front usa a lista completa que vem em `street` e ignora `cards_dealt` com `board`.
3. **Fim da mão:** para revelar as cartas, o front espera `cards_dealt` de novo, com `visible: true`.
4. **EXTRA CARD:** o `cards_dealt` do alvo deve trazer as 3 cartas, não só a nova.
5. **`active_rules`:** cada item precisa ter os mesmos campos de `rule_announced`, mais `hands_left`.
6. **Assentos:** o front espera exatamente 4, nesta ordem: 0 `You`, 1 `Otto`, 2 `Nina`, 3 `Iris`.
7. **Cartas do jogador:** o front mostra as do assento 0 a partir do `cards_dealt` com `visible: false`, que já traz as cartas.
8. **DEAD SUIT:** a lista oficial de textos não diz como mostrar qual naipe morreu. Hoje as cartas desse naipe só ficam escuras.
9. **PAIRS BEAT FLUSHES:** par passa a valer mais que trinca. O avaliador que monta a gravação deixa quem tem trinca contar como par e subir; o motor precisa decidir se é assim.
10. **Pote por jogador:** o front soma os blinds, o `amount` de cada ação e o que sumir de um stack num `table_snapshot` no meio da mão (TAX).
11. **Ritmo dos NPCs:** a gravação dá de 3 a 6 s entre as ações deles, para o videocassete não subir toda hora. No jogo ao vivo quem espera é o motor: ele precisa seguir os tempos do `CLAUDE.md` antes de mandar cada ação.

## Onde fica cada coisa

| Caminho | O que tem |
|---|---|
| `poker/web/main.ts` | Liga tudo: fila de eventos, modos e teclas |
| `poker/web/replay/events.ts` | Formato das mensagens |
| `poker/web/replay/table-state.ts` | Transforma cada mensagem no estado da mesa |
| `poker/web/replay/sources.ts` | Leitura da gravação e conexão ao vivo |
| `poker/web/scene/` | Mesa, cartas, fichas, Dealer, NPCs e cenário (`backdrop.ts`) |
| `poker/web/fx/vhs.ts` | Filtro VHS |
| `poker/web/ui/` | Textos, cores, rostos dos NPCs e do Dealer, sequência da regra nova |
| `poker/web/tools/make-tape.ts` | Gera a gravação de exemplo (`npm run tape`) |
| `poker/contract/example-front.jsonl` | Gravação de exemplo: 12 mãos, cerca de 9 minutos |

Antes de enviar uma mudança, rode `npm test` e `npm run build`. As regras de visual e de jogo estão no `CLAUDE.md`, na raiz.
