<div align="center">
  <img src="web/icon.svg" width="80" alt="RhythmDNA logo" />
  <h1>RhythmDNA</h1>
  <p><strong>Understand your timing. Practise with purpose.</strong></p>
  <p>Local-first rhythm analysis and a personalized practice studio for musicians.</p>
  <p><a href="https://ananyakr93.github.io/RhythmDNA/"><strong>Open live demo →</strong></a> · <a href="#run-locally">Run locally</a> · <a href="#how-it-works">Architecture</a></p>
  <p><a href="https://github.com/Ananyakr93/RhythmDNA/actions/workflows/ci.yml"><img alt="Verification and deployment" src="https://github.com/Ananyakr93/RhythmDNA/actions/workflows/ci.yml/badge.svg" /></a></p>
</div>

## Overview

A metronome can provide a pulse, but it does not explain why a player speeds up during a difficult passage or loses the beat after a rest. RhythmDNA uses timing-event analysis and local audio processing to turn those deviations into targeted practice feedback. It supports singers, drummers, guitarists, pianists and general rhythm practice.

**Try it:** [ananyakr93.github.io/RhythmDNA](https://ananyakr93.github.io/RhythmDNA/) — no install or sign-in required. Use the visual tap mode to complete an exercise instantly, or opt into supported microphone and MIDI inputs.

## Features

| Workspace | What it does |
|---|---|
| Timing lab | Visual pulse, subdivisions, swing, silent bars, input timing, robust rhythm fingerprint and suggested drills |
| My Coach | Instrument and goal profiles, minute-long assessment, personalized daily plan and custom exercises |
| Practice Studio | Local audio import/recording, tempo curve, section annotations and loops, before/after and aligned ensemble comparisons |
| Rehearsal | Custom setlists, count-in, visual live-tempo warnings and mock-performance mode |
| Setup | Privacy, export/delete controls, theme, visual accessibility and calibration guidance |

## How it works

```mermaid
flowchart LR
    A[Tap / MIDI / Authorized audio] --> B[Capture timestamps and detect onsets]
    B --> C[Align events to chosen reference]
    C --> D[Estimate offset, drift and variation]
    D --> E[Explain timing patterns]
    E --> F[Recommend practice and compare attempts]
    F --> G[(Local browser storage)]
```

- **Algorithms:** Bounded one-to-one dynamic-programming alignment, robust estimation, onset detection, confidence-aware tempo estimates and sustained-drift warnings.
- **Architecture:** JavaScript ES modules, Web Audio API, IndexedDB, service worker and a standard-library Python local server. The deployed version is built into a static site; no backend or model download is necessary.
- **Groove and calibration:** Deliberate feel requires a user-chosen target/reference. Uncalibrated microphone timing is not assigned a precision score.

## Run locally

Requirements: Python 3 and a modern Chrome or Edge browser. No pip packages, Docker or paid APIs are required.

```bash
git clone https://github.com/Ananyakr93/RhythmDNA.git
cd RhythmDNA
```

- **Windows:** double-click `START_RHYTHMDNA.bat`.
- **Linux or macOS:** run `python3 scripts/serve.py`.
- Open `http://127.0.0.1:8766/` if the browser does not launch automatically. Keep the terminal open.

## Repository structure

| Path | Purpose |
|---|---|
| `web/` | Interface, timing algorithms, coaching and local audio processing |
| `scripts/` | Local server, single-response shell and static build |
| `tests/` | Automated algorithm and regression tests |
| `.github/workflows/` | Verification and Pages deployment |

## Verification

```bash
node --test tests/analysis.test.mjs tests/musician.test.mjs tests/studio-dsp.test.mjs
```

Node.js 22+ is needed only to run tests. All 37 algorithm tests passed, including timing alignment, analysis, practice planning, onset detection and live warnings. Native Windows Chrome end-to-end tests verified the main exercise and recording-analysis flows using automated timing and controlled numerical signals. In 100 seeded tempo simulations, 99 estimates were within 1 BPM of the reference. These are controlled validation results, not evidence of improved musical ability.

## Privacy and current limits

Audio analysis happens in the browser. Recordings and practice history are stored locally on the device, not sent to a server. History on the public demo is separate from localhost history. The default cue is silent; optional sound uses only user-supplied material. Microphone recording, MIDI and haptics depend on device/browser support and explicit permission. Weak, sustained or polyphonic audio may produce unreliable onset estimates; RhythmDNA is not a pitch transcriber, source separator or automatic judge of expressive intention. Real musician efficacy, physical microphone calibration, MIDI and phone haptics remain unverified.
