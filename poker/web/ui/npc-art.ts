// A frente dos NPCs em SVG, a partir da referência da Sofia: três tons da própria cor e rosto em traço claro.
// Vira textura no corpo 3D (scene/npc-tv.ts); por isso as cores saem prontas, sem var().
import { token } from './tokens.ts';

export type Look = 'normal' | 'hit' | 'win' | 'lose' | 'out';
/** c = cor do assento; light, mid, deep e glass são misturas dela com os tokens claros e escuros. */
export type Paint = { c: string; light: string; mid: string; deep: string; glass: string; ink: string };
type Art = (p: Paint, l: Look) => string;

export const mix = (a: string, b: string, k: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const line = (d: string, color: string, w = 15) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
const shape = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const flat = (d: string, fill: string) => shape(d, fill, 'stroke="none"');
const cross = (x: number, y: number, r: number, c: string) => line(`M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`, c);
const scan = (d: string, p: Paint) => line(d, p.mid, 5);

/** Otto, o que paga tudo: caixote verde, dois botões no topo, grade ao lado e olhos quadrados. */
const otto: Art = (p, l) => {
  const box = (x: number, y: number, r: number) => `<rect x="${x - r}" y="${y - r}" width="${r * 2}" height="${r * 2}" rx="5" fill="none" stroke="${p.light}" stroke-width="15"/>`;
  const face = l === 'out' ? line('M250 268H318M368 268H436', p.mid, 17) + line('M300 334H386', p.mid)
    : l === 'win' ? line('M248 282L283 240L318 282M367 282L402 240L437 282', p.light, 17) + shape('M278 312H408V336L386 360H300L278 336Z', p.light, 'stroke="none"')
      : l === 'lose' ? cross(283, 258, 28, p.light) + cross(402, 258, 28, p.light) + line('M296 352V332H390V352', p.light)
        : l === 'hit' ? box(283, 255, 40) + box(402, 255, 40) + flat('M273 245H293V265H273ZM392 245H412V265H392Z', p.light) + `<rect x="322" y="322" width="42" height="36" rx="4" fill="none" stroke="${p.light}" stroke-width="13"/>`
          : box(283, 262, 31) + box(402, 262, 31) + line('M298 332H380', p.light);
  return shape('M210 145H606L636 205V382L606 436H198L152 392V205Z', p.c) + `<rect x="183" y="175" width="326" height="222" rx="26" fill="${p.glass}"/><rect x="536" y="178" width="74" height="212" fill="${p.deep}"/>`
    + line('M556 214H590M556 248H590M556 282H590M556 318H590M556 354H590', p.light, 10) + scan('M220 222H470M220 306H470M220 350H470', p) + line('M220 416H292M314 416H340', p.light, 8) + face;
};
/** Iris, a leitora: monitor facetado de lado, um olho com diafragma e lapelas. */
const iris: Art = (p, l) => {
  const open = l === 'win' ? 26 : l === 'hit' ? 9 : 18, blades = [0, 60, 120, 180, 240, 300].map(a => `<path d="M${357 + open} 176L${357 + open * .4} 128" transform="rotate(${a} 357 176)" stroke="${p.light}" stroke-width="6"/>`).join('');
  const eye = l === 'out' ? line('M262 184Q357 226 452 172', p.mid, 17)
    : flat(l === 'hit' ? 'M240 182Q357 62 474 170Q357 290 240 182Z' : 'M250 182Q357 80 462 168Q357 274 250 182Z', p.light) + `<circle cx="357" cy="176" r="52" fill="${p.c}" stroke="${p.glass}" stroke-width="7"/>${blades}<circle cx="357" cy="176" r="${open}" fill="${p.glass}" stroke="none"/><circle cx="342" cy="158" r="10" fill="${p.light}" stroke="none"/>`
      + (l === 'lose' ? shape('M244 186Q357 70 468 168L462 176Q357 160 250 190Z', p.mid, `stroke="${p.light}" stroke-width="8"`) : '');
  const mouth = l === 'win' ? line('M330 262Q376 292 424 252', p.light, 13) : l === 'lose' ? line('M352 276Q388 250 424 268', p.light, 11) : l === 'hit' ? line('M370 268H412', p.light, 11) : l === 'out' ? '' : line('M372 250Q400 260 424 240', p.light, 11);
  return shape('M160 92L560 58L622 112L608 278L548 364L206 350L146 294L126 160Z', p.c) + shape('M172 116L542 80L588 126L578 272L520 322L212 306L164 264L146 162Z', p.deep) + shape('M194 134L524 100L558 134L546 262L508 298L226 294L186 256L172 172Z', p.glass, 'stroke-width="8"')
    + scan('M196 226H548M206 262H540', p) + line('M184 180V160L204 146L258 138M486 276H514L536 250', p.light, 7) + line('M222 340H282M302 342H324', p.light, 8) + eye + mouth;
};
/** Nina, a blefadora: capacete laranja de astronauta, fone com microfone e cara de poucos amigos. */
const nina: Art = (p, l) => {
  const face = l === 'out' ? line('M312 270H374M440 262H504', p.mid, 17) + line('M368 326H456', p.mid)
    : l === 'win' ? line('M306 276L342 236L378 270M434 264L472 222L510 256', p.light, 17) + line('M334 304L366 334L396 312L426 342L456 308L496 326', p.light, 16)
      : l === 'lose' ? cross(342, 252, 26, p.light) + cross(474, 242, 26, p.light) + line('M350 340L380 316L410 336L440 312L470 332', p.light)
        : l === 'hit' ? line('M306 216L374 244M438 238L512 200', p.light, 17) + `<circle cx="346" cy="276" r="13" fill="${p.light}" stroke="none"/><circle cx="474" cy="266" r="13" fill="${p.light}" stroke="none"/>` + line('M366 330L396 318L424 334L454 316', p.light)
          : line('M312 256L372 276M438 256L508 222', p.light, 17) + line('M354 322L396 306L422 332L456 292L496 284', p.light, 16);
  return shape('M280 192Q440 100 600 166L668 256L660 346Q600 412 470 430L376 424L246 372L222 280Z', p.c) + shape('M276 212Q420 130 552 178L602 240L586 352Q480 402 400 396L312 384L262 334Z', p.glass)
    + scan('M286 252L548 212M282 300L578 256M296 350L574 306', p)
    + face;
};
const ART: Record<string, Art> = { iris, otto, nina };
/** Contorno da frente de cada cabeça, nas mesmas coordenadas do desenho, e o centro dele. */
export const FRONT: Record<string, { at: [number, number]; edge: [number, number][] }> = {
  otto: { at: [394, 290], edge: [[210, 145], [606, 145], [636, 205], [636, 382], [606, 436], [198, 436], [152, 392], [152, 205]] },
  iris: { at: [374, 211], edge: [[160, 92], [560, 58], [622, 112], [608, 278], [548, 364], [206, 350], [146, 294], [126, 160]] },
  nina: { at: [445, 287], edge: [[222, 280], [250, 236], [280, 192], [360, 158], [440, 143], [525, 146], [600, 166], [668, 256], [660, 346], [600, 392], [535, 419], [470, 430], [376, 424], [246, 372]] },
};
/** Área do desenho em volta do centro. */
export const ART_W = 560, ART_H = 380;
export const paint = (name: string): Paint => { const c = token(`npc-${name}`), ink = token('void'); return { c, ink, light: mix(c, token('paper'), .68), mid: mix(c, ink, .5), deep: mix(c, ink, .72), glass: mix(c, ink, .86) }; };
const svg = (x: number, y: number, w: number, h: number, ink: string, body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="${x} ${y} ${w} ${h}" stroke="${ink}" stroke-width="16" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`)}`;
export const faceUrl = (name: string, look: Look) => { const p = paint(name), [x, y] = FRONT[name].at; return svg(x - ART_W / 2, y - ART_H / 2, ART_W, ART_H, p.ink, `<rect x="${x - 300}" y="${y - 200}" width="600" height="400" fill="${p.c}" stroke="none"/>${ART[name](p, look)}`); };
/** Peito de cada um: gola do Otto, lapelas da Iris, macacão da Nina. Origem no alto do tronco, 0,0. */
export const chestUrl = (name: string) => {
  const p = paint(name), base = `<rect x="-300" y="-20" width="600" height="400" fill="${name === 'iris' ? p.deep : p.mid}" stroke="none"/>`, zip = line('M0 90V340', p.ink, 12);
  return svg(-ART_W / 2, 0, ART_W, ART_H, p.ink, base + zip + (name === 'otto' ? shape('M-62 -10L0 96L62 -10Z', p.ink) + flat('M-34 -10H34L0 60Z', p.light)
    : name === 'iris' ? shape('M-120 -10L-70 104L0 60L-34 -10Z', p.c) + shape('M120 -10L70 104L0 60L34 -10Z', p.c) + shape('M-28 -10H28L0 72Z', p.light) : shape('M-130 -10L-70 84L0 108L70 84L130 -10Z', p.c)));
};
/** Moldura magenta em volta de quem a regra atinge. */
export const cornersUrl = () => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="600" viewBox="0 0 240 200"><path d="M4 34V4H34M206 4H236V34M236 166V196H206M34 196H4V166" fill="none" stroke="${token('magenta')}" stroke-width="7"/></svg>`)}`;
