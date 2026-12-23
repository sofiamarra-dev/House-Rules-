import { parseEvent, type GameEvent } from './events.ts';

/** Fita: entrega cada evento quando o relógio passa do `t` dele. */
export class TapePlayer {
  time = 0; private next = 0; private tape: GameEvent[]; private out: (e: GameEvent) => void;
  constructor(tape: GameEvent[], out: (e: GameEvent) => void) { this.tape = tape; this.out = out; }
  get done() { return this.next >= this.tape.length; }
  tick(ms: number) { this.time += ms; while (!this.done && this.tape[this.next].t <= this.time) this.out(this.tape[this.next++]); }
  /** Pula para um ponto e devolve o que ficou para trás, para aplicar sem animar. */
  seek(ms: number) { const past = this.tape.filter(e => e.t < ms); this.next = past.length; this.time = ms; return past; }
}

/** Ao vivo: WebSocket que tenta de novo sozinho. Mensagem estranha é ignorada. */
export class LiveSource {
  connected = false; private ws: WebSocket | null = null; private timer = 0; private closed = false;
  constructor(url: string, out: (e: GameEvent) => void, change: (on: boolean) => void) {
    const open = () => {
      const ws = this.ws = new WebSocket(url);
      ws.onopen = () => { if (!this.closed) change(this.connected = true); };
      ws.onmessage = m => { if (this.closed) return; const e = parseEvent(String(m.data)); if (e) out(e); else console.warn('mensagem fora do formato', m.data); };
      ws.onclose = () => { if (this.closed) return; change(this.connected = false); this.timer = window.setTimeout(open, 2000); };
    };
    open();
  }
  close() { this.closed = true; clearTimeout(this.timer); this.ws?.close(); }
}
