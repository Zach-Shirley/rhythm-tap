// Three original songs written as data. The music player and the note charts are both built
// from this, so every note you tap lines up with a note you hear.
// Grids are sixteenth notes: 16 steps per bar. -1 is a rest.

export interface Song {
  id: string; name: string; bpm: number; mood: string;
  roots: number[];          // bass root per bar of a 4-bar phrase (MIDI)
  minor: boolean[];         // chord quality over each root
  a: number[][];            // melody A: 4 bars × 16 steps (MIDI or -1)
  b: number[][];            // melody B
  form: ('i' | 'a' | 'b' | 'o')[];  // intro, A, B, outro: each is 4 bars (songs start on A: the count-in is the intro)
  lead: OscillatorType;
}
const R = -1;
export const SONGS: Song[] = [
  {
    id: 'sunny', name: 'Sunny Steps', bpm: 96, mood: 'Easy-going', lead: 'triangle',
    roots: [48, 45, 41, 43], minor: [false, true, false, false],
    a: [
      [72, R, R, R, 76, R, R, R, 79, R, R, R, 76, R, R, R],
      [74, R, R, R, 72, R, R, R, 69, R, R, R, 72, R, R, R],
      [72, R, R, R, 77, R, R, R, 76, R, R, R, 74, R, R, R],
      [71, R, R, R, 74, R, R, R, 79, R, R, R, R, R, R, R],
    ],
    b: [
      [79, R, 77, R, 76, R, R, R, 74, R, 76, R, 77, R, R, R],
      [76, R, 74, R, 72, R, R, R, 69, R, 72, R, 74, R, R, R],
      [77, R, 76, R, 74, R, R, R, 72, R, 74, R, 76, R, R, R],
      [74, R, 72, R, 71, R, R, R, 67, R, R, R, R, R, R, R],
    ],
    form: ['a', 'b', 'a', 'b', 'a', 'o'],
  },
  {
    id: 'neon', name: 'Neon Hop', bpm: 118, mood: 'Bouncy', lead: 'square',
    roots: [45, 41, 48, 43], minor: [true, false, false, false],
    a: [
      [69, R, 72, R, 76, R, 72, R, 74, R, R, 72, R, R, 69, R],
      [72, R, 69, R, 65, R, 69, R, 72, R, R, 74, R, R, R, R],
      [76, R, 79, R, 76, R, 72, R, 74, R, R, 76, R, R, 79, R],
      [74, R, 71, R, 67, R, 71, R, 74, R, 76, R, 74, R, R, R],
    ],
    b: [
      [81, R, R, 79, R, R, 76, R, 77, R, 76, R, 74, R, 72, R],
      [74, R, R, 72, R, R, 69, R, 72, R, R, R, 65, R, R, R],
      [79, R, R, 77, R, R, 76, R, 79, R, 81, R, 79, R, 76, R],
      [74, R, 76, R, 77, R, 79, R, 81, R, R, R, 83, R, R, R],
    ],
    form: ['a', 'b', 'a', 'b', 'a', 'b', 'o'],
  },
  {
    id: 'turbo', name: 'Turbo Petals', bpm: 138, mood: 'Fast', lead: 'sawtooth',
    roots: [50, 48, 46, 45], minor: [true, false, false, false],
    a: [
      [74, R, 77, 74, 81, R, 77, R, 79, R, 77, 76, 74, R, 72, R],
      [72, R, 76, 72, 79, R, 76, R, 77, R, 76, 74, 72, R, 69, R],
      [70, R, 74, 70, 77, R, 74, R, 76, R, 74, 72, 70, R, 74, R],
      [69, R, 73, R, 76, R, 79, R, 81, R, 79, R, 76, R, 73, R],
    ],
    b: [
      [86, R, 84, R, 81, R, 77, R, 81, R, 84, R, 86, 84, 81, R],
      [84, R, 81, R, 79, R, 76, R, 79, R, 81, R, 84, 81, 79, R],
      [82, R, 81, R, 77, R, 74, R, 77, R, 81, R, 82, 81, 77, R],
      [81, R, 79, R, 76, R, 73, R, 76, 79, 81, R, 85, R, R, R],
    ],
    form: ['a', 'b', 'a', 'b', 'a', 'a', 'b', 'b', 'o'],
  },
];

export const STEP = (s: Song) => 60 / s.bpm / 4;
export const bars = (s: Song) => s.form.length * 4;
export const length = (s: Song) => bars(s) * 16 * STEP(s);
/** The melody note at a 16th step, following the song's form (intro and outro are drums only). */
export function melodyAt(s: Song, step: number) {
  const bar = Math.floor(step / 16), sec = s.form[Math.floor(bar / 4)];
  if (sec !== 'a' && sec !== 'b') return R;
  return (sec === 'a' ? s.a : s.b)[bar % 4][step % 16];
}
