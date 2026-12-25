# RhythmDNA

A local-first practice and timing analysis studio for musicians. RhythmDNA helps users identify tempo drift, rushed or delayed notes, inconsistent subdivisions, and problems returning after rests rather than just giving a single score.

## Run the app

**Requirements:** Python 3 and a modern Chrome or Edge browser. No pip packages, Node installation, Docker, cloud account or paid API is needed to run the app.

1. Download or clone this repository.
2. Windows: double-click `START_RHYTHMDNA.bat`.
3. Linux or macOS: run `python3 scripts/serve.py` from the project folder.
4. Open `http://127.0.0.1:8766/` if it does not open automatically. Keep the terminal open.

## Features

- **Timing lab:** Visual pulse, subdivisions, swing, silent bars, keyboard/touch capture, timing fingerprint and recommended drills.
- **My Coach:** Instrument and goal profiles, minute-long assessment, personalized daily plan, instrument-specific and custom exercises.
- **Practice Studio:** Import or optionally record your own audio locally, inspect onsets and tempo changes, annotate and loop sections, compare attempts and independently recorded aligned tracks.
- **Groove-aware feedback:** Compare against an explicitly chosen timing feel or reference rather than assuming every deviation is a mistake.
- **Rehearsal:** Custom setlists, count-in, live tempo monitoring and mock-performance mode with post-session feedback.
- **Privacy and accessibility:** Local history, export/delete controls, setup guidance, light/dark themes and responsive layout; no remote audio processing.

## How it works

| Component | Role |
|---|---|
| `web/` | Browser interface, exercise definitions, timing algorithms, Web Audio analysis and IndexedDB storage |
| `scripts/` | Standard-library localhost server and deterministic HTML shell builder |
| `tests/` | Automated timing, coaching and recording-analysis tests |
| `.github/workflows/` | Continuous integration |

The timing engine uses bounded one-to-one dynamic-programming alignment and robust estimation to distinguish timing offset, drift, subdivision errors and recovery after silence. The audio engine uses transient detection, confidence-aware tempo estimation and local section-level comparison. Live tempo warnings require sustained evidence. Separate-track comparisons require aligned recordings and an explicit reference.

## Developer verification

Run the following with Node.js 22 or newer (only needed for tests):

```sh
node --test tests/analysis.test.mjs tests/musician.test.mjs tests/studio-dsp.test.mjs
```

The 37 algorithm tests cover alignment, timing models, exercise planning, onset detection, tempo estimation, comparison and live warnings. The app was also tested end-to-end in Chrome on Windows using automated timing events and controlled numeric fixtures. These results do not establish real-musician efficacy or physical microphone/MIDI accuracy.

## Privacy and limitations

The default cue is silent. Optional audible cues and recordings use only audio supplied by the user. Microphone access and recording are opt-in, and uncalibrated microphone timing is not given a precision score. Audio onsets can be unreliable for weak or sustained sounds and polyphonic mixtures; no pitch transcription, source separation or automatic recognition of artistic intent is claimed. Physical microphone calibration, MIDI and phone haptics remain to be validated. User recordings and practice history stay on the local device.
