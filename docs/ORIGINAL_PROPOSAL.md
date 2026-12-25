# RhythmDNA — An adaptive rhythm coach that learns how a musician plays

**Category:** Music technology / digital signal processing (DSP) / real-time computing / applied ML  
**Difficulty:** Advanced (8/10, subjective) | **Planning estimate:** 7–9 weeks solo, 10–15 hours/week  
**Deliverable:** Browser-based real-time practice tool, offline analysis engine, adaptive exercise generator and evaluation suite.  
**Status:** Proposed, not implemented or benchmarked. Research checked December 2026.

## 1. What problem does it solve?

A metronome gives a musician a regular click. A rhythm-scoring app can tell them whether notes were early or late. However, an average score does not necessarily explain why a person struggles: they may rush a particular subdivision, get progressively faster, lose timing after silence, or intentionally play a swung rhythm. Simply telling a musician to practise more slowly is not very specific.

RhythmDNA records timing events while a musician plays a chosen rhythm pattern, estimates whether errors are stable or random, and generates a small practice exercise targeting the specific weakness. It then tests whether the improvement transfers to a pattern the musician has not practised before.

**Pitch:** A musical timing coach that diagnoses recurring timing patterns and measures whether a personalized exercise actually improves them, rather than just reporting a beat score.

**Users:** Drummers, guitarists, pianists, music teachers and beginners. MVP supports tapping, wired MIDI and microphone input for simple percussive patterns, not arbitrary polyphonic song transcription.

## 2. Existing tools and novelty

| Existing work | What it already offers | Proposed difference |
|---|---|---|
| Metronome apps | Regular beat, tempo and subdivisions | Use as baseline and practice guide |
| RhythmForge / GrooveCheck | Real-time timing feedback, early/late scoring, calibration and practice modes | Estimate persistent error patterns and test targeted exercises against matched generic practice |
| librosa onset detection | Detects note attacks from audio features | Build streaming detection, alignment and error interpretation |
| Groove MIDI Dataset / MAESTRO | Expressive drumming and aligned piano performances | Evaluate onset detection and build reference timing profiles, with instrument and license limits |

**Signature innovation: a transferable rhythm error fingerprint with confidence-aware adaptive exercises.** Model separate components for tempo drift, systematic subdivision bias, variability and recovery after silence. Condition the target on the user's selected style (straight/swing/custom reference), so intentional swing is not automatically penalized. Generate exercises that isolate the largest reliable error component, and use a held-out rhythm to see if improvement generalizes. Suppress feedback when microphone latency or onset confidence is unreliable.

Adaptive music education and timing analysis already exist. The proposed novelty is the specific interpretable fingerprint, controlled exercise selection and transfer evaluation; this is not proof that no similar coach exists. The research hypothesis is that targeted drills improve unseen-pattern performance more than equally long generic metronome practice.

## 3. Music and signal processing from zero

| Term | Meaning |
|---|---|
| BPM | Beats per minute; at 120 BPM one beat lasts 500 ms |
| Meter | Grouping of beats, e.g. 4/4 |
| Subdivision | Splitting a beat into smaller parts, e.g. eighth notes |
| Onset | Time a new sound/note begins |
| Swing | Unequal subdivision timing deliberately used in a groove |
| Drift | Gradual change of timing or tempo relative to the target |
| Jitter | Random timing variation |
| FFT | Fast Fourier Transform; converts a time-domain frame to frequency components |
| Spectral flux | Amount of spectral change between frames; useful for finding attacks |
| MIDI | Digital musical events such as note-on, note-off and velocity, not recorded sound |
| Latency | Delay between audio/event production and detection or output |

## 4. User experience

Illustrative report, not measured results:

```
Pattern: straight eighth notes, 100 BPM, 4/4
Measured: first subdivision +4 ms; offbeat -32 ms (early)
Tempo drift: +1.8 BPM per minute; timing spread: 18 ms
Confidence: high for MIDI; microphone scoring unavailable (uncalibrated)
Recommended drill: alternate quarter notes and offbeat taps, 4 bars each
Transfer test: new syncopated rhythm, 8 bars, same tempo
```

The tool explains that negative signed timing error means early; positive means late. For a swing target, expected offbeats are intentionally shifted, not scored against a straight grid.

Features:
- Pattern editor with original/public-domain rhythms, tempo, subdivisions, meter, swing ratio and silent bars.
- AudioWorklet-driven metronome and local tap/MIDI/mic capture, with device-specific calibration and confidence labels.
- Streaming onset detector, expected-vs-observed event alignment, live early/late visual indicator and final missed/extra note report.
- Error fingerprint dashboard: drift, per-subdivision bias, spread, recovery after silence and repeated mistakes.
- Adaptive exercises selected from a difficulty-tagged library; short pre/post transfer tests and progress history.
- Local-first practice data; export timings without raw audio. Optional consented research recording only.

## 5. Architecture

```mermaid
flowchart LR
 A[Pattern and tempo] --> B[AudioWorklet clock and click]
 C[Tap / MIDI / microphone] --> D[Timestamp and onset extraction]
 B --> E[Expected event grid]
 D --> F[Online event alignment]
 E --> F
 F --> G[Timing fingerprint]
 G --> H[Adaptive exercise selection]
 H --> A
 G --> I[Session history and reports]
 I --> J[Optional offline training/evaluation]
```

Real-time audio must not depend on network calls. Run onset detection on an audio worklet or worker with bounded buffering; UI renders batches on the main thread. Analyze sessions locally, with optional backend only for opt-in sync and aggregate evaluation.

## 6. Methodology — algorithms you implement

### A. Scheduling a precise beat (OS and DSP)

Use the audio sample clock, not JavaScript `setInterval`, to schedule clicks. Generate original short click signals at sample positions calculated from tempo and pattern. At 48 kHz and 120 BPM, a quarter-note spacing is 24,000 samples. AudioWorklet processes blocks on a rendering thread; keep callbacks short, avoid allocations and blocking calls. Maintain bounded ring buffers; send timestamps/events to a worker/main thread asynchronously. Measure callback and visual delay separately.

### B. Microphone onset detection

Start with amplitude envelope and adaptive threshold as baseline. Implement short-time Fourier transform (STFT): window audio with Hann window, compute FFT of e.g. 1024 samples with hop 256 at 48 kHz (hop ~5.3 ms; window ~21.3 ms). Use positive spectral flux between frames, adaptive median threshold, peak picking and refractory period. Causal detection incurs window and peak confirmation delay; distinguish event timestamp estimate from time feedback is delivered. Use headphones or MIDI for reliable scoring; metronome bleed can create false onsets. Compare to offline librosa, not as a live engine. If confidence is low, do not score that segment.

### C. Clock and device calibration

For wired MIDI/taps, map timestamps to the audio context clock and check drift. For microphone, estimate round-trip latency using scheduled test clicks and captured loopback under a deliberate calibration mode. Round-trip delay is not necessarily individual input/output latency; calibrate the combined timing reference and report residual uncertainty. Repeat calibration, check variance and reject unreliable routes (especially Bluetooth). Do not pretend to distinguish intentional timing from device delay without reliable calibration. Separate human reaction from hardware measurement; use hardware loopback or synthetic signals for validation.

### D. Event alignment (DSA)

For a known pattern, maintain expected onset grid. Use a bounded dynamic-programming sequence alignment (similar to edit distance) with costs for matched timing deviation, missed notes and extra notes. Restrict matches to a tempo-relative window; avoid assigning two hits to one target. Complexity O(nm) for full sequences, O(nw) for a band of width w; streaming uses bounded lookahead and revises provisional matches, while final report uses full offline alignment. Compare with nearest-beat matching, which can fail when a note is missed or duplicated. Include ties and silence explicitly.

### E. Timing fingerprint (ML/statistics)

For matched event j, residual e_j = observed onset - target onset after calibration. Fit an interpretable robust model:

```
e_j = intercept + drift * elapsed_time + subdivision_effect[j]
      + post_silence_effect[j] + residual_j
```

Choose a reference subdivision or sum-to-zero constraints to avoid redundant parameters. Use robust regression (Huber), minimum sample counts, uncertainty by resampling bars and median absolute deviation for variability. Tempo drift in milliseconds/second can be converted to an approximate BPM slope only with a stated clock/tempo model; avoid misleading unit conversions. Start with fixed-tempo training and selected swing ratios. Estimate timing tendencies, not subjective musical quality. For expressive reference practice, learn a template from selected reference MIDI performances, keeping musical style explicit and separate from mistakes. Do not train a classifier to infer artistic intention without labels.

### F. Adaptive drill selection

Create 20–30 original drills tagged by rhythmic skill, subdivision, tempo and silence length. Rule baseline: pick the largest confident error and select a drill at current feasible difficulty. Adaptive policy maintains per-skill performance estimate, uncertainty and recent repetition; prioritize expected improvement and avoid excessive repetition. Start with Bayesian-style shrinkage or simple weighted updates, not reinforcement learning on scarce data. If enough independent consented sessions exist, compare a contextual bandit to rules; reward improvement on a standardized held-out test, not time spent in the app. Evaluate matched practice duration and difficulty. Reset/adjust on fatigue or low confidence; user controls tempo.

### G. Database and networking

Local IndexedDB stores `sessions`, `patterns`, `events`, `calibrations`, `fingerprints`, `exercise_attempts` and `transfer_tests`. Use stable IDs, schema versioning and transactional writes. Index by session and date, avoid storing continuous raw audio by default. Optional PostgreSQL/FastAPI backend uses authenticated HTTPS and idempotent batch uploads of opted-in event summaries; real-time processing remains offline. If adding collaboration, use WebSocket only for sending delayed feedback/teacher notes, not a promise of internet-synchronized live music.

## 7. Industry stack

| Tool | Why |
|---|---|
| TypeScript, Web Audio API, AudioWorklet | Browser-native low-latency processing; installable progressive web app |
| Web MIDI API (supported browsers) | Reliable digital events, fewer microphone ambiguities |
| Rust + WebAssembly (optional) | Fast DSP routines, portable compiled implementation after profiling |
| Python, NumPy, librosa, SciPy | Offline algorithm research, signal analysis and reference comparisons |
| scikit-learn | Robust regression and optional adaptive models |
| IndexedDB, optional PostgreSQL | Local-first data and optional structured analytics |
| React/Vite, Canvas/SVG | Small timeline visualizations and controls |
| Playwright, pytest, GitHub Actions | Browser tests, DSP tests, reproducible builds |

Use browser secure context and permission checks for microphone/MIDI; support graceful fallback. No need for deep learning or source separation in MVP. Only add ONNX/TFLite if a learned detector has proven better and runs within real-time latency constraints.

## 8. Data and evaluation

- Generate synthetic audio from original click/percussion samples, with known event timing, missing/extra hits, swing, noise and timing drift. Ground truth is exact sample indices. Use a variety of sounds and independent noise seeds; no copyrighted song distribution.
- [Groove MIDI Dataset](https://magenta.withgoogle.com/datasets/) offers expressive tempo-aligned drumming data; use appropriate subset for style templates and MIDI timing. Synthesized audio may differ from microphone recordings. [MAESTRO](https://magenta.withgoogle.com/datasets/maestro) has aligned piano audio/MIDI and a noncommercial share-alike license. Use only selected excerpts for noncommercial research under terms, not whole dataset; verify terms for models/redistribution. Piano onset labels are not rhythm-intention labels.
- Collect a small consented set of original taps/MIDI/mic performances from 5–10 volunteers if feasible. Split by performer and device; never split fragments of the same session across train/test. Prefer synthetic and MIDI-first for reproducibility, disclose lack of musician validation if not available.

| Evaluation | Baseline | Aspirational target (not achieved) |
|---|---|---|
| Onset precision/recall/F1 | amplitude threshold; offline librosa | F1 >= 0.90 at +/- 25 ms on held-out clean percussive audio; report noisy cases separately |
| Timestamp accuracy | uncalibrated events | median absolute error <= 20 ms in supported wired routes, verify against ground truth |
| Feedback delay | offline processing | p95 <= 100 ms in tested supported configuration, measure end-to-end |
| Alignment | nearest target | lower miss/extra classification error on synthetic missed/extra notes |
| Fingerprint recovery | mean absolute timing error | detect injected drift/bias and estimate error with confidence intervals |
| Learning transfer | equally long generic practice | compare improvement in unseen pattern; no promised effect size with small pilot |

For a pilot, randomly assign or counterbalance targeted and generic sessions, use distinct comparable exercises, keep tempo/duration equal, predefine primary outcome (change in median absolute timing error or specific bias), collect consent, report individual effects and uncertainty. Small pilot is exploratory, not definitive educational proof. Include calibration failures, browser/device differences and intentional style mismatch as limitations.

## 9. Roadmap and scope

| Week | Deliverable |
|---|---|
| 1 | Learn rhythm basics, audio clocks, Web Audio; original pattern generator and metronome |
| 2 | Tap/MIDI capture, timestamp mapping, event alignment and tests |
| 3 | Microphone onset detector and calibration; synthetic benchmark |
| 4 | Fingerprint regression, uncertainty and timeline visualization |
| 5 | Drill library, adaptive selection and held-out tests |
| 6 | Session persistence, browser tests and performance profiling |
| 7 | Complete benchmark, installable PWA, documentation and demo |
| 8–9 | Optional consented pilot, style templates, WebAssembly optimization |

MVP: tap/MIDI mode, straight and swung patterns, three interpretable error components and targeted drill/transfer test. Microphone is a milestone contingent on calibration quality. Stretch: instrument-specific onset models, reference groove alignment and teacher mode. Avoid arbitrary song chord recognition or full polyphonic transcription until the rhythm project is complete; those are separate research problems.

## 10. Repository and recruitment presentation

```
rhythmdna/
  web/src/audio/       # sample-clock scheduling, capture, DSP
  web/src/alignment/   # online/offline sequence matching
  web/src/coach/       # fingerprint, exercise policy
  web/src/storage/     # local session DB
  research/           # offline tests and model experiments
  fixtures/           # original patterns and synthetic audio generator
  benchmarks/         # results, device details, split manifests
  docs/               # signal flow, calibration limits, licenses
```

Demo: play an intentionally early offbeat pattern and show signed residuals. Switch to a swing target and show why intentional uneven subdivisions are not automatically mistakes. Introduce a missed note; compare greedy and DP alignment. Generate a targeted exercise and demonstrate how the transfer test is scored, without claiming that a single demo proves learning efficacy. Show the DSP latency benchmark, test suite and offline operation.

| Core subject | Implementation |
|---|---|
| OS | real-time callback scheduling, threads, ring buffers, latency and resource limits |
| DSA | dynamic programming, queues/ring buffers, sequence matching |
| AIML | robust regression, uncertainty, skill-state estimation, adaptive selection |
| DBMS | IndexedDB schema, indexes, transactions, optional SQL backend |
| CN | HTTPS APIs, batch sync, retries, WebSocket extension; network is not the core |
| DSP / math | FFT, STFT, spectral flux, sample rates, statistics |

Interview questions: Why does setInterval cause unreliable clicks? Why use FFT? What is the time-frequency tradeoff? Why isn't nearest-beat matching sufficient? What distinguishes a systematic bias from a random mistake? Why can't the tool infer intention reliably? How do you measure real-time latency? Why use held-out rhythm tests?

**Resume template:** Developed a local-first rhythm coach with real-time spectral-flux onset detection, dynamic-programming event alignment and adaptive timing-error exercises; achieved [measured F1] and [measured feedback latency] on [test configuration].

## 11. Feasibility, privacy and sources

CPU-only, laptop microphone or wired MIDI optional. No need to download the full MAESTRO corpus or large neural models; generate small synthetic fixtures, use selected licensed data and keep audio out of Git. Device calibration is the largest technical risk; ship reliable tap/MIDI mode before microphone scoring. No raw audio leaves device by default; explicit consent for research capture, retention limits and delete/export controls. Do not make claims about musical aptitude or disability.

1. [AudioWorklet, MDN](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet) and [W3C Web Audio specification](https://www.w3.org/TR/webaudio/) — audio processing and scheduling architecture.
2. [librosa onset detection](https://librosa.org/doc-playground/main/onset.html) — conventional onset methods and offline baseline.
3. [Magenta datasets](https://magenta.withgoogle.com/datasets/) and [MAESTRO](https://magenta.withgoogle.com/datasets/maestro) — reference data and license details.
4. [RhythmForge](https://apps.apple.com/us/app/rhythmforge-rhythm-trainer/id6766515741), [GrooveCheck](https://www.metronomekit.com/features/rhythm-trainer/), [jAMSKOOL](https://jamskool.com/rhythmtrainer/) — existing timing feedback and practice products; avoid claiming those features alone as novel.
5. [MDN Web MIDI API](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API) — browser event access and support caveats.
