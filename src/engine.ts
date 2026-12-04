// Rhythm Tap rules: notes fall down four lanes in time with the music. Tap a lane as its note
// reaches the line. Perfect and Good hits build your combo; a miss breaks it.
import { STEP, bars, melodyAt, type Song } from './songs';

export const LANES = 4;
export type Diff = 'easy' | 'normal' | 'hard';
export const DIFFS: Diff[] = ['easy', 'normal', 'hard'];
export const WINDOW = { perfect: 0.055, good: 0.11, miss: 0.16 };
export interface Note { t: number; lane: number; hit: '' | 'perfect' | 'good' | 'miss' }
export type Judge = 'perfect' | 'good' | 'miss';
export type Event = { type: 'judge'; judge: Judge; lane: number; combo: number; delta: number } | { type: 'ghost'; lane: number };

/** Build the note chart from the song's melody. Higher notes go to lanes further right. */
export function makeChart(s: Song, diff: Diff): Note[] {
  const st = STEP(s);
  const total = bars(s) * 16;
  const pitches = [...new Set([...s.a.flat(), ...s.b.flat()].filter(n => n > 0))].sort((x, y) => x - y);
  const laneOf = (p: number) => Math.min(LANES - 1, Math.floor((pitches.indexOf(p) / pitches.length) * LANES));
  const minGap = diff === 'easy' ? 0.5 : diff === 'normal' ? 0.2 : 0.1;
  const notes: Note[] = [];
  let lastT = -9, lastLane = -1;
  for (let i = 0; i < total; i++) {
    const p = melodyAt(s, i);
    if (p < 0) continue;
    if (diff === 'easy' && i % 4 !== 0) continue;
    if (diff === 'normal' && i % 2 !== 0) continue;
    const t = i * st;
    if (t - lastT < minGap - 1e-9) continue;
    let lane = laneOf(p);
    // on easy, avoid hammering one lane: nudge repeated lanes sideways
    if (diff === 'easy' && lane === lastLane) lane = (lane + 2) % LANES;
    notes.push({ t, lane, hit: '' });
    // hard: big moments (each bar's downbeat in the B section) get a second note
    if (diff === 'hard' && i % 16 === 0 && s.form[Math.floor(i / 64)] === 'b') notes.push({ t, lane: (lane + 2) % LANES, hit: '' });
    lastT = t; lastLane = lane;
  }
  return notes;
}

export class Play {
  notes: Note[];
  combo = 0; maxCombo = 0; score = 0;
  counts = { perfect: 0, good: 0, miss: 0 };
  events: Event[] = [];
  /** Signed tap timing of every hit in seconds (positive = late). */
  deltas: number[] = [];
  constructor(public song: Song, public diff: Diff) { this.notes = makeChart(song, diff); }
  get done() { return this.notes.every(n => n.hit); }
  /** A tap on a lane at song time t. */
  tap(lane: number, t: number) {
    let best: Note | null = null, bestD = Infinity;
    for (const n of this.notes) {
      if (n.hit || n.lane !== lane) continue;
      const d = Math.abs(n.t - t);
      if (d < bestD) { bestD = d; best = n; }
      if (n.t > t + WINDOW.miss) break;
    }
    if (!best || bestD > WINDOW.miss) { this.events.push({ type: 'ghost', lane }); return null; }
    const judge: Judge = bestD <= WINDOW.perfect ? 'perfect' : bestD <= WINDOW.good ? 'good' : 'miss';
    this.mark(best, judge, t - best.t);
    return judge;
  }
  /** Notes that fell past the line without a tap become misses. */
  update(t: number) {
    for (const n of this.notes) {
      if (n.t > t) break;
      if (!n.hit && t - n.t > WINDOW.miss) this.mark(n, 'miss');
    }
  }
  private mark(n: Note, judge: Judge, delta = 0) {
    n.hit = judge;
    if (judge !== 'miss') this.deltas.push(delta);
    this.counts[judge]++;
    if (judge === 'miss') this.combo = 0;
    else {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      const mult = 1 + Math.min(3, Math.floor(this.combo / 20)) * 0.5;
      this.score += Math.round((judge === 'perfect' ? 100 : 60) * mult);
    }
    this.events.push({ type: 'judge', judge, lane: n.lane, combo: this.combo, delta });
  }
  get accuracy() {
    const judged = this.counts.perfect + this.counts.good + this.counts.miss;
    return judged ? (this.counts.perfect + this.counts.good * 0.6) / judged : 1;
  }
  /** Average timing of hits in seconds (positive = late). */
  get meanDelta() { return this.deltas.length ? this.deltas.reduce((a, b) => a + b, 0) / this.deltas.length : 0; }
  get grade() { const a = this.accuracy; return a >= 0.95 ? 'S' : a >= 0.85 ? 'A' : a >= 0.7 ? 'B' : a >= 0.5 ? 'C' : 'D'; }
  drain() { const e = this.events; this.events = []; return e; }
}
