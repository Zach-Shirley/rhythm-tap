import './style.css';
import { DIFFS, LANES, Play, WINDOW, type Diff, type Judge } from './engine';
import { SONGS, STEP, length } from './songs';
import { audioOk, getPrefs, pauseAudio, playSong, resumeAudio, setLead, setMusic, setSfx, sfx, songTime, stopSong, unlock } from './audio';
import { store } from './store';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $<HTMLCanvasElement>('scene');
const g = cv.getContext('2d')!;

// ---------- saved data ----------
const K = 'rhythm-tap';
interface Best { score: number; grade: string; fc: boolean }
const GRADES = ['D', 'C', 'B', 'A', 'S'];
function getBest(song: string, diff: Diff): Best | null {
  try { return JSON.parse(store.getItem(`${K}.best.${song}.${diff}`) || 'null'); } catch { return null; }
}
function saveBest(song: string, diff: Diff, b: Best) { store.setItem(`${K}.best.${song}.${diff}`, JSON.stringify(b)); }
let offsetMs = Number(store.getItem(`${K}.offset`) || 0);
const DIFF_NAME: Record<Diff, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const APPROACH: Record<Diff, number> = { easy: 1.75, normal: 1.45, hard: 1.2 };
const COLORS = ['#ff6ad5', '#8ff7ff', '#ffe066', '#9dff8a'];
const KEYS = ['D', 'F', 'J', 'K'];

// ---------- state ----------
let songIdx = 0, diff: Diff = 'easy';
let play = new Play(SONGS[0], 'easy');
let state: 'menu' | 'play' | 'paused' | 'over' = 'menu';
let endAt = 0;                 // song time when the end screen appears
let resumeTimer = 0;
const press = [0, 0, 0, 0];    // seconds since each lane was last pressed (for the glow)
const bursts: { lane: number; judge: Judge; age: number }[] = [];
let judgeText = { text: '', sub: '', age: 9, judge: 'perfect' as Judge };
let last = performance.now();
// fallback clock if Web Audio is missing
let fbStart = 0, fbPausedAt = 0;
const useAudio = () => audioOk();
function t() {
  if (useAudio()) return songTime() - offsetMs / 1000;
  const now = (state === 'paused' ? fbPausedAt : performance.now()) / 1000;
  return now - fbStart - offsetMs / 1000;
}

// ---------- layout ----------
let W = 0, H = 0, dpr = 1, laneW = 0, left = 0, hitY = 0;
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  cv.style.width = `${W}px`; cv.style.height = `${H}px`;
  const lw = Math.min(W * 0.94, 460);
  laneW = lw / LANES; left = (W - lw) / 2;
  hitY = H * (H < 520 ? 0.8 : 0.83);
}
addEventListener('resize', resize); resize();

// ---------- drawing ----------
function rr(x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const now = state === 'menu' ? performance.now() / 1000 : t();
  const song = play.song, beat = 60 / song.bpm;
  const ph = now > 0 || state !== 'menu' ? ((now % beat) + beat) % beat / beat : 0;
  const pulse = state === 'play' ? Math.pow(1 - ph, 3) : 0;
  // background
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0d0820'); bg.addColorStop(1, `rgb(${40 + pulse * 18},${18 + pulse * 6},${70 + pulse * 26})`);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // drifting stars
  const st = performance.now() / 1000;
  for (let i = 0; i < 40; i++) {
    const x = (i * 97) % W, y = (i * 53 + st * (8 + (i % 5) * 4)) % H;
    g.fillStyle = `rgba(255,255,255,${0.08 + (i % 4) * 0.05})`; g.fillRect(x, y, 2, 2);
  }
  // an equaliser that dances on the beat and grows with the combo
  if (state === 'play') {
    const n = Math.max(16, Math.ceil(W / 34)), bw = W / n, lift = 0.35 + Math.min(1, play.combo / 40) * 0.65;
    for (let i = 0; i < n; i++) {
      const wob = 0.5 + 0.5 * Math.sin(i * 1.7 + st * 3.1) * Math.cos(i * 0.6 - st * 2.3);
      const h = H * (0.05 + 0.3 * lift * wob * (0.45 + 0.55 * pulse));
      g.fillStyle = hexA(COLORS[i % 4], 0.07 + 0.1 * lift);
      g.fillRect(i * bw + 3, H - h, bw - 6, h);
    }
  }
  // lanes
  for (let l = 0; l < LANES; l++) {
    const x = left + l * laneW;
    const glow = Math.max(0, 1 - press[l] / 0.18);
    const grad = g.createLinearGradient(0, 0, 0, hitY);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(1, glow > 0 ? hexA(COLORS[l], 0.12 + glow * 0.3) : 'rgba(255,255,255,0.05)');
    g.fillStyle = grad; g.fillRect(x + 2, 0, laneW - 4, hitY);
    g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x, 0, 1, H);
  }
  g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(left + LANES * laneW, 0, 1, H);
  // beat lines falling with the notes
  if (state !== 'menu') {
    const ap = APPROACH[play.diff];
    const firstBeat = Math.ceil((now - 0.3) / beat);
    for (let b = firstBeat; (b * beat - now) / ap < 1.1; b++) {
      const y = hitY - ((b * beat - now) / ap) * hitY;
      g.fillStyle = b % 4 === 0 ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.04)';
      g.fillRect(left, y, LANES * laneW, b % 4 === 0 ? 2 : 1);
    }
  }
  // hit line
  g.fillStyle = `rgba(255,255,255,${0.55 + pulse * 0.45})`;
  g.shadowColor = '#ff6ad5'; g.shadowBlur = 14 + pulse * 16;
  g.fillRect(left, hitY - 2, LANES * laneW, 4);
  g.shadowBlur = 0;
  // receptors
  const coarse = matchMedia('(pointer: coarse)').matches;
  for (let l = 0; l < LANES; l++) {
    const cx = left + (l + 0.5) * laneW, r = Math.min(laneW * 0.34, 34);
    const glow = Math.max(0, 1 - press[l] / 0.18);
    g.strokeStyle = hexA(COLORS[l], 0.6 + glow * 0.4); g.lineWidth = 3;
    g.fillStyle = hexA(COLORS[l], 0.08 + glow * 0.35);
    g.beginPath(); g.arc(cx, hitY, r * (1 + glow * 0.12), 0, 7); g.fill(); g.stroke();
    if (!coarse) { g.fillStyle = 'rgba(255,255,255,.6)'; g.font = `800 ${Math.round(r * 0.6)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(KEYS[l], cx, hitY + r + 16); }
  }
  // notes
  if (state !== 'menu') {
    const ap = APPROACH[play.diff];
    const nh = Math.max(16, Math.min(24, laneW * 0.24));
    for (const n of play.notes) {
      const dtn = n.t - now;
      if (dtn > ap * 1.05) break;
      if (n.hit && n.hit !== 'miss') continue;
      const y = hitY - (dtn / ap) * hitY;
      if (y > H + 30) continue;
      const x = left + n.lane * laneW + laneW * 0.1, w = laneW * 0.8;
      const missed = n.hit === 'miss';
      g.globalAlpha = missed ? 0.25 : 1;
      if (!missed) { g.shadowColor = COLORS[n.lane]; g.shadowBlur = 12; }
      g.fillStyle = missed ? '#777' : COLORS[n.lane];
      rr(x, y - nh / 2, w, nh, nh / 2); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,.55)'; rr(x + 6, y - nh / 2 + 3, w - 12, nh * 0.3, nh * 0.15); g.fill();
      g.globalAlpha = 1;
    }
  }
  // bursts
  for (const b of bursts) {
    const k = b.age / 0.35, cx = left + (b.lane + 0.5) * laneW;
    g.strokeStyle = hexA(b.judge === 'perfect' ? '#ffffff' : COLORS[b.lane], 1 - k); g.lineWidth = 4 * (1 - k) + 1;
    g.beginPath(); g.arc(cx, hitY, laneW * (0.3 + k * 0.5), 0, 7); g.stroke();
    if (b.judge === 'perfect') for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + b.lane;
      g.fillStyle = hexA(COLORS[b.lane], 1 - k);
      g.fillRect(cx + Math.cos(a) * laneW * (0.3 + k * 0.7) - 2, hitY + Math.sin(a) * laneW * (0.3 + k * 0.7) - 2, 4, 4);
    }
  }
  // judgement text
  if (judgeText.age < 0.6 && state !== 'menu') {
    const a = 1 - judgeText.age / 0.6, y = hitY - laneW * 1.3 - judgeText.age * 30;
    g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = judgeText.judge === 'perfect' ? '#ffffff' : judgeText.judge === 'good' ? '#8ff7ff' : '#ff8a8a';
    g.shadowColor = '#ff6ad5'; g.shadowBlur = judgeText.judge === 'perfect' ? 16 : 0;
    g.font = `900 ${Math.round(Math.min(40, laneW * 0.42))}px system-ui, sans-serif`;
    g.fillText(judgeText.text, W / 2, y);
    g.shadowBlur = 0;
    if (judgeText.sub) { g.font = '800 14px system-ui, sans-serif'; g.fillStyle = '#cbbfe6'; g.fillText(judgeText.sub, W / 2, y + 26); }
    g.globalAlpha = 1;
  }
}
function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}

// ---------- loop ----------
function frame(nowMs: number) {
  requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.05, (nowMs - last) / 1000)); last = nowMs;
  for (let l = 0; l < LANES; l++) press[l] += dt;
  for (const b of bursts) b.age += dt;
  while (bursts.length && bursts[0].age > 0.35) bursts.shift();
  judgeText.age += dt;
  if (state === 'play') {
    const now = t();
    play.update(now);
    handle();
    // count-in
    const r = $('ready');
    if (now < 0) {
      const beat = 60 / play.song.bpm, n = Math.min(4, Math.floor((now + 4 * beat) / beat) + 1);
      r.hidden = false; r.textContent = n >= 1 ? String(n) : '';
    } else if (!r.hidden && !resumeTimer) r.hidden = true;
    $('progress').style.width = `${Math.max(0, Math.min(100, (now / length(play.song)) * 100))}%`;
    if (now > endAt) finish();
  }
  draw();
}
requestAnimationFrame(frame);

function handle() {
  for (const e of play.drain()) {
    if (e.type === 'ghost') { sfx('ghost'); continue; }
    if (e.judge === 'miss') {
      sfx('miss'); setLead(0.3);
      judgeText = { text: 'Miss', sub: '', age: 0, judge: 'miss' };
    } else {
      sfx(e.judge, e.lane); setLead(1);
      bursts.push({ lane: e.lane, judge: e.judge, age: 0 });
      const sub = e.judge === 'good' ? (e.delta > 0 ? 'late' : 'early') : '';
      judgeText = { text: e.judge === 'perfect' ? 'Perfect' : 'Good', sub, age: 0, judge: e.judge };
      if (e.combo > 0 && e.combo % 50 === 0) banner(`${e.combo} combo!`);
    }
  }
  $('score').textContent = String(play.score);
  const c = $('combo'); c.hidden = play.combo < 5; $('combo-n').textContent = String(play.combo);
}
function hit(lane: number) {
  if (state !== 'play') return;
  press[lane] = 0;
  play.tap(lane, t());
  handle();
}
function banner(text: string) { const b = document.querySelector('.banner') as HTMLElement | null; if (!b) return; b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

// ---------- flow ----------
function start(i = songIdx, d: Diff = diff) {
  songIdx = i; diff = d;
  store.setItem(`${K}.last`, `${i}:${d}`);
  play = new Play(SONGS[i], d);
  const lastNote = play.notes[play.notes.length - 1].t;
  endAt = lastNote + 2.2;
  clearTimeout(resumeTimer); resumeTimer = 0;
  if (!playSong(SONGS[i])) { fbStart = performance.now() / 1000 + STEP(SONGS[i]) * 16; }
  else resumeAudio();
  state = 'play';
  bursts.length = 0; judgeText.age = 9;
  hideAll();
  $('hud').hidden = false;
  $('song-name').textContent = `${SONGS[i].name} · ${DIFF_NAME[d]}`;
  handle();
  last = performance.now();
}
function finish() {
  state = 'over';
  $('ready').hidden = true;
  const s = SONGS[songIdx];
  const fc = play.counts.miss === 0;
  const grade = play.grade, prev = getBest(s.id, diff);
  const isBest = !prev || play.score > prev.score;
  const better = { score: Math.max(play.score, prev?.score ?? 0), grade: prev && GRADES.indexOf(prev.grade) > GRADES.indexOf(grade) ? prev.grade : grade, fc: fc || !!prev?.fc };
  saveBest(s.id, diff, better);
  $('end-title').textContent = fc ? 'Full combo!' : 'Song clear!';
  $('end-grade').textContent = grade;
  $('end-score').textContent = String(play.score);
  $('c-perfect').textContent = String(play.counts.perfect);
  $('c-good').textContent = String(play.counts.good);
  $('c-miss').textContent = String(play.counts.miss);
  const ms = Math.round(play.meanDelta * 1000);
  const timing = play.deltas.length >= 8 && Math.abs(ms) >= 15 ? ` · you hit ${Math.abs(ms)} ms ${ms > 0 ? 'late' : 'early'} on average` : '';
  $('end-text').innerHTML = `${s.name} · ${DIFF_NAME[diff]} · ${Math.round(play.accuracy * 100)}% · best combo ${play.maxCombo}${timing}<br>` +
    (isBest ? (prev ? `New best! (was ${prev.score})` : 'First clear!') : `Your best is ${prev!.score}.`);
  sfx('grade');
  if (isBest && prev) sfx('best');
  show('end');
}
function pause() {
  if (state !== 'play') return;
  if (play.done) return finish();   // every note is judged: keep the result
  state = 'paused';
  clearTimeout(resumeTimer); resumeTimer = 0;
  fbPausedAt = performance.now();
  pauseAudio();
  $('ready').hidden = true;
  show('paused');
}
function resume() {
  if (state !== 'paused') return;
  hideAll();
  // a short "Ready" before the music picks up again
  const r = $('ready'); r.hidden = false; r.textContent = 'Ready…';
  clearTimeout(resumeTimer);
  resumeTimer = window.setTimeout(() => {
    resumeTimer = 0;
    if (state !== 'paused') return;
    r.hidden = true;
    fbStart += (performance.now() - fbPausedAt) / 1000;
    state = 'play'; last = performance.now();
    resumeAudio();
  }, 900);
}

// ---------- overlays ----------
const OVERLAYS = ['menu', 'songs', 'how', 'paused', 'end'];
function show(id: string) {
  for (const o of OVERLAYS) $(o).hidden = o !== id;
  if (id === 'end') (document.activeElement as HTMLElement | null)?.blur();
  else ($(id).querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
}
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; }
function syncToggles() {
  const p = getPrefs();
  $('music-btn').setAttribute('aria-pressed', String(p.music)); $('music-btn').textContent = `♪ Music: ${p.music ? 'On' : 'Off'}`;
  $('sfx-btn').setAttribute('aria-pressed', String(p.sfx)); $('sfx-btn').textContent = `🔊 Sound: ${p.sfx ? 'On' : 'Off'}`;
}
function toMenu() {
  state = 'menu'; stopSong();
  clearTimeout(resumeTimer); resumeTimer = 0;
  $('hud').hidden = true; $('ready').hidden = true;
  let s = 0, cleared = 0;
  for (const so of SONGS) for (const d of DIFFS) { const b = getBest(so.id, d); if (b) { cleared++; if (b.grade === 'S') s++; } }
  $('records').textContent = cleared ? `Charts cleared ${cleared}/9 · S grades ${s}` : '';
  syncToggles();
  show('menu');
}
function openSongs() {
  if (state !== 'menu') { state = 'menu'; stopSong(); resumeAudio(); $('hud').hidden = true; $('ready').hidden = true; }
  const list = $('song-list');
  list.innerHTML = '';
  SONGS.forEach((s, i) => {
    const card = document.createElement('div'); card.className = 'song';
    const mins = Math.floor(length(s) / 60), secs = Math.round(length(s) % 60);
    card.innerHTML = `<div class="song-head"><b>${s.name}</b><em>${s.mood} · ${s.bpm} BPM · ${mins}:${String(secs).padStart(2, '0')}</em></div><div class="diffs"></div>`;
    const diffs = card.querySelector('.diffs')!;
    for (const d of DIFFS) {
      const b = getBest(s.id, d);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'diff'; btn.dataset.song = String(i); btn.dataset.diff = d;
      btn.innerHTML = `<span>${DIFF_NAME[d]}</span>` + (b ? `<em class="g">${b.grade}${b.fc ? ' ★' : ''}</em><em>${b.score}</em>` : `<em>${new Play(s, d).notes.length} notes</em>`);
      btn.addEventListener('click', () => { wake(); sfx('click'); start(i, d); });
      diffs.appendChild(btn);
    }
    list.appendChild(card);
  });
  syncOffset();
  show('songs');
  const lastPick = (store.getItem(`${K}.last`) || '').split(':');
  const focusBtn = list.querySelector(`.diff[data-song="${lastPick[0]}"][data-diff="${lastPick[1]}"]`) as HTMLElement | null;
  (focusBtn || list.querySelector('.diff') as HTMLElement | null)?.focus({ preventScroll: true });
}
function syncOffset() { $('off-val').textContent = `${offsetMs > 0 ? '+' : ''}${offsetMs} ms`; }
function nudgeOffset(d: number) {
  offsetMs = Math.max(-200, Math.min(200, offsetMs + d));
  store.setItem(`${K}.offset`, String(offsetMs)); syncOffset();
}

// Waking the audio while paused would run the song clock on without the player.
const wake = () => { if (state !== 'paused') unlock(); };
const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { wake(); sfx('click'); fn(); });
click('play', openSongs);
click('how-btn', () => show('how'));
click('how-close', () => { store.setItem(`${K}.seenHow`, '1'); toMenu(); });
click('songs-back', toMenu);
click('off-minus', () => nudgeOffset(-10));
click('off-plus', () => nudgeOffset(10));
click('pause', pause);
$('resume').addEventListener('click', resume);   // no click sound: the audio stays asleep until "Ready…" ends
click('restart', () => start());
click('quit', openSongs);
click('end-primary', () => start());
click('end-secondary', openSongs);
$('music-btn').addEventListener('click', () => { wake(); setMusic(!getPrefs().music); syncToggles(); });
$('sfx-btn').addEventListener('click', () => { wake(); setSfx(!getPrefs().sfx); syncToggles(); sfx('click'); });

// keyboard
const KEYMAP: Record<string, number> = { d: 0, f: 1, j: 2, k: 3, arrowleft: 0, arrowdown: 1, arrowup: 2, arrowright: 3 };
addEventListener('keydown', e => {
  wake();
  const k = e.key.toLowerCase();
  if (k in KEYMAP && state === 'play') { e.preventDefault(); if (!e.repeat) hit(KEYMAP[k]); return; }
  if (k === 'escape' || k === 'p') {
    if (state === 'play') return pause();
    if (state === 'paused') return resume();
    if (k === 'escape' && !$('how').hidden) { store.setItem(`${K}.seenHow`, '1'); return toMenu(); }
    if (k === 'escape' && !$('songs').hidden) return toMenu();
    if (k === 'escape' && !$('end').hidden) return openSongs();
  }
  if (!$('end').hidden && k === 'enter' && document.activeElement === document.body) { e.preventDefault(); $('end-primary').click(); }
});
// touch / mouse: tap a lane (anywhere in its column)
cv.addEventListener('pointerdown', e => {
  wake();
  if (state !== 'play') return;
  e.preventDefault();
  // a little give at the outer edges, but taps far outside the lanes don't count
  const x = (e.clientX - left) / laneW;
  if (x < -0.5 || x > LANES + 0.5) return;
  hit(Math.max(0, Math.min(LANES - 1, Math.floor(x))));
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pause(); pauseAudio(); }
  else if (state !== 'paused' && state !== 'play') resumeAudio();
});
addEventListener('blur', () => pause());

if (!store.getItem(`${K}.seenHow`)) { toMenu(); show('how'); } else toMenu();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

(window as unknown as Record<string, unknown>).__rhythm = {
  get play() { return play; },
  get state() { return state; },
  get endAt() { return endAt; },
  t, start, hit, WINDOW,
};
