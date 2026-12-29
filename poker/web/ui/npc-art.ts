// As pessoas presas nas TVs, em SVG (pedido da Sofia, 29/12): cada uma nos tons da cor do assento, como numa tela de um tom só.
// Viram texturas em camadas dentro da TV 3D (scene/npc-tv.ts); por isso as cores saem prontas, sem var().
import { token } from './tokens.ts';

export type Look = 'normal' | 'hit' | 'win' | 'lose' | 'out';
export type Pose = Look | 'blink';
/** c = cor do assento; as outras são misturas dela com os tokens claros e escuros. */
export type Paint = { c: string; light: string; shade: string; mid: string; deep: string; glass: string; ink: string; paper: string };
/** Área de cada camada, com a origem no meio da tela. */
export const ART_W = 400, ART_H = 340;

export const mix = (a: string, b: string, k: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
export const paint = (name: string): Paint => { const c = token(name === 'you' ? 'npc-vera' : `npc-${name}`) /* a TV do jogador é violeta: creme, ela sumia no cenário */, ink = token('void'), paper = token('paper'); return { c, ink, paper, light: mix(c, paper, .68), shade: mix(c, paper, .3), mid: mix(c, ink, .5), deep: mix(c, ink, .74), glass: mix(c, ink, .86) }; };
const shape = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const flat = (d: string, fill: string) => shape(d, fill, 'stroke="none"');
const line = (d: string, color: string, w = 8) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
const dot = (x: number, y: number, r: number, fill: string, more = 'stroke="none"') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;

/** Olhos e sobrancelhas; `x` é a distância do meio do rosto. */
function eyes(p: Paint, l: Pose, x: number, y: number, brow: string) {
  const both = (f: (s: number) => string) => f(-1) + f(1);
  if (l === 'hit') return both(s => dot(s * x, y, 17, p.paper, 'stroke-width="6"') + dot(s * x, y, 6, p.ink) + line(`M${s * (x - 14)} ${y - 32}Q${s * x} ${y - 42} ${s * (x + 16)} ${y - 28}`, p.ink));
  if (l === 'win') return both(s => line(`M${s * x - 14} ${y + 5}Q${s * x} ${y - 16} ${s * x + 14} ${y + 5}`, p.ink, 9));
  if (l === 'lose') return both(s => line(`M${s * (x + 13)} ${y - 9}L${s * (x - 9)} ${y}L${s * (x + 13)} ${y + 9}`, p.ink) + flat(`M${s * (x + 4)} ${y + 14}q-9 16 0 19q9 -3 0 -19Z`, p.paper));
  if (l === 'out' || l === 'blink') return both(s => line(`M${s * x - 12} ${y}Q${s * x} ${y + 9} ${s * x + 12} ${y}`, p.ink)) + (l === 'blink' ? brow : '');
  return both(s => `<ellipse cx="${s * x}" cy="${y}" rx="7" ry="10" fill="${p.ink}" stroke="none"/>` + dot(s * x + 2, y - 4, 3, p.paper)) + brow;
}
/** Boca aberta: grito de quem foi pego ou riso de quem ganhou. */
const mouth = (p: Paint, l: Pose, y: number, calm: string) => l === 'hit' ? `<ellipse cx="0" cy="${y + 2}" rx="13" ry="17" fill="${p.ink}" stroke="none"/>`
  : l === 'win' ? shape(`M-25 ${y - 8}H25Q20 ${y + 20} 0 ${y + 20}Q-20 ${y + 20} -25 ${y - 8}Z`, p.ink, 'stroke="none"') + flat(`M-19 ${y - 7}H19L17 ${y}H-17Z`, p.paper)
    : l === 'lose' ? line(`M-20 ${y + 8}Q-10 ${y - 8} 0 ${y + 2}T20 ${y + 6}`, p.ink) : l === 'out' ? line(`M-12 ${y + 4}Q0 ${y - 4} 12 ${y + 4}`, p.ink, 7) : calm;

/** Para onde o rosto vira, visto de frente: esquerda, meio ou direita. */
export type Side = -1 | 0 | 1;
type Art = (p: Paint, l: Pose, side: Side) => string;
/** O que está mais à frente no rosto desliza mais: é isso que faz a cabeça parecer virada. */
const slide = (x: number, body: string) => x ? `<g transform="translate(${x} 0)">${body}</g>` : body;
/** Otto, o que paga tudo: grandão bonachão, boina, barba cheia e suspensório. */
const otto: Art = (p, l, d) => shape('M-190 190Q-184 92 -84 78H84Q184 92 190 190Z', p.c) + line('M-86 84L-74 190M86 84L74 190', p.deep, 20) + shape('M-34 40H34V84L0 104L-34 84Z', p.shade)
  + dot(-72, -22, 15, p.shade, '') + dot(72, -22, 15, p.shade, '') + shape('M-68 -72Q-66 -112 0 -112Q66 -112 68 -72L64 16Q56 62 0 66Q-56 62 -64 16Z', p.light) + flat('M34 -80H64L60 14Q56 46 32 58Q44 0 34 -80Z', p.shade)
  + slide(d * 16, eyes(p, l, 27, -34, line('M-44 -56L-14 -54M44 -56L14 -54', p.deep, 11))) + slide(d * 7, shape('M-66 -10Q-44 14 -26 6Q0 -10 26 6Q44 14 66 -10L64 34Q52 94 0 98Q-52 94 -64 34Z', p.mid))
  + slide(d * 22, shape('M-13 -30Q-24 2 0 4Q24 2 13 -30', p.light, 'stroke-width="7"')) + slide(d * 16, l === 'hit' || l === 'win' ? mouth(p, l, 36, '') : mouth({ ...p, ink: p.light }, l, 36, line('M-20 32Q0 44 20 32', p.light)))
  + slide(d * 5, shape('M-82 -72Q-96 -148 6 -150Q98 -148 84 -76Q0 -106 -82 -72Z', p.shade) + shape('M-86 -66Q0 -106 88 -70L92 -54Q0 -84 -90 -48Z', p.mid) + dot(4, -150, 7, p.mid, 'stroke-width="6"'));
/** Nina, a blefadora: cabelo repicado, argola, jaqueta de gola alta e sorriso de canto. */
const nina: Art = (p, l, d) => shape('M-172 190Q-160 96 -72 80H72Q160 96 172 190Z', p.deep) + shape('M-26 34H26V84L0 112L-26 84Z', p.shade) + shape('M-30 74L-84 62L-66 140L0 118Z', p.mid) + shape('M30 74L84 62L66 140L0 118Z', p.mid) + line('M0 122V180', p.shade, 6)
  + shape('M-84 34L-104 -4L-88 -18L-106 -62L-82 -70L-86 -118L-48 -116L-34 -154L2 -128L40 -156L52 -116L92 -112L82 -66L104 -46L86 -10L98 26L64 14Z', p.c)
  + shape('M-60 -60Q-60 -102 0 -102Q60 -102 60 -60V-14Q52 34 6 60H-6Q-52 34 -60 -14Z', p.light) + flat('M32 -90Q56 -82 56 -58V-14Q50 26 24 46Q40 -10 32 -90Z', p.shade)
  + slide(d * 14, eyes(p, l, 26, -26, line('M-44 -44L-14 -40M12 -52Q30 -66 46 -50', p.ink, 9)) + mouth(p, l, 28, line('M-18 30Q8 38 26 18M24 12L32 20', p.ink))) + slide(d * 20, line('M-4 -14L-8 6H4', p.ink, 6))
  + slide(d * 5, shape('M-64 -30Q-72 -108 0 -112Q66 -112 64 -34L50 -72L34 -58L14 -84L-14 -56L-26 -78Z', p.c)) + dot(-70, 26, 13, 'none', `stroke="${p.paper}" stroke-width="7"`);
/** Iris, a leitora: cabelo comprido e liso, franja reta, óculos redondos e gola rolê. */
const iris: Art = (p, l, d) => shape('M-92 190L-88 -40Q-88 -134 0 -134Q88 -134 88 -40L92 190Z', p.mid) + shape('M-158 190Q-146 102 -62 86H62Q146 102 158 190Z', p.c) + shape('M-34 48H34L38 96Q0 112 -38 96Z', p.c)
  + shape('M-60 -60Q-60 -104 0 -104Q60 -104 60 -60V-10Q52 36 8 62H-8Q-52 36 -60 -10Z', p.light) + flat('M32 -90Q56 -82 56 -58V-10Q50 28 24 48Q40 -10 32 -90Z', p.shade)
  + slide(d * 13, dot(-29, -20, 27, p.paper, 'stroke-width="8"') + dot(29, -20, 27, p.paper, 'stroke-width="8"') + line('M-4 -24Q0 -28 4 -24', p.ink, 7) + slide(d * 9, eyes(p, l, 28, -20, '')) + line('M-46 -34L-36 -42M14 -34L24 -42', p.c, 5))
  + slide(d * 19, line('M0 2L-4 14H4', p.ink, 6)) + slide(d * 13, mouth(p, l, 34, line('M-12 36Q2 40 14 32', p.ink)))
  + shape('M-72 -40Q-78 -122 0 -124Q78 -122 72 -40L58 -58H-58Z', p.mid) + line('M-24 -108V-66M8 -110V-66M36 -102V-66', p.deep, 6) + line('M-76 -30V120M76 -30V120', p.deep, 6);
/** Bravo: sobrancelha pesada em V por cima dos olhos. Encarando, boca fechada; no soco, grito com os dentes à mostra. */
const rage = (p: Paint, roar: boolean) => [-1, 1].map(s => flat(`M${s * 10} -22L${s * 46} -36Q${s * 50} -8 ${s * 28} -6Q${s * 12} -8 ${s * 10} -22Z`, p.paper) + dot(s * 25, -17, roar ? 5 : 7, p.ink) + shape(`M${s * 5} -${roar ? 24 : 27}L${s * 50} -${roar ? 52 : 48}L${s * 54} -${roar ? 36 : 34}L${s * 9} -${roar ? 10 : 14}Z`, p.deep, 'stroke-width="5"')).join('') + line('M-5 -26V-36M5 -26V-36', p.ink, 4)
  + (roar ? shape('M-31 18Q0 6 31 18Q36 54 0 56Q-36 54 -31 18Z', p.ink, 'stroke-width="6"') + flat('M-26 19Q0 10 26 19L23 29Q0 22 -23 29Z', p.paper) + flat('M-20 47Q0 38 20 47Q0 56 -20 47Z', p.paper) + line('M-9 15V25M9 15V25', p.ink, 3) : line('M-20 40Q0 24 20 40', p.ink, 9) + line('M-9 50H9', p.shade, 5));
type Mood = Pose | 'angry' | 'roar';
/** A cabeça do jogador: cabelo bagunçado. */
const youHead = (p: Paint, l: Mood) => { const mad = l === 'angry' || l === 'roar'; return dot(-64, -18, 13, p.light, '') + dot(64, -18, 13, p.light, '') + shape('M-62 -60Q-62 -104 0 -104Q62 -104 62 -60V-10Q54 40 8 66H-8Q-54 40 -62 -10Z', p.light)
  + (mad ? '' : eyes(p, l, 27, -24, line('M-42 -46L-14 -40M42 -46L14 -40', p.ink, 9)) + mouth(p, l, 32, line('M-14 36H14', p.ink))) + line('M0 -4L-5 8H4', p.ink, 6)
  + shape('M-70 -34Q-90 -70 -66 -96L-78 -118L-44 -114L-34 -142L-6 -124L22 -146L34 -118L72 -120L64 -94Q88 -68 70 -34L58 -68L34 -58L12 -80L-14 -58L-36 -78Z', p.mid) + (mad ? rage(p, l === 'roar') : ''); };
/** O jogador da cintura para cima, de moletom com capuz. */
const you = (p: Paint, l: Mood) => shape('M-172 190Q-160 98 -76 80H76Q160 98 172 190Z', p.mid) + shape('M-96 92Q-92 34 0 40Q92 34 96 92Q50 128 0 130Q-50 128 -96 92Z', p.deep) + shape('M-28 40H28V84L0 102L-28 84Z', p.light) + line('M-26 120V168M26 120V168', p.light, 7) + youHead(p, l);
const ART: Record<string, Art> = { iris, otto, nina, you: (p, l) => you(p, l) };

/** Palma apertada contra o vidro: a pele fica clara onde encosta. */
const palm = (p: Paint, sleeve: string, x: number, y: number, turn: number) => { const s = Math.sign(x), f = [[-34, 40], [-16, 54], [2, 56], [20, 44]].map(([a, h]) => [a, h]);
  return `<g>${line(`M${x} ${y + 44}L${x + s * 26} 200`, p.ink, 58)}${line(`M${x} ${y + 56}L${x + s * 26} 200`, sleeve, 42)}<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s} 1)">${f.map(([a, h]) => `<rect x="${a}" y="${-h}" width="17" height="${h + 20}" rx="8.5" fill="${p.light}" stroke-width="7"/>`).join('')}`
    + shape('M-34 6Q-52 -6 -60 -18Q-68 -24 -62 -8Q-52 26 -34 40Z', p.light, 'stroke-width="7"') + shape('M-34 0H37V34Q34 56 2 56Q-32 54 -34 34Z', p.light, 'stroke-width="7"') + flat('M-30 -4H33V34Q30 50 2 50Q-28 48 -30 34Z', p.light)
    + f.map(([a, h]) => `<ellipse cx="${a + 8.5}" cy="${-h + 11}" rx="5" ry="7" fill="${p.paper}" stroke="none"/>`).join('') + `<ellipse cx="2" cy="16" rx="24" ry="9" fill="${p.paper}" stroke="none"/><ellipse cx="4" cy="38" rx="18" ry="8" fill="${p.paper}" stroke="none"/></g></g>`; };
/** Punho fechado: bate no vidro ou comemora. */
const fist = (p: Paint, sleeve: string, x: number, y: number) => { const s = Math.sign(x);
  return `${line(`M${x} ${y + 30}L${x + s * 22} 200`, p.ink, 58)}${line(`M${x} ${y + 40}L${x + s * 22} 200`, sleeve, 42)}<g transform="translate(${x} ${y})"><rect x="-34" y="-30" width="68" height="62" rx="20" fill="${p.light}"/>${line('M-17 -26V-2M0 -27V-2M17 -26V-2', p.ink, 6)}${shape('M-26 6H14Q24 14 14 22H-26', p.light, 'stroke-width="6"')}</g>`; };
const hands = (name: string, p: Paint, l: Look) => { const sleeve = name === 'nina' ? p.deep : p.c;
  if (l === 'out') return '';
  if (l === 'win') return fist(p, sleeve, -136, -66) + fist(p, sleeve, 136, -66);
  if (l === 'hit') return palm(p, sleeve, -132, -34, -14) + palm(p, sleeve, 132, -34, 14);
  if (l === 'lose') return line('M-152 -70V20M-134 -86V10M-116 -80V14M116 -62V30M134 -76V22M152 -66V26', p.shade, 5).replace('<path', '<path opacity=".45"') + palm(p, sleeve, -132, 78, -6) + palm(p, sleeve, 134, 88, 6); // as mãos escorregam pelo vidro
  return name === 'nina' ? palm(p, sleeve, -134, 40, -8) + fist(p, sleeve, 132, 34) : name === 'iris' ? palm(p, sleeve, -128, 24, 10) + palm(p, sleeve, 128, 24, -10) : palm(p, sleeve, -136, 48, -6) + palm(p, sleeve, 136, 48, 6);
};
const svg = (w: number, h: number, body: string, ink = 'none') => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="${-w / 2} ${-h / 2} ${w} ${h}" stroke="${ink}" stroke-width="9" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`)}`;
/** A pessoa, da cintura para cima. Fora da mão, ela desiste: some para baixo, apagada. */
export const personUrl = (name: string, l: Pose, side: Side = 0) => { const p = paint(name); return svg(ART_W, ART_H, l === 'out' ? `<g transform="translate(0 74) rotate(7)" opacity=".5">${ART[name](p, l, side)}</g>` : `<g transform="translate(0 26)">${ART[name](p, l, side)}</g>`, p.ink); };
export const handsUrl = (name: string, l: Look) => { const p = paint(name); return svg(ART_W, ART_H, hands(name, p, l), p.ink); };
export type Captive = 'angry' | 'roar';
/** O jogador preso na TV, antes de quebrá-la (scene/escape-tv.ts). */
/** Só o rosto, para a barra do topo. */
export const portraitUrl = () => { const p = paint('you'); return svg(196, 196, `<g transform="translate(0 22)">${you(p, 'angry')}</g>`, p.ink); };
export const captiveUrl = (c: Captive) => { const p = paint('you'); return svg(ART_W, ART_H, `<g transform="translate(0 26)">${you(p, c)}</g>`, p.ink); };
/** Só os traços do rosto, para colar na cabeça 3D. */
export const mienUrl = (l: 'roar' | 'win') => { const p = paint('you'); return svg(160, 180, `<g transform="translate(0 4)">${l === 'roar' ? rage(p, true) : eyes(p, l, 27, -24, '') + mouth(p, l, 32, '')}${line('M0 -4L-5 8H4', p.ink, 6)}</g>`, p.ink); };
export const palmUrl = (side: number) => { const p = paint('you'); return svg(ART_W, ART_H, palm(p, p.mid, side * 128, 66, side * 8), p.ink); };
/** O punho visto de frente, vindo na direção do vidro, com a manga atrás. */
export const punchUrl = () => { const p = paint('you'), arm = 'M-4 20L-58 190'; return svg(ART_W, ART_H, line(arm, p.ink, 96) + line(arm, p.mid, 78) + line('M-34 52L18 66', p.ink, 34) + line('M-34 52L18 66', p.c, 20) + `<rect x="-58" y="-46" width="116" height="92" rx="30" fill="${p.shade}"/>` + [-54, -27, 0, 27].map((x, i) => `<rect x="${x}" y="${[-44, -52, -50, -40][i]}" width="27" height="62" rx="12" fill="${p.light}" stroke-width="7"/>` + line(`M${x + 9} ${[-28, -36, -34, -24][i]}H${x + 18}`, p.shade, 5)).join('') + shape('M-52 14Q-20 4 18 16Q32 26 18 40Q-20 48 -50 36Z', p.light, 'stroke-width="7"'), p.ink); };
/** O fundo da TV por dentro: um quartinho vazio, iluminado pela tela. */
export const roomUrl = (name: string) => { const p = paint(name); return svg(ART_W, ART_H, `<defs><radialGradient id="g"><stop offset="0" stop-color="${p.mid}"/><stop offset="1" stop-color="${p.glass}"/></radialGradient></defs><rect x="-210" y="-180" width="420" height="360" fill="url(#g)"/>${line('M-210 -180L-120 -104V84L-210 180M210 -180L120 -104V84L210 180M-120 -104H120M-120 84H120', p.deep, 6)}`); };
/** O vidro: linhas de varredura e reflexo. Fica na frente de tudo. */
export const glassUrl = (name: string) => { const p = paint(name); let rows = ''; for (let y = -168; y < 170; y += 9) rows += `M-200 ${y}H200`;
  return svg(ART_W, ART_H, `<g opacity=".26">${line(rows, p.ink, 3)}</g><g opacity=".1">${flat('M-200 -60L-60 -170H-10L-200 -10ZM-200 20L30 -170H50L-200 44Z', p.paper)}</g>`); };
/** Moldura magenta em volta de quem a regra atinge. */
export const cornersUrl = () => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="600" viewBox="0 0 240 200"><path d="M4 34V4H34M206 4H236V34M236 166V196H206M34 196H4V166" fill="none" stroke="${token('magenta')}" stroke-width="7"/></svg>`)}`;
