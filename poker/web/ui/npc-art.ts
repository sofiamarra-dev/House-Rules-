// Os NPCs, desenhados por nós em SVG: uma TV com corpo, roupa e cara próprios para cada um.
// O mesmo desenho vira textura na mesa e retrato no painel; por isso as cores saem prontas, sem var().
import { token } from './tokens.ts';

export type Look = 'normal' | 'hit' | 'win' | 'lose' | 'out';
type Paint = { c: string; ink: string; paper: string; dark: string; screen: string; metal: string; wine: string };
type Art = (p: Paint, l: Look) => string;

const line = (d: string, color: string, w = 6) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
const shape = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const shade = (d: string, p: Paint, o = .35) => `<path d="${d}" fill="${p.ink}" stroke="none" opacity="${o}"/>`;
const cross = (x: number, y: number, r: number, c: string) => line(`M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`, c, 7);

/** Iris, a leitora fria: um olho só, facetada, gola em asas. */
const iris: Art = (p, l) => {
  const pupil = l === 'hit' ? 6 : l === 'win' ? 13 : 9, eye = 'M72 97Q112 52 168 85Q128 128 72 97Z';
  const blades = [0, 60, 120, 180, 240, 300].map(a => `<path d="M120 90L120 73" transform="rotate(${a} 120 90)" stroke="${p.ink}" stroke-width="3"/>`).join('');
  const face = l === 'out' ? line('M74 97Q120 116 168 86', p.c, 7)
    : `${shape(eye, p.paper)}<circle cx="120" cy="90" r="19" fill="${p.c}" stroke-width="4"/>${blades}<circle cx="120" cy="90" r="${pupil}" fill="${p.ink}" stroke="none"/><circle cx="127" cy="83" r="4" fill="${p.paper}" stroke="none"/>`
      + (l === 'lose' ? shape('M70 97Q112 50 170 85L150 90Q112 84 72 97Z', p.c) : '') + (l === 'win' ? line('M84 66Q112 48 146 56', p.c, 6) : '');
  return line('M166 38L198 14', p.ink, 12) + line('M166 38L198 14', p.metal, 5) + `<circle cx="200" cy="13" r="8" fill="${p.c}"/>`
    + shape('M66 146L16 190L72 180L100 197L122 172L146 196L170 177L226 184L182 134Z', p.dark) + shape('M66 146L16 190L72 180L96 150Z', p.c) + shape('M182 134L226 184L170 177L152 144Z', p.c) + shape('M110 160L122 172L136 158L124 194Z', p.paper, 'stroke-width="4"')
    + shape('M48 50L172 32L194 46L206 118L190 134L66 152L46 138L34 66Z', p.c) + shade('M172 32L194 46L206 118L190 134Z', p) + shade('M46 138L190 118L190 134L66 152Z', p, .25)
    + shape('M58 66L166 50L178 62L183 108L174 118L76 132L64 122L52 76Z', p.screen) + face;
};
/** Otto, o que paga tudo: gorducho, viseira de cassino, camisa florida e uma pilha de fichas. */
const otto: Art = (p, l) => {
  const eyes = l === 'out' ? line('M78 94H100M126 94H148', p.c, 7) : l === 'win' ? line('M76 98Q88 80 100 98M126 98Q138 80 150 98', p.c, 7) : l === 'lose' ? cross(88, 92, 8, p.c) + cross(138, 92, 8, p.c)
    : [88, 138].map(x => `<circle cx="${x}" cy="92" r="13" fill="${p.paper}" stroke="none"/><circle cx="${x + 2}" cy="${l === 'hit' ? 92 : 95}" r="${l === 'hit' ? 4 : 6}" fill="${p.ink}" stroke="none"/>`).join('') + (l === 'hit' ? '' : shape('M73 90Q88 72 103 90ZM123 90Q138 72 153 90Z', p.c, 'stroke="none"'));
  const mouth = l === 'out' ? line('M98 122H128', p.c, 6) : l === 'lose' ? line('M90 128Q113 108 136 128', p.c, 7) : l === 'hit' ? `<ellipse cx="113" cy="122" rx="10" ry="9" fill="${p.c}" stroke="none"/>`
    : shape('M80 110H146Q142 136 113 136Q84 136 80 110Z', p.paper, 'stroke-width="4"') + shape('M107 111H119V122H107Z', p.ink, 'stroke="none"');
  const flower = (x: number, y: number) => [0, 72, 144, 216, 288].map(a => `<circle cx="${x}" cy="${y - 6}" r="4" transform="rotate(${a} ${x} ${y})" fill="${p.paper}" stroke="none"/>`).join('');
  return shape('M48 148Q18 160 14 197H226Q222 160 192 148Z', p.wine) + flower(48, 180) + flower(78, 172) + flower(162, 174) + shape('M84 152L120 188L156 152Z', p.paper)
    + `<rect x="28" y="40" width="184" height="118" rx="42" fill="${p.c}"/>` + shade('M178 42Q212 46 212 82V116Q212 154 176 157Q190 140 190 100Q190 60 178 42Z', p)
    + `<rect x="48" y="62" width="130" height="82" rx="28" fill="${p.screen}"/><circle cx="195" cy="88" r="7" fill="${p.paper}" stroke-width="4"/><circle cx="195" cy="112" r="7" fill="${p.paper}" stroke-width="4"/>` + eyes + mouth
    + shape('M44 42Q120 2 196 42L190 58Q120 28 50 58Z', p.paper) + shape('M50 56Q120 26 190 56L216 76Q120 38 24 76Z', p.c) + shade('M50 56Q120 26 190 56L216 76Q120 38 24 76Z', p, .45)
    + [0, 1, 2, 3].map(i => `<rect x="180" y="${182 - i * 11}" width="44" height="12" rx="5" fill="${i % 2 ? p.paper : p.c}" stroke-width="4"/>`).join('');
};
/** Nina, a blefadora: afiada, antenas em raio, jaqueta de gola alta, sorriso de canto com presa. */
const nina: Art = (p, l) => {
  const eyes = l === 'out' ? line('M76 92L106 98M136 97L166 88', p.c, 7) : l === 'lose' ? cross(90, 92, 9, p.c) + cross(150, 90, 9, p.c)
    : l === 'win' ? line('M74 100L92 82L108 100M132 98L150 80L168 96', p.c, 8)
      : shape('M68 78L110 95Q96 112 80 104Z', p.paper, 'stroke="none"') + shape('M174 72L130 94Q146 110 162 100Z', p.paper, 'stroke="none"') + shape(l === 'hit' ? 'M88 91L93 97L88 102L84 97Z' : 'M90 88L96 96L90 106L84 96Z', p.ink, 'stroke="none"') + shape(l === 'hit' ? 'M150 88L155 94L150 99L146 94Z' : 'M150 84L156 93L150 103L144 93Z', p.ink, 'stroke="none"')
        + line(l === 'hit' ? 'M70 68L108 74M172 62L134 72' : 'M70 70L110 84M176 54L136 74', p.c, 7);
  const mouth = l === 'out' ? line('M102 120H138', p.c, 6) : l === 'lose' ? line('M96 126L108 118L120 126L132 118L144 126', p.c, 6) : l === 'hit' ? line('M100 122H142', p.c, 7)
    : line(l === 'win' ? 'M88 112Q120 140 160 106' : 'M94 118Q130 130 160 106', p.c, 7) + shape('M138 119L150 114L148 129Z', p.paper, 'stroke="none"');
  const bolt = 'M74 40L58 24L74 22L52 2M168 34L182 20L168 16L190 0';
  return line(bolt, p.ink, 14) + line(bolt, p.c, 6)
    + shape('M54 140L22 104L10 197H108L120 168L132 197H230L220 98L186 140Z', p.dark) + shape('M54 140L22 104L28 176L70 162Z', p.metal) + shape('M186 140L220 98L212 176L170 162Z', p.metal) + shape('M100 152H142L120 182Z', p.wine)
    + [[24, 118], [27, 140], [30, 162], [217, 114], [214, 138], [211, 160]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${p.paper}" stroke="none"/>`).join('')
    + shape('M24 42L216 26L188 148L58 154Z', p.c) + shade('M216 26L188 148L172 149L194 28Z', p) + shade('M52 140L190 134L188 148L58 154Z', p, .25)
    + shape('M44 58L192 46L172 132L70 137Z', p.screen) + eyes + mouth;
};
const ART: Record<string, Art> = { iris, otto, nina };

/** SVG pronto, 240×200. Alvo de regra ganha cantos magenta. */
export function npcSvg(name: string, look: Look, target = false) {
  const p: Paint = { c: token(`npc-${name}`), ink: token('void'), paper: token('paper'), dark: token('felt-in'), screen: token('screen'), metal: token('metal'), wine: token('wine') };
  const corners = target ? `<path d="M4 34V4H34M206 4H236V34M236 166V196H206M34 196H4V166" fill="none" stroke="${token('magenta')}" stroke-width="8" stroke-linejoin="miter"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="600" viewBox="0 0 240 200" stroke="${p.ink}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">${ART[name](p, look)}${corners}</svg>`;
}
export const npcUrl = (name: string, look: Look, target = false) => `data:image/svg+xml,${encodeURIComponent(npcSvg(name, look, target))}`;
