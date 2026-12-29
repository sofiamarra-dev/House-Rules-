import '@fontsource/rubik-mono-one/latin-400.css';
import '@fontsource/space-grotesk/latin-500.css';
import '@fontsource/space-grotesk/latin-700.css';
import '@fontsource/vt323/latin-400.css';
import gsap from 'gsap';
import exampleTape from '../contract/example-front.jsonl?raw';
import { parseTape, type GameEvent } from './replay/events.ts';
import { LiveSource, TapePlayer } from './replay/sources.ts';
import { newAudience } from './replay/audience.ts';
import { emptyState, reduce } from './replay/table-state.ts';
import { TableScene } from './scene/table-scene.ts';
import { EscapeShow } from './ui/escape-show.ts';
import { Help } from './ui/help.ts';
import { Hud, type Mode } from './ui/hud.ts';
import { RuleShow } from './ui/rule-show.ts';
import './ui/style.css';

const query = new URLSearchParams(location.search), stage = document.getElementById('stage')!;
// altura fixa de 1080; a largura acompanha a janela, de 16:9 (telão) até 2,4:1
const wide = () => Math.round(Math.min(2592, Math.max(1920, 1080 * innerWidth / innerHeight)));
const fit = () => { const w = wide(), k = Math.min(innerWidth / w, innerHeight / 1080); stage.style.width = w + 'px'; stage.style.transform = `scale(${k}) translate(-50%,-50%)`; };
addEventListener('resize', fit); fit();
// as fontes precisam estar prontas antes de desenhar as cartas no canvas
await Promise.all(['96px "Rubik Mono One"', '56px VT323', '500 32px "Space Grotesk"', '700 32px "Space Grotesk"'].map(f => document.fonts.load(f)));
gsap.ticker.lagSmoothing(0);

const scene = new TableScene(document.getElementById('scene') as HTMLCanvasElement, wide()), hud = new Hud(stage, scene), show = new RuleShow(stage, scene, hud), escape = new EscapeShow(stage, scene, hud);
addEventListener('resize', () => scene.resize(wide()));
if (import.meta.env.DEV) Object.assign(window, { __scene: scene }); // só no servidor de desenvolvimento, para fotografar as animações
const tape = parseTape(exampleTape), mode: Mode = { kind: 'replay', paused: false, rewinding: false, connected: false };
const help = new Help(stage, scene, () => help.show(!help.open, mode.paused));
let state = emptyState(), queue: GameEvent[] = [], busy = false, session = 0, player: TapePlayer | null = null, live: LiveSource | null = null;

// eventos entram numa fila: enquanto a regra nova é apresentada, o jogo espera
const push = (e: GameEvent) => { queue.push(e); void drain(session); };
async function drain(id: number) {
  if (busy) return; busy = true;
  while (queue.length && id === session) {
    const e = queue.shift()!, next = reduce(state, e);
    if (e.type === 'rule_announced') {
      const before = state; state = next; help.show(false);
      await show.play(e.payload, before.seats.find(s => s.seat === e.payload.target_seat)?.name ?? null, () => { hud.sync(state); help.sync(state); scene.sync(state); });
      continue;
    }
    if (e.type === 'dealer_status' && (e.payload.status === 'timeout' || e.payload.status === 'invalid')) scene.vhs.glitch(.25, 2);
    const escaped = next.audience.ending === 'escaped' && !state.audience.ending; state = next; scene.sync(state); hud.sync(state); help.sync(state);
    if (escaped) { help.show(false); await escape.play(); }
  }
  if (id === session) busy = false;
}
/** `audience`: só para testar os finais, pelo endereço (`?t=…&audience=95`). */
function start(kind: Mode['kind'], at = 0, audience: string | null = null) {
  session++; busy = false; queue = []; show.cancel(); escape.cancel(); help.show(false); live?.close(); live = null; player = null;
  mode.kind = kind; mode.connected = false; state = emptyState(); scene.reset();
  if (kind === 'replay') { player = new TapePlayer(tape, push); for (const e of player.seek(at)) state = reduce(state, e); if (audience) state = { ...state, audience: newAudience(Math.max(0, Math.min(100, Number(audience) || 0))) }; }
  else live = new LiveSource(query.get('ws') ?? 'ws://localhost:8000/ws', push, on => { mode.connected = on; scene.noSignal(!on); });
  scene.sync(state, true); hud.sync(state, true); help.sync(state); if (kind === 'live') scene.noSignal(true);
}
function rewind(kind: Mode['kind']) { // rebobinar: 1 s
  if (mode.rewinding) return; if (mode.paused) pause(); mode.rewinding = true; session++; queue = []; show.cancel(); escape.cancel(); scene.vhs.glitch(1, 4);
  gsap.delayedCall(1, () => { mode.rewinding = false; start(kind); });
}
function pause() { mode.paused = !mode.paused; gsap.globalTimeline.paused(mode.paused); }
addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyR') rewind(mode.kind === 'live' ? 'replay' : 'live');
  else if (e.code === 'KeyF') void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
  else if (e.code === 'KeyH') help.show(!help.open, mode.paused);
  else if (e.code === 'KeyV') scene.vhs.next();
  else if (e.code === 'Space') { e.preventDefault(); if (!mode.rewinding) pause(); }
});

// as fichas reagem ao mouse; a posição vai para a medida do quadro
const touch = (e: PointerEvent, press: boolean) => { const r = stage.getBoundingClientRect(); stage.classList.toggle('grab', scene.touch((e.clientX - r.left) / r.width * scene.width, (e.clientY - r.top) / r.height * 1080, press)); };
stage.addEventListener('pointermove', e => touch(e, false)); stage.addEventListener('pointerdown', e => touch(e, true)); stage.addEventListener('pointerleave', () => scene.touch(-999, -999));

start(query.get('mode') === 'live' ? 'live' : 'replay', Number(query.get('t')) || 0, query.get('audience'));
let last = performance.now();
requestAnimationFrame(function frame(now) {
  const dt = Math.min(250, now - last); last = now;
  if (player && !mode.paused && !mode.rewinding && !escape.playing) { // na fuga, a gravação espera
    player.tick(dt); if (player.done && player.time > tape[tape.length - 1].t + 3000) rewind('replay'); }
  scene.update(mode.paused ? 0 : now); hud.tick(scene, mode, player?.time ?? 0); scene.render(dt / 1000); requestAnimationFrame(frame);
});
