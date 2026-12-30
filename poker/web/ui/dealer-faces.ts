import type { Effect } from '../replay/events.ts';

// O rosto do Dealer no PLAYS OPEN (pedido da Sofia, 29/12): a tela apaga e um olho gigante aparece no escuro, só com a luz ciano do tubo. Centro em 0,0; área visível ±35,5 × ±26.
// `wide` é o segundo quadro: por um instante as pálpebras abrem e a pupila fecha. Os números "sorteados" são fixos, para o desenho nunca mudar.
const dice = (n: number) => { const x = Math.sin(n * 91.7 + 4.3) * 43758.5; return x - Math.floor(x); }, f = (n: number) => n.toFixed(2);
const quad = (a: number, b: number, c: number, t: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c;
const path = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`, VOID = 'var(--void)';
const line = (d: string, w = .7, color = 'var(--cyan)', o = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
const at = (x: number, y: number, s: string, turn = 0, size = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${s}</g>`;
const glow = (s: string) => `<g filter="url(#blur)" opacity=".95">${s}</g>${s}`;

const veins = (n: number, r: number, seed: number, reach = .5) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2 + dice(seed + i) * .5, b = a + (dice(seed + i * 5) - .5) * .5, c = Math.cos, s = Math.sin, m = r * (1 - reach * .5), k = r * (1 - reach * (.6 + dice(seed + i * 9) * .5)); return `M${f(c(a) * r)} ${f(s(a) * r)}L${f(c(b) * m)} ${f(s(b) * m)}L${f(c(a) * k)} ${f(s(a) * k)}M${f(c(b) * m)} ${f(s(b) * m)}L${f(c(b + .3) * m * .86)} ${f(s(b + .3) * m * .86)}`; }).join('');
const pupil = (slit: number, h = 6.4) => path(`M0 ${-h}Q${slit} 0 0 ${h}Q${-slit} 0 0 ${-h}Z`, VOID);
/** Globo ocular inteiro: veias, íris raiada e pupila. */
const ball = (r: number, slit: number, seed: number, look = 0) => `${glow(`<circle r="${r}" fill="url(#ball)"/>`)}${line(veins(11, r * .97, seed), r * .035, 'var(--void)', .75)}<g transform="translate(${look} 0)"><circle r="${r * .56}" fill="${VOID}"/><circle r="${r * .5}" fill="var(--cyan)"/>${line(Array.from({ length: 22 }, (_, i) => { const a = i / 22 * Math.PI * 2; return `M${f(Math.cos(a) * r * .5)} ${f(Math.sin(a) * r * .5)}L${f(Math.cos(a) * r * (.24 + .14 * dice(i)))} ${f(Math.sin(a) * r * (.24 + .14 * dice(i)))}`; }).join(''), r * .035, VOID, .8)}${pupil(slit, r * .47)}</g><circle cx="${-r * .34}" cy="${-r * .4}" r="${r * .11}" fill="var(--paper)"/>`;
// PLAYS OPEN: um olho gigante que ocupa a tela, com pálpebras de dentes; em volta, outros se abrem
const eye = (w: boolean) => `${[[-29, -19, 4, 12], [29.5, -17, 5, -20], [-30, 18, 5, -15], [30, 19, 3.6, 25], [-15.5, 22.6, 2.4, 0], [17, -22.6, 2.6, 0]].map(([x, y, r, turn], i) => at(x, y, `<g transform="scale(1 ${w ? .15 : .72})">${ball(r, r * .22, i * 9)}</g>`, turn)).join('')}
    <clipPath id="lids"><path d="M-31 1Q0 ${w ? -43 : -34} 31 1Q0 ${w ? 45 : 36} -31 1Z"/></clipPath><g clip-path="url(#lids)">${path('M-40 -30H40V30H-40Z', VOID)}<ellipse rx="33" ry="24" fill="url(#white)"/>${line(veins(16, 31, 60, .75), .6, VOID, .7)}${ball(20.5, w ? 2 : 7, 3)}</g>${glow(line(`M-31 1Q0 ${w ? -43 : -34} 31 1Q0 ${w ? 45 : 36} -31 1Z`, 1.3))}
    ${Array.from({ length: 13 }, (_, i) => { const t = (i + 1) / 14, x = quad(-31, 0, 31, t), a = quad(1, w ? -43 : -34, 1, t), b = quad(1, w ? 45 : 36, 1, t), l = (3 + 3.4 * dice(i)) * Math.sin(t * Math.PI); return path(`M${f(x - 1.9)} ${f(a - .3)}L${f(x + (dice(i + 9) - .5) * 2)} ${f(a + l)}L${f(x + 1.9)} ${f(a - .3)}Z`, 'url(#fang)', `stroke="${VOID}" stroke-width=".5"`) + path(`M${f(x - 1.7)} ${f(b + .3)}L${f(x)} ${f(b - l * .8)}L${f(x + 1.7)} ${f(b + .3)}Z`, 'url(#fang2)', `stroke="${VOID}" stroke-width=".5"`); }).join('')}`;
// ---- As outras sete regras: os rostos chapados de antes, agora acesos no escuro (pedido da Sofia, 29/12).
// Só ciano e creme sobre o preto; o traço engrossa no meio e afina nas pontas, como pincel.
const CYAN = 'var(--cyan)', PAPER = 'var(--paper)';
const flip = (s: string) => `<g transform="scale(-1 1)">${s}</g>`, both = (s: string) => s + flip(s);
/** Pincelada de (x1,y1) a (x2,y2), curvada por (cx,cy), com `w` de espessura no meio. */
const brush = (x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, w: number, color = CYAN) => { const l = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / l * w, ny = (x2 - x1) / l * w; return path(`M${f(x1)} ${f(y1)}Q${f(cx + nx)} ${f(cy + ny)} ${f(x2)} ${f(y2)}Q${f(cx - nx)} ${f(cy - ny)} ${f(x1)} ${f(y1)}Z`, color); };
/** Olho mau, o esquerdo: sobrancelha solta, pupila em fenda e uma olheira. */
const evil = (slit: number, bag = true) => glow(path('M-31.5 -17Q-19 -14.5 -4.5 -4.5Q-7 4 -16 4.6Q-28.5 4 -31.5 -17Z', CYAN)) + at(-17, -4.6, path(`M0 -7Q${slit} 0 0 7.4Q${-slit} 0 0 -7Z`, VOID), -6) + `<circle cx="-22.5" cy="-7.6" r="1.3" fill="${PAPER}"/>` + brush(-34.5, -22.5, -18, -21, -2.5, -8, 1.7) + (bag ? brush(-27, 7.6, -17, 10.5, -8.5, 6.4, .7) : '');
/** Sorriso: cantos em (±w, y), lábio de cima descendo `up` e queixo descendo `low`. Presas curvas, maiores nos caninos. */
let grins = 0;
const grin = (w: number, y: number, up: number, low: number, n: number) => {
  const id = `g${grins++}`, shape = `M${-w} ${y}Q0 ${y + up * 2} ${w} ${y}C${w * .78} ${y + low * 1.34} ${-w * .78} ${y + low * 1.34} ${-w} ${y}Z`, chin = (x: number) => y + low * (1 - Math.abs(x / w) ** 2.3);
  const fang = (x: number, half: number, from: number, to: number) => path(`M${f(x - half)} ${f(from)}Q${f(x - half * .55)} ${f(from + (to - from) * .45)} ${f(x)} ${f(to)}Q${f(x + half * .55)} ${f(from + (to - from) * .45)} ${f(x + half)} ${f(from)}Z`, PAPER);
  const row = (count: number, top: boolean) => Array.from({ length: count }, (_, i) => { const x = w * (-1 + 2 * (i + .5) / count), roof = y + up * (1 - (x / w) ** 2), floor = chin(x), k = Math.abs(x / w), big = k > .3 && k < .6 ? 1 : .74; return top ? fang(x, w / count * .94, roof - .6, roof + (floor - roof) * .8 * big) : fang(x, w / count * .8, floor + .8, floor - (floor - roof) * .4 * big); }).join('');
  return `<clipPath id="${id}"><path d="${shape}"/></clipPath>${glow(line(shape, 1.9))}${path(shape, VOID)}<g clip-path="url(#${id})">${row(n + 1, false)}${row(n, true)}</g>${line(shape, 1.5)}${both(brush(-w - 2.6, y - 3.4, -w - 1.2, y + 1.4, -w + 2.4, y + 3.4, .9))}`;
};
const drip = (x: number, y: number, l: number) => path(`M${x - .9} ${y}Q${x - .3} ${y + l * .6} ${x - 1} ${y + l}A1 1 0 1 0 ${x + 1} ${y + l}Q${x + .3} ${y + l * .6} ${x + .9} ${y}Z`, CYAN);
const NIGHT: Record<Exclude<Effect, 'OPEN_HAND'>, (wide: boolean) => string> = {
  // EXTRA CARD: o terceiro olho abre na testa
  THIRD_CARD: w => both(at(-1.5, 1.5, evil(w ? 1.4 : 3, false))) + glow(path('M0 -25Q8.6 -14.5 0 -4Q-8.6 -14.5 0 -25Z', CYAN)) + `<circle cy="-14.5" r="3.5" fill="${VOID}"/><circle cy="-14.5" r="${w ? 2.4 : 1.6}" fill="${PAPER}"/>` + both(brush(-6.5, -21, -8.6, -18.5, -9, -15.5, .6)) + grin(27, 9.5, 3, 13.5, 9),
  // DEAD SUIT: a caveira
  DEAD_SUIT: w => glow(path('M0 -24.5C-19 -24.5 -28 -16 -27.5 -4.5C-27.3 1.5 -24 4.6 -19.5 6L-18.5 11.5Q0 15 18.5 11.5L19.5 6C24 4.6 27.3 1.5 27.5 -4.5C28 -16 19 -24.5 0 -24.5Z', CYAN)) + both(path('M-4.5 -4Q-6 -13.5 -14.5 -13Q-23.5 -12 -23 -3.5Q-21.5 4 -13.5 3.4Q-5.5 2.8 -4.5 -4Z', VOID) + glow(`<circle cx="-13.6" cy="-4.4" r="${w ? 3 : 2}" fill="${PAPER}"/>`))
    + path('M0 .5Q3.6 5 2.6 7.6L0 6L-2.6 7.6Q-3.6 5 0 .5Z', VOID) + line('M9 -24L6.5 -19.5L10.5 -17L8.5 -13.5', 1, VOID) + at(0, w ? 1.6 : 0, glow(path('M-17.5 15.5Q0 19 17.5 15.5L15 22.5Q0 26.5 -15 22.5Z', CYAN))) + [-13.6, -8.2, -2.75, 2.75, 8.2, 13.6].map(x => `<rect x="${x - 2.2}" y="${f(9.6 + 1.2 * (1 - Math.abs(x) / 14))}" width="4.4" height="6.6" rx="1.5" fill="${PAPER}" stroke="${VOID}" stroke-width=".9"/>`).join(''),
  // LOWEST WINS: a mesma cara, pendurada de cabeça para baixo
  UPSIDE_DOWN: w => `<g transform="rotate(180)">${at(0, 1, both(evil(w ? 1.4 : 3.4, false)))}${grin(28, 9, 3, 13.5, 9)}</g>${drip(-1.8, -8.6, 13)}${drip(2.6, -8.6, 6)}`,
  // PAIRS BEAT FLUSHES: um olho enorme, um miúdo, sorriso torto
  SMALL_IS_BIG: w => glow(`<circle cx="-15" cy="-6.5" r="15" fill="none" stroke="${CYAN}" stroke-width="2.4"/>`) + `<circle cx="-15" cy="-6.5" r="10.6" fill="${CYAN}"/><circle cx="-12.4" cy="-5.6" r="${w ? 3 : 5.4}" fill="${VOID}"/><circle cx="-18.6" cy="-10.4" r="1.9" fill="${PAPER}"/>`
    + glow(path('M10.5 -7.5Q18 -11.5 28 -12Q26.5 -3.4 19 -3.2Q12.5 -3.4 10.5 -7.5Z', CYAN)) + path('M20 -10.6Q21.8 -7.4 20 -3.8Q18.2 -7.4 20 -10.6Z', VOID) + brush(7, -12, 17, -19.5, 32, -17.5, 1.5) + at(6.5, 5.5, grin(23, 4, 2.6, 11.5, 7), -11),
  // BET LIMIT: pálpebra pesada e dentes cerrados, daqui não passa
  BET_LID: w => both(glow(path('M-30.5 -9.5H-5.5Q-7 3 -17.5 3.4Q-28.5 3 -30.5 -9.5Z', CYAN)) + `<path d="M-22 -9.5H-13Q-13.2 ${w ? -5 : -2.6} -17.5 ${w ? -5 : -2.6}Q-21.8 ${w ? -5 : -2.6} -22 -9.5Z" fill="${VOID}"/><circle cx="-19.6" cy="-7.4" r="1" fill="${PAPER}"/>` + path('M-33 -15.5Q-18 -18 -3 -12.6L-3.6 -9.4Q-18 -11.8 -32.4 -10.4Z', CYAN) + brush(-26, 6.4, -17.5, 9, -9.5, 6, .7))
    + glow(`<rect x="-25" y="11.5" width="50" height="12" rx="4" fill="${VOID}" stroke="${CYAN}" stroke-width="1.7"/>`) + [-19, -11.4, -3.8, 3.8, 11.4, 19].map(x => `<rect x="${x - 3.2}" y="13.2" width="6.4" height="4" rx="1.2" fill="${PAPER}"/><rect x="${x - 3.2}" y="18" width="6.4" height="3.8" rx="1.2" fill="${PAPER}"/>`).join(''),
  // TAX: fichas no lugar dos olhos
  TABLE_TAX: w => both(at(-16.5, -8.5, glow(`<circle r="12.5" fill="${CYAN}"/>`) + [0, 60, 120, 180, 240, 300].map(d => `<path d="M-2.3 -12.5H2.3L1.8 -8.8H-1.8Z" transform="rotate(${d + (w ? 30 : 0)})" fill="${VOID}"/>`).join('') + `<circle r="7.6" fill="${VOID}"/><circle r="6.3" fill="none" stroke="${CYAN}" stroke-width=".8"/>` + path('M0 -4.8L3.4 0L0 4.8L-3.4 0Z', PAPER)) + brush(-32, -23.5, -15, -27.5, -2, -15.5, 1.3)) + grin(27, 9, 3, 14, 9),
  // WANTED: um olho na mira, o outro cerrado, com uma cicatriz
  BOUNTY: w => at(-16, -8.5, glow(`<circle r="${w ? 10 : 12}" fill="none" stroke="${CYAN}" stroke-width="2.2"/>`) + `<circle r="6.6" fill="none" stroke="${CYAN}" stroke-width=".8"/>` + [0, 90, 180, 270].map(d => `<path d="M-1.1 -15.6H1.1L.5 -4.4H-.5Z" transform="rotate(${d})" fill="${CYAN}"/>`).join('') + glow(`<circle r="2.1" fill="${PAPER}"/>`))
    + flip(at(1, 1, glow(path('M-31 -12Q-18 -10.5 -5.5 -3.5Q-10 2 -17 2.2Q-27 1.6 -31 -12Z', CYAN)) + at(-17.5, -4, path(`M0 -5Q${w ? 1.2 : 2.4} 0 0 6Q${w ? -1.2 : -2.4} 0 0 -5Z`, VOID)) + brush(-34, -18.5, -18, -18.5, -3, -7.5, 1.7))) + brush(27, -23.5, 21, -8, 24, 8, .9, VOID) + brush(26, -24, 20.5, -8, 23.5, 8.5, .5, PAPER) + line('M22 -17.5L27 -16M20.4 3L25.4 3.6', .8, PAPER) + at(4, 5, grin(24, 5, 2, 11, 8), -5),
};
/** Fundo apagado, com a luz do tubo saindo do meio, e as linhas da tela por cima. */
export const creature = (e: Effect, wide: boolean) => `<defs>
  <filter id="blur" filterUnits="userSpaceOnUse" x="-90" y="-70" width="180" height="140"><feGaussianBlur stdDeviation="2"/></filter>
  <radialGradient id="room" r=".62"><stop offset="0" stop-color="var(--cyan)" stop-opacity=".42"/><stop offset="1" stop-color="var(--cyan)" stop-opacity="0"/></radialGradient>
  <radialGradient id="ball"><stop offset=".35" stop-color="var(--paper)"/><stop offset=".8" stop-color="var(--cyan)"/><stop offset="1" stop-color="var(--cyan)"/></radialGradient>
  <radialGradient id="white"><stop offset=".5" stop-color="var(--cyan)"/><stop offset="1" stop-color="var(--cyan)" stop-opacity=".12"/></radialGradient>
  <linearGradient id="fang" x2="0" y2="1"><stop offset="0" stop-color="var(--cyan)"/><stop offset=".55" stop-color="var(--paper)"/></linearGradient><linearGradient id="fang2" x2="0" y2="1"><stop offset=".45" stop-color="var(--paper)"/><stop offset="1" stop-color="var(--cyan)"/></linearGradient>
  <pattern id="scan" width="4" height="1.3" patternUnits="userSpaceOnUse"><rect width="4" height=".4" fill="var(--void)"/></pattern></defs>
  <rect x="-36" y="-26" width="72" height="52" fill="var(--screen)"/><rect x="-36" y="-26" width="72" height="52" fill="url(#room)" opacity="${e === 'OPEN_HAND' ? 1 : .3}"/>${e === 'OPEN_HAND' ? eye(wide) : NIGHT[e](wide)}<rect x="-36" y="-26" width="72" height="52" fill="url(#scan)" opacity=".3"/>`;
