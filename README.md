# RhythmDNA — Enhanced musician studio

**New: My Coach, instrument drills, daily plan, setlist/mock mode, explicit groove reference, Practice Studio, local recordings, attempt and separate-track ensemble comparison, setup and privacy controls.**

Read [the musician workflow](docs/MUSICIAN_WORKFLOW.md) for a complete step-by-step guide and [the Studio DSP](docs/STUDIO_DSP.md) for model assumptions, confidence and numeric tests.
**Local-first, confidence-aware timing analysis and adaptive visual rhythm practice.**

A metronome provides a pulse, but a musician may be consistently early on subdivisions, drift over time, or struggle after silence. RhythmDNA separates these effects rather than claiming a general musical score. It is a working browser MVP, not a clinically or pedagogically validated coach.

![Actual local browser UI](evidence/01_practice.png)

## Start
Windows: extract the folder, double-click START_RHYTHMDNA.bat. Requires Python 3 only. Linux/macOS: run python3 scripts/serve.py from the project folder. The loopback-only server opens http://127.0.0.1:8766/; no internet required. Use modern Chrome/Edge. If the port is occupied, close the prior server; choose another port only if necessary (browser-local history is origin-specific).
 
Windows reliability update: the loopback server ships a single-response app shell built from canonical source modules and CSS, while keeping the optional AudioWorklet and service worker separate. This avoids failed parallel asset connections observed on Windows. JavaScript MIME types are explicit, and service-worker installation caches the core page with bounded retries. Python 3.13 and actual installed Chrome passed two independent full end-to-end browser retests. See [Windows evidence](evidence/windows-native-validation.md).

The default is a silent visual counting drill. Follow the target ring and press Space/tap screen. Select meter, subdivisions, straight or unequal swing target, silent bars, and a basic count variant; one-bar count-in before capture. The program uses monotonic time or the audio context clock, never a setInterval count as timing ground truth. A locally cached service worker allows offline app-shell reload after first successful launch; tested in desktop browser. A physical Samsung installation was not tested; the mobile responsive/touch browser viewport was automated on desktop Chromium.
 
## Inputs and safety
1. **Tap/keyboard** (tested end-to-end): pointer and keyboard event timestamps. A visual cue's render latency and human reaction are not separately calibrated. The reported residual is against the scheduled reference, not hardware-only delay.
2. **Wired MIDI** (implemented, no physical device available): Web MIDI permission, incoming note-on velocity > 0; records event timestamp only. Multi-key notes close together are collapsed by 12 ms debounce; intended for simple monophonic onset-timing exercises, not polyphonic transcription.
3. **Microphone** (implemented FFT/spectral flux AudioWorklet, module registration tested; actual microphone/device capture not tested): user explicitly enables mic, local worklet detects attacks without recording audio or monitoring microphone sound to speakers. Permission may be denied. For uncalibrated mic the report gives target/detection counts only, not matched accuracy. Weak detections, hidden page, stopped route and failed calibration can withhold score.
4. **Optional user-owned click file:** pick one short authorized existing click, 5–350 ms and ≤2 MB. The app decodes your file in memory and schedules basic pulse repetitions directly at AudioContext times. No sound asset, composition, protected recording, synthesized metronome or generated audio is distributed. Core works without sound.
 
### Microphone loopback
Connect mic, load your own click, then Calibrate loopback. Eight repetitions of the provided file are scheduled 700 ms apart; capture transient timestamps and calculate median offset and robust spread. Too few detections, excessive signal variation and extra competing detections reject calibration. Offset is combined output/input/acoustic/detector delay, **not** pure microphone latency. The source may change when switching speaker/headphones; recalibrate and ensure output click is acoustically isolated from the input in practice. The same-route/no-bleed checkbox is a user assertion, not a hardware guarantee. Default visual-only microphone timing remains unscored because audio loopback delay isn't interchangeable with visual display latency. Calibrated mic timing stays provisional; if uncertain, don't score. Do not use Bluetooth for precision experiments without confirming stability.
 
## Components
- web/src/patterns.mjs: basic visual count targets, swing ratios, silent bars, 24 tagged drills, recency-aware policy, matched transfer setup.
- web/src/analysis.mjs: bounded O(nm) edit alignment (≤512 events per sequence), missed/extra classification; Huber IRLS with bar-block bootstrap, signed drift ms/s, subdivision differences, recovery-after-rest, residual MAD; stable-direction error selection.
- web/src/dsp.mjs: 1,024-sample Hann-window radix-2 FFT, 256-sample hop, positive spectral flux, adaptive median/MAD threshold, local peak confirmation, refractory window. Numeric sample processing; no generation.
- web/src/worklet.mjs: AudioWorklet detector posts timestamps/quality and input-level estimates, outputs zeros.
- web/src/storage.mjs: IndexedDB transactional session history, local export/delete. Histories and timing summaries are not uploaded; no continuous audio saved by the timing analyzer. The separately opted-in Practice Studio recorder stores user-authorized audio locally.
- web/src/app.mjs: controller, visual cue clock, optional existing click scheduling, microphone/MIDI device paths, report UI, transfer-check comparison.
- tests: 11 Node algorithm tests and Playwright real browser keyboard/touch acceptance. research: reproducible numeric benchmarks. benchmarks: raw JSON results. evidence: measured logs and actual screenshots.
 
## Verify (optional developer path)
Core needs no Node/npm deps. Node 18+:
    node --test tests/analysis.test.mjs
    node research/benchmark.mjs
 
Browser re-test: Python 3, playwright package and Chromium browser installed. Start server at port 8766 without auto-open in one terminal. In another:
    python -m pip install playwright
    python -m playwright install chromium
    python tests/browser.py
 
Set CHROMIUM to a locally installed Chromium executable path if desired. Tests launch actual browser interactions (not injected observations). The automated key presses are **not** musician performances or calibrated device latency.
 
## Research evidence
See BENCHMARKS.md. Numeric impulse arrays test FFT/onset processing without rendering sound; synthetic timestamp fixtures test alignment/fingerprint; recorded browser interactions test user journey. No musician study, no physical mic or MIDI calibration, no external audio corpus, no general-purpose song transcription. No claim of detector superiority versus amplitude baseline, or of personalized drills improving users.
