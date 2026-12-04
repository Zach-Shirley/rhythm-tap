import { describe, expect, it } from 'vitest';
import { DIFFS, LANES, Play, WINDOW, makeChart } from '../src/engine';
import { SONGS, STEP, length, melodyAt } from '../src/songs';

describe('charts', () => {
  it('every chart is in time order, inside the song, on real lanes, and on a melody note', () => {
    for (const s of SONGS) for (const d of DIFFS) {
      const c = makeChart(s, d);
      expect(c.length).toBeGreaterThan(20);
      for (let i = 0; i < c.length; i++) {
        expect(c[i].lane).toBeGreaterThanOrEqual(0); expect(c[i].lane).toBeLessThan(LANES);
        expect(c[i].t).toBeLessThan(length(s));
        if (i) expect(c[i].t).toBeGreaterThanOrEqual(c[i - 1].t);
        expect(melodyAt(s, Math.round(c[i].t / STEP(s)))).toBeGreaterThan(0);
      }
    }
  });
  it('harder charts have more notes, and easy notes are well spaced', () => {
    for (const s of SONGS) {
      const [e, n, h] = DIFFS.map(d => makeChart(s, d));
      expect(n.length).toBeGreaterThan(e.length);
      expect(h.length).toBeGreaterThan(n.length);
      for (let i = 1; i < e.length; i++) expect(e[i].t - e[i - 1].t).toBeGreaterThan(0.4);
    }
  });
  it('songs last about a minute or more', () => {
    for (const s of SONGS) { expect(length(s)).toBeGreaterThan(55); expect(length(s)).toBeLessThan(110); }
  });
  it('every lane gets used', () => {
    for (const s of SONGS) for (const d of DIFFS) expect(new Set(makeChart(s, d).map(n => n.lane)).size).toBe(LANES);
  });
});

describe('judging', () => {
  it('a perfect player gets every note, a full combo and an S', () => {
    for (const s of SONGS) for (const d of DIFFS) {
      const p = new Play(s, d);
      for (const n of [...p.notes]) p.tap(n.lane, n.t + 0.01);
      p.update(999);
      expect(p.counts.miss).toBe(0);
      expect(p.maxCombo).toBe(p.notes.length);
      expect(p.grade).toBe('S');
    }
  });
  it('timing windows: perfect, good, late miss, and taps far from a note do nothing', () => {
    const p = new Play(SONGS[0], 'easy');
    const [a, b, c, d] = p.notes;
    expect(p.tap(a.lane, a.t + WINDOW.perfect - 0.01)).toBe('perfect');
    expect(p.tap(b.lane, b.t - (WINDOW.good - 0.01))).toBe('good');
    expect(p.tap(c.lane, c.t + WINDOW.miss - 0.01)).toBe('miss');
    expect(p.combo).toBe(0);
    expect(p.tap(d.lane, d.t - 1)).toBe(null);
    expect(d.hit).toBe('');
  });
  it('notes left alone turn into misses once they pass the line', () => {
    const p = new Play(SONGS[1], 'normal');
    p.update(p.notes[4].t + WINDOW.miss + 0.01);
    expect(p.counts.miss).toBe(5);
  });
  it('the wrong lane does not count', () => {
    const p = new Play(SONGS[0], 'easy');
    const n = p.notes[0];
    expect(p.tap((n.lane + 1) % LANES, n.t)).toBe(null);
    expect(n.hit).toBe('');
  });
  it('a sloppy player (half the notes, rough timing) gets a lower grade', () => {
    const p = new Play(SONGS[1], 'normal');
    p.notes.forEach((n, i) => { if (i % 2 === 0) p.tap(n.lane, n.t + 0.08); });
    p.update(999);
    expect(['C', 'D']).toContain(p.grade);
  });
});

describe('timing feedback', () => {
  it('tracks how early or late hits land on average', () => {
    const p = new Play(SONGS[0], 'easy');
    for (const n of p.notes.slice(0, 10)) p.tap(n.lane, n.t + 0.03);
    expect(p.deltas.length).toBe(10);
    expect(p.meanDelta).toBeCloseTo(0.03, 5);
  });
});
