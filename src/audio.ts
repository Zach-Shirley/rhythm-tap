// All sound is synthesised with Web Audio: no audio files.
// Music: three original songs played from the same note data the charts are built from.

import { SONGS, STEP, bars, melodyAt, type Song } from './songs';
import { store } from './store';
let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'rhythm-tap';
const prefs = { music: store.getItem(`${KEY}.music`) !== '0', sfx: store.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.5;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.5, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.4; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; store.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; store.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'sine', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// music-box tine: sine plus a bright, fast-decaying overtone
function tine(bus: AudioNode, t: number, f: number, vol: number) {
  tone(bus, t, f, vol, 1.4, 'sine');
  tone(bus, t, f * 4.02, vol * 0.25, 0.25, 'sine');
}
function noiseHit(t: number, vol: number, dur: number, freq: number) {
  const c = ctx!;
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(sfxBus); n.start(t);
}

function noiseOn(bus: AudioNode, t: number, vol: number, dur: number, freq: number, type: BiquadFilterType = 'bandpass') {
  const c = ctx!;
  const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(bus); n.start(t);
}

export type Sfx = 'perfect' | 'good' | 'miss' | 'ghost' | 'click' | 'grade' | 'best' | 'count';
const LANE_NOTE = [72, 76, 79, 84];
export function sfx(kind: Sfx, lane = 0) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.002;
  switch (kind) {
    case 'perfect': tone(sfxBus, t, mtof(LANE_NOTE[lane] + 12), 0.035, 0.09, 'sine'); noiseOn(sfxBus, t, 0.05, 0.04, 6000, 'highpass'); break;
    case 'good': tone(sfxBus, t, mtof(LANE_NOTE[lane]), 0.03, 0.08, 'sine'); break;
    case 'miss': tone(sfxBus, t, 180, 0.05, 0.16, 'sawtooth', 110); break;
    case 'ghost': noiseOn(sfxBus, t, 0.03, 0.03, 2500); break;
    case 'click': tone(sfxBus, t, mtof(84), 0.04, 0.06, 'square'); break;
    case 'count': tone(sfxBus, t, mtof(91), 0.05, 0.05, 'square'); break;
    case 'grade': [72, 76, 79, 84].forEach((m, i) => tine(sfxBus, t + i * 0.09, mtof(m), 0.06)); break;
    case 'best': [79, 83, 86, 91].forEach((m, i) => tine(sfxBus, t + 0.45 + i * 0.1, mtof(m), 0.07)); break;
  }
}

// ---------------- the song player ----------------
// Everything is scheduled ahead on the audio clock, so the beat never drifts from the chart.

let timer = 0;
let song: Song | null = null, songBus: GainNode | null = null, leadGain: GainNode | null = null;
let t0 = 0, sStep = 0;           // t0: audio time of step 0; sStep: next step to schedule
let menuNext = 0, menuStep = 0;

// chord tones over each root
function chord(s: Song, bar: number) {
  const root = s.roots[bar % 4], third = s.minor[bar % 4] ? 3 : 4;
  return [root + 12, root + 12 + third, root + 19];
}

function scheduleSongStep(s: Song, bus: GainNode, lead: GainNode, t: number, i: number) {
  const st = STEP(s);
  if (i < 0) {                                         // count-in: four sticks
    if (i % 4 === 0) noiseOn(bus, t, 0.12, 0.05, 3500);
    return;
  }
  const bar = Math.floor(i / 16), pos = i % 16, sec = s.form[Math.floor(bar / 4)];
  const intro = sec === 'i', outro = sec === 'o';
  const lastBar = bar === bars(s) - 1;
  if (lastBar && pos > 0) {                           // final chord rings out
    return;
  }
  const r = s.roots[bar % 4];
  // drums
  if (pos % 4 === 0) tone(bus, t, 130, 0.22, 0.13, 'sine', 45);                      // kick
  if (!intro && s.bpm > 110 && pos === 10) tone(bus, t, 130, 0.14, 0.1, 'sine', 45); // extra kick when it's quick
  if (pos === 4 || pos === 12) noiseOn(bus, t, intro ? 0.06 : 0.12, 0.12, 1700);     // snare
  if (pos % 2 === 0 && !(intro && bar % 4 < 2)) noiseOn(bus, t, 0.025, 0.03, 8000, 'highpass');  // hats
  if (pos % 2 === 1 && s.bpm > 110 && !intro) noiseOn(bus, t, 0.012, 0.02, 9000, 'highpass');
  // bass: root on the beat, octave bounce on the off-beat
  const bassPat = s.bpm < 100 ? [0, -1, -1, -1, 0, -1, -1, 7, 0, -1, -1, -1, 0, -1, 12, -1]
    : [0, -1, 12, -1, 0, -1, 12, -1, 0, -1, 12, -1, 0, 7, 12, 7];
  const b = bassPat[pos];
  if (b >= 0) tone(bus, t, mtof(r - 12 + b + 12), 0.1, st * 1.8, 'triangle');
  // pad chord each bar
  if (pos === 0) for (const m of chord(s, bar)) tone(bus, t, mtof(m), 0.025, st * 15, 'sine');
  // off-beat chord stabs in the main sections
  if (!intro && !outro && (pos === 2 || pos === 6 || pos === 10 || pos === 14)) for (const m of chord(s, bar)) tone(bus, t, mtof(m + 12), 0.008, st * 0.9, 'square');
  // melody: the notes you tap
  const n = melodyAt(s, i);
  if (n > 0) { tone(lead, t, mtof(n), 0.07, st * 2.2, s.lead); tone(lead, t, mtof(n + 12), 0.012, st * 1.2, 'sine'); }
  // an end chord on the downbeat of the last bar
  if (lastBar && pos === 0) for (const m of [...chord(s, 0), s.roots[0] + 24]) tone(bus, t, mtof(m), 0.05, 2.4, 'triangle');
}

// a gentle loop behind the menus
function scheduleMenuStep(t: number, i: number) {
  const s = SONGS[0], bar = Math.floor(i / 16) % 4, pos = i % 16;
  if (pos === 0) for (const m of chord(s, bar)) tone(musicBus, t, mtof(m), 0.03, 2.2, 'sine');
  const arp = [0, 1, 2, 1];
  if (pos % 4 === 2) tine(musicBus, t, mtof(chord(s, bar)[arp[(pos >> 2) % 4]] + 12), 0.035);
  if (pos === 0) tone(musicBus, t, mtof(s.roots[bar] - 12 + 12), 0.06, 1.2, 'triangle');
}

function startMusic() {
  const c = ctx!;
  menuNext = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    const ahead = c.currentTime + 0.2;
    if (song && songBus && leadGain) {
      const st = STEP(song), total = bars(song) * 16;
      while (sStep < total && t0 + sStep * st < ahead) {
        const t = t0 + sStep * st;
        if (t > c.currentTime - 0.02) scheduleSongStep(song, songBus, leadGain, Math.max(t, c.currentTime), sStep);
        sStep++;
      }
    } else {
      if (menuNext < c.currentTime) menuNext = c.currentTime + 0.05;
      const st = 60 / 84 / 4;
      while (menuNext < ahead) { scheduleMenuStep(menuNext, menuStep++); menuNext += st; }
    }
  }, 25);
}

/** Start a song. Returns false if audio isn't available. Song time 0 is one bar after now (the count-in). */
export function playSong(s: Song) {
  const c = ensure(); if (!c) return false;
  stopSong();
  if (!timer) startMusic();
  song = s;
  songBus = c.createGain(); songBus.gain.value = 1; songBus.connect(musicBus);
  leadGain = c.createGain(); leadGain.gain.value = 1; leadGain.connect(songBus);
  const bar = STEP(s) * 16;
  t0 = c.currentTime + 0.15 + bar;
  sStep = -16;
  return true;
}
export function stopSong() {
  if (songBus && ctx) {
    const b = songBus; b.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    setTimeout(() => b.disconnect(), 300);
  }
  song = null; songBus = null; leadGain = null;
  if (ctx) menuNext = ctx.currentTime + 0.6;
}
/** Seconds since song time 0 (negative during the count-in). Freezes while audio is suspended. */
export function songTime() { return ctx ? ctx.currentTime - t0 - ((ctx as AudioContext & { outputLatency?: number }).outputLatency || 0) : 0; }
/** The tune fades a little after a miss and comes back as you hit notes again. */
export function setLead(level: number) { if (leadGain && ctx) leadGain.gain.setTargetAtTime(level, ctx.currentTime, 0.05); }
export const audioOk = () => !!ensure();
export function pauseAudio() { if (ctx && ctx.state === 'running') ctx.suspend(); }
export function resumeAudio() { if (ctx && ctx.state !== 'running') ctx.resume(); }
export const audioRunning = () => !!ctx && ctx.state === 'running';
