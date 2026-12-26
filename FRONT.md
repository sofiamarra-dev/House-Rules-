# House Rules: o que já existe no front

Para o Leonardo. Situação em 26/12/2026.

O front novo está em `poker/web/`. Ele mostra a mesa de poker em 3D com 3 NPCs (Otto, Nina e Iris) e o jogador (YOU), o Dealer ilustrado na cabeceira, e toca sozinho uma partida gravada, do começo ao fim e em ciclo. Ainda não está ligado a um backend real: a partida é um exemplo que nós montamos, sem IA jogando.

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
| `V` | Muda o nível do filtro VHS (0 a 3) |
| `F` | Tela cheia |
| `Space` | Pausa |
| Clique nas suas cartas | Levanta e mostra; voltam viradas em 3 s ou num segundo clique |

Para ir direto a um momento da gravação, ponha o tempo em milissegundos no endereço. Exemplos: `?t=31000` (regra nova com alvo), `?t=173000` (o Dealer não responde a tempo) e `?t=349000` (regra para a mesa toda).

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
- **Mesa 3D:** borda acolchoada, sombras dos personagens no tampo, cartas com espessura, fichas, pote e câmera fixa.
- **Cenário:** cortina de palco atrás da mesa, por padrão. Há mais dois em teste, escolhidos no endereço: `?bg=city` (cidade de madrugada) e `?bg=tvs` (parede de TVs). O cenário some durante a regra nova.
- **NPCs ilustrados:** cada um com corpo, roupa e 5 expressões (`ui/npc-art.ts`).
- **Dealer ilustrado:** o desenho da Sofia refeito em SVG, com uma expressão para cada uma das 8 regras, além de repouso, estática, barras de cor e sem sinal. Vira para o lado do jogador citado e bate a carta.
- **Jogador simulado:** FOLD, CHECK/CALL, BET/RAISE e ALL IN acendem na vez dele, mas ainda não são clicáveis: as jogadas vêm da gravação. Só dá para clicar nas cartas.
- **Regra nova:** sequência de 3,5 s. A carta cai e vira, o alvo acende, a câmera se aproxima e a carta vai para o canto direito. Os 8 efeitos têm nome e ícone.
- **Filtro VHS:** níveis 0 a 3. Os textos ficam fora do filtro.
- **Replay:** lê o arquivo de gravação e recomeça no fim, sem backend.
- **Textos:** topo, cartões de regras e rodapé com modelo, chamadas, latência e custo.
- **Ao vivo:** conecta em `ws://localhost:8000/ws`, ignora mensagem fora do formato e tenta de novo se a conexão cair. Só foi testado com um servidor simulado.

## O que falta

- Ligar no backend de verdade e deixar 10 minutos sem erro.
- Medir os 60 fps no MacBook. Até agora só rodou em um navegador de teste sem placa de vídeo, que não serve para medir isso.
- Testar a leitura no telão, a 5 metros.
- Colocar o logo oficial da Eldorado, que ainda não recebemos. O espaço dele está vazio.
- Tornar o jogador jogável: depende do motor e de uma mensagem do front para o backend, que não existe no formato atual.
- Escolher o cenário definitivo e apagar os outros dois.
- Aprovar com o Richard o que não está no dossiê: 3 NPCs + jogador, mesa sem painéis laterais, frase fixa, carta CHAOS e cenário.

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

## Onde fica cada coisa

| Caminho | O que tem |
|---|---|
| `poker/web/main.ts` | Liga tudo: fila de eventos, modos e teclas |
| `poker/web/replay/events.ts` | Formato das mensagens |
| `poker/web/replay/table-state.ts` | Transforma cada mensagem no estado da mesa |
| `poker/web/replay/sources.ts` | Leitura da gravação e conexão ao vivo |
| `poker/web/scene/` | Mesa, cartas, NPCs e cenário (`backdrop.ts`) |
| `poker/web/fx/vhs.ts` | Filtro VHS |
| `poker/web/ui/` | Textos, cores, desenhos dos NPCs e do Dealer, sequência da regra nova |
| `poker/web/tools/make-tape.ts` | Gera a gravação de exemplo (`npm run tape`) |
| `poker/contract/example-front.jsonl` | Gravação de exemplo: 12 mãos, cerca de 7 minutos |

Antes de enviar uma mudança, rode `npm test` e `npm run build`. As regras de visual e de jogo estão no `CLAUDE.md`, na raiz.
