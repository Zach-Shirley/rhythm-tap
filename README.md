# Rhythm Tap

**Status: Finished (v1.1, December 2026).** Playable on desktop and phones, installable, plays offline.

A four-lane rhythm game. Notes fall in time with the music, and you tap each lane as its note reaches the glowing line. There are three original songs, all made in code, each with Easy, Normal and Hard charts. Chase a full combo and an S grade.

**Play:** https://zach-shirley.github.io/rhythm-tap/

![Rhythm Tap: notes falling down four coloured lanes toward the hit line](docs/screenshot.png)

## How to play

- Keys: **D F J K** or the **arrow keys** (← ↓ ↑ →). On a phone or tablet, tap anywhere in a lane's column.
- Hit a note as it crosses the line. Within 55 ms is **Perfect**, within 110 ms is **Good**. A note you let pass, or hit very late, is a **Miss**.
- Hits in a row build a **combo**. Every 20 in a row raises the score multiplier, up to ×2.5. A miss breaks the combo and the tune goes quiet for a moment until you hit again.
- The end screen gives a grade from accuracy: S (95%+), A, B, C or D, plus your Perfect/Good/Miss counts. Your best score and grade are saved for each song and difficulty.
- **Songs:** Sunny Steps (96 BPM, easy-going), Neon Hop (118 BPM, bouncy) and Turbo Petals (138 BPM, fast).
- **Timing setting** on the song list: if your hits keep showing "late", press +10 ms; if "early", press −10 ms. The end screen also tells you if you were early or late on average.
- P or Esc pauses (the song waits for a "Ready…" beat before it picks up again). Enter plays again from the end screen.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5521
npm test
npm run build      # base "/"
BASE_PATH=/play/rhythm-tap/ npm run build   # or: npx vite build --base=/play/rhythm-tap/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`. When previewing a base-path build, pass the same `BASE_PATH` to `vite preview`. The live site is built by GitHub Actions (`.github/workflows/pages.yml`) with `BASE_PATH=/rhythm-tap/`.

## How it works

Vite and TypeScript with no runtime dependencies, drawn on a canvas. Each song is written as data in `src/songs.ts`: a four-bar chord loop, two melodies and a song form. Both the music and the note charts come from that data, so every note you tap is a note you hear. `src/engine.ts` builds the charts (higher melody notes go to lanes further right; Easy keeps quarter notes spaced well apart, Hard adds double notes in the chorus) and judges taps. `src/audio.ts` plays the songs with Web Audio: drums, bass, pads, chord stabs and the lead are all synthesised and scheduled ahead on the audio clock. The game reads its time from that same clock, which keeps the notes locked to the beat, and pausing suspends the clock so nothing drifts. `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope.

## Verification

- `npm test` (10 tests): every chart is in time order, inside its song, on real lanes and on a melody note; harder charts have more notes and Easy notes are well spaced; every lane is used; songs last about a minute or more; a perfect player gets a full combo and an S; the Perfect/Good/Miss windows; untouched notes become misses; the wrong lane doesn't count; a sloppy player grades lower; early/late averaging.
- Headless Chromium (Playwright): how-to, menu, song list, a whole song of Sunny Steps played by a bot pressing the real keys (end screen, saved best), Space can't press an end-screen button, Enter restarts, pause freezes the song clock and resume carries on, idle notes turn into misses, the Hard chart of Turbo Petals, and phone portrait and landscape layouts with touch taps on the lanes. No console errors.
- A separate AI agent play-tested the live site in a browser (first visit, toggles, a full song played with real key presses, saved bests, ghost taps, misses, pause/resume/restart, timing setting, phone portrait and landscape with touch) and found no blocking bugs. Its fixes are in v1.1: taps far outside the lanes no longer count as a hit on the edge lane, lanes are wider on phones held sideways, and the song list fits a landscape phone without scrolling.
- Not tested: real phones, Bluetooth headphone lag (the timing setting is there for that), and how the music sounds on phone speakers.

## Known limitations

- Best scores are stored per device (localStorage). There's no online leaderboard.
- Bluetooth headphones add delay. Use the timing setting to line it up.
- There's no hold-note or slide-note type, just taps.

## Story

Part of Foundry's Arcade Classics set: quick, original takes on well-known genres for the Foundry Arcade, a hub of browser games aimed at roughly 11 to 13 year olds. Falling-note rhythm games are a familiar genre. Rhythm Tap's own pieces are its three songs, written note by note for this game, the charts built from those songs, and the neon look.

## AI assistance and Zach's role

Claude Code (Anthropic) wrote the code, songs, synthesised audio and tests. Zach Shirley chose to build a quick set of original genre games for his arcade, set the rules for originality and publication, and owns the project.

## Attribution

- No third-party assets. All music is original and generated in code. Fonts come from the visitor's own system.

## License

All rights reserved; source is public to read.
