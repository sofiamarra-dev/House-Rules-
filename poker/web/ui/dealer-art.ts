import gsap from 'gsap';
import type { Effect } from '../replay/events.ts';

export type Face = 'idle' | 'thinking' | 'bars' | 'no_signal' | Effect;
// Rostos: só duas cores, tinta sobre a tela ciano, em formas cheias. Coordenadas com o centro da tela em 0,0 (±31 × ±19).
const ink = (d: string) => `<path d="${d}" fill="var(--ink)" stroke="none"/>`, lit = (d: string) => `<path d="${d}" fill="var(--cyan)" stroke="none"/>`;
const disc = (x: number, y: number, r: number, c = 'ink') => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--${c})" stroke="none"/>`;
const flip = (s: string) => `<g transform="scale(-1 1)">${s}</g>`, both = (s: string) => s + flip(s);
const EVIL = ink('M-28 -15L-5 -6Q-7 3 -16 3Q-26 2 -28 -15Z') + lit('M-15 -7Q-12 -3 -15 1Q-18 -3 -15 -7Z'); // olho esquerdo, com pupila em fenda
const GRIN = ink('M-25 4Q0 12 25 4Q21 18 0 18Q-21 18 -25 4Z') + lit('M-20 7.4Q0 13 20 7.4L16 13L11.5 9.4L7.5 14.6L3.5 10.2L0 15.4L-3.5 10.2L-7.5 14.6L-11.5 9.4L-16 13Z');
// um rosto por regra; o de repouso é o sorriso do desenho da Sofia
const FACES: Partial<Record<Face, string>> = {
  idle: both(EVIL) + GRIN,
  // PLAYS OPEN: olhos arregalados, viu tudo
  OPEN_HAND: both(disc(-15, -6, 11) + disc(-15, -6, 7.5, 'cyan') + disc(-14, -6, 3.5)) + GRIN,
  // EXTRA CARD: abre um terceiro olho na testa
  THIRD_CARD: both(`<g transform="translate(-2 1)">${EVIL}</g>`) + ink('M0 -19Q8 -11 0 -1Q-8 -11 0 -19Z') + disc(0, -10.5, 2.6, 'cyan') + GRIN,
  // DEAD SUIT: vira caveira
  DEAD_SUIT: both(ink('M-25 -10Q-22 -17 -13 -15Q-5 -13 -6 -5Q-8 3 -16 2Q-26 1 -25 -10Z') + disc(-14, -6, 2, 'cyan')) + ink('M0 -3L4 4H-4Z') + ink('M-18 7H18Q18 18 10 18H-10Q-18 18 -18 7Z') + [-12, -6, 0, 6, 12].map(x => lit(`M${x - 2.2} 7H${x + 2.2}V14Q${x} 16.5 ${x - 2.2} 14Z`)).join(''),
  // LOWEST WINS: a cara de sempre, de cabeça para baixo
  UPSIDE_DOWN: `<g transform="rotate(180)">${both(EVIL)}${GRIN}</g>`,
  // PAIRS BEAT FLUSHES: um olho enorme e um miúdo, sorriso torto
  SMALL_IS_BIG: disc(-14, -4, 13) + disc(-14, -4, 9, 'cyan') + disc(-11, -4, 4.5) + ink('M10 -9L24 -13Q23 -4 17 -4Q11 -4 10 -9Z') + ink('M-10 12Q12 13 26 1Q25 17 6 18Q-6 18 -10 12Z') + lit('M-3 13.4Q13 12 22 5.5L19 11L15.5 9.8L12 14.5L8.5 12.4L4.5 16L1.5 13.4Z'),
  // BET LIMIT: pálpebra baixa e dentes cerrados, daqui não passa
  BET_LID: both(ink('M-28 -11H-5V-7Q-6 2 -16 2Q-26 2 -28 -11Z') + lit('M-21 -7H-11Q-12 -1.5 -16 -1.5Q-20 -1.5 -21 -7Z') + disc(-16, -6, 2.4)) + ink('M-22 6H22V17H-22Z') + [-16.5, -8.3, 0, 8.3, 16.5].map(x => lit(`M${x - 3.2} 8H${x + 3.2}V11H${x - 3.2}ZM${x - 3.2} 12.2H${x + 3.2}V15H${x - 3.2}Z`)).join(''),
  // TAX: fichas no lugar dos olhos
  TABLE_TAX: both(disc(-15, -6, 11) + [0, 60, 120, 180, 240, 300].map(d => `<rect x="-16.8" y="-16.5" width="3.6" height="4" transform="rotate(${d} -15 -6)" fill="var(--cyan)" stroke="none"/>`).join('') + disc(-15, -6, 5, 'cyan') + ink('M-15 -9.5L-12 -6L-15 -2.5L-18 -6Z')) + GRIN,
  // WANTED: um olho na mira, o outro cerrado
  BOUNTY: disc(-15, -5, 12) + disc(-15, -5, 8.5, 'cyan') + ink('M-16.3 -19H-13.7V9H-16.3ZM-29 -6.3H-1V-3.7H-29Z') + disc(-15, -5, 3) + ink('M29 -13L6 -4Q15 0 22 -2Q28 -4 29 -13Z') + ink('M-14 13Q8 5 24 8Q22 17 6 17Q-8 18 -14 13Z') + lit('M-7 12.8Q8 8 19 9.6L15 13.4L11 10.6L7 14.4L3 11.4L-1 14.8Z'),
  no_signal: '<path d="M-18 1H18" fill="none" stroke="var(--muted)" stroke-width="4"/>',
};
const SCREEN = 'M60 52L131 48L134 91L67 96Z';
const limb = (d: string, w: number) => `<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="${w + 7}"/><path d="${d}" fill="none" stroke="var(--felt-in)" stroke-width="${w}"/><path d="${d}" fill="none" stroke="var(--npc-vera)" stroke-width="1.5" opacity=".6"/>`;
const star = (x: number, y: number, r: number) => `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="var(--cyan)" stroke="none"/>`;
const BARS = ['paper', 'cyan', 'ok', 'npc-vera', 'suit-red', 'npc-iris'];

/** O Dealer desenhado pela Sofia no Figma, refeito em SVG para o rosto e os gestos virem dos dados. */
export class DealerArt {
  readonly el = document.createElement('div');
  private face: Face | null = null; private last = 0;
  constructor() {
    this.el.className = 'dealer-art';
    this.el.innerHTML = `<svg viewBox="-44.5 -6 315 188" stroke="var(--ink)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
      <defs><clipPath id="dealer-screen"><path d="${SCREEN}"/></clipPath></defs>
      <g fill="none" stroke="var(--metal)" stroke-width="2"><circle cx="110" cy="130" r="88" stroke-dasharray="3 6"/><path d="M12 56V40H28M192 40H208V56M208 148V164H192M28 164H12V148"/></g>
      ${star(28, 86, 11)}${star(214, 134, 7)}
      ${limb('M97 172L91 232', 19)}${limb('M117 172L141 232', 19)}
      <g class="arm">${limb('M126 122L165 144L181 110', 14)}
        <g class="chaos" transform="rotate(14 190 82)"><rect x="177" y="62" width="27" height="40" rx="3" fill="var(--paper)" stroke-width="3"/>${BARS.map((c, i) => `<rect x="${179 + i * 3.9}" y="64" width="4" height="36" fill="var(--${c})" stroke="none"/>`).join('')}<path d="M193 67L187 75H194L188 83" fill="none" stroke-width="2.5"/><rect x="178" y="86" width="25" height="9" fill="var(--ink)" stroke="none"/><text x="190.5" y="93" text-anchor="middle" fill="var(--paper)" stroke="none" font-family="var(--font-title)" font-size="6">CHAOS</text></g>
        <path d="M171 100Q172 93 178 97L190 100Q196 103 192 111Q186 119 176 116Q170 111 171 100Z" fill="var(--paper)" stroke-width="3"/><path d="M178 105H190" stroke-width="2"/></g>
      <path d="M97 86H115V114H97Z" fill="var(--metal)"/><path d="M97 98.5H115M97 104H115" stroke-width="2.5"/>
      <path d="M77 116L95 108H117L133 116L128 150L133 170L106 180L80 171L86 150Z" fill="var(--wine)"/>
      <path d="M95 108L106 134L117 108Z" fill="var(--paper)" stroke-width="3"/><path d="M83 118L95 109L106 134L98 142ZM129 118L117 109L106 134L114 142Z" fill="var(--suit-red)" fill-opacity=".45" stroke-width="3"/>
      <path d="M106 142V176" stroke-width="2.5"/><circle cx="111" cy="152" r="2" fill="var(--paper)" stroke="none"/><circle cx="111" cy="163" r="2" fill="var(--paper)" stroke="none"/>
      <path d="M94 105L106 111L118 104V117L106 111L94 118Z" fill="var(--felt-in)" stroke-width="3"/>
      ${limb('M84 122L48 148L86 162', 14)}<path d="M80 154Q90 149 100 154L107 161L100 163L103 169L95 168L90 172Q80 170 80 154Z" fill="var(--paper)" stroke-width="3"/>
      <g transform="translate(0 -8)"><g class="head"><path d="M87 40L73 19M111 36L119 21L134 15" fill="none" stroke-width="7"/><path d="M87 40L73 19M111 36L119 21L134 15" fill="none" stroke="var(--muted)" stroke-width="2.5"/><circle cx="73" cy="18" r="4" fill="var(--cyan)" stroke-width="2.5"/><circle cx="135" cy="14" r="4" fill="var(--cyan)" stroke-width="2.5"/>
        <path d="M142 38L162 49L160 94L146 99Z" fill="var(--wine)"/><path d="M50 43L142 38L146 99L59 104Z" fill="var(--wood)"/><path d="M151 58L156 60M151 66L156 68M151 74L156 76" stroke-width="2.5"/>
        <path d="${SCREEN}" fill="var(--cyan)" class="glass"/><g class="face" clip-path="url(#dealer-screen)"></g><path d="${SCREEN}" fill="none"/>
        <circle cx="138" cy="55" r="3" fill="var(--paper)" stroke-width="2"/><circle cx="139" cy="65" r="3" fill="var(--paper)" stroke-width="2"/></g></g></svg>`;
    this.setFace('idle');
  }
  private q(s: string) { return this.el.querySelector<SVGElement>(s)!; }
  setFace(f: Face) {
    if (f === this.face) return; this.face = f; if (f === 'thinking') { this.noise(); return; }
    this.q('.glass').setAttribute('fill', `var(--${f === 'no_signal' ? 'screen' : 'cyan'})`);
    this.q('.face').innerHTML = f === 'bars' ? BARS.map((c, i) => `<rect x="${58 + i * 13}" y="46" width="13.5" height="52" fill="var(--${c})" stroke="none"/>`).join('') : `<g transform="translate(98.5 71.5) rotate(-2.5)">${FACES[f]}</g>`;
  }
  /** Vira a cabeça para o lado do jogador citado: -1 esquerda, 0 frente, 1 direita. */
  look(side: number) { gsap.to(this.q('.head'), { x: side * 7, rotation: side * 6, svgOrigin: '104 104', duration: .4, ease: 'power2.inOut' }); }
  /** O braço da carta sobe e bate em `delay` segundos. */
  slam(delay: number) {
    const o = { svgOrigin: '126 122' }; gsap.killTweensOf(this.q('.arm'));
    gsap.timeline({ delay: Math.max(0, delay - .3) }).to(this.q('.arm'), { rotation: -18, duration: .2, ease: 'power1.out', ...o }).to(this.q('.arm'), { rotation: 34, duration: .1, ease: 'power2.in', ...o }).to(this.q('.arm'), { rotation: 0, duration: .2, ...o });
  }
  /** A carta CHAOS some da mão enquanto a regra nova é apresentada: é ela que cai na tela. */
  holdChaos(on: boolean) { this.q('.chaos').style.visibility = on ? '' : 'hidden'; }
  tick(ms: number) { if (this.face === 'thinking' && ms - this.last > 80) { this.last = ms; this.noise(); } }
  private noise() {
    const c = ['metal', 'muted', 'screen']; let s = '';
    for (let y = 46; y < 98; y += 4) for (let x = 58; x < 136; x += 4) s += `<rect x="${x}" y="${y}" width="4.2" height="4.2" fill="var(--${c[Math.random() * 3 | 0]})" stroke="none"/>`;
    this.q('.face').innerHTML = s;
  }
}
