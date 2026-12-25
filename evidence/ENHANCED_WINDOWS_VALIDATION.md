# Enhanced RhythmDNA: native Windows acceptance (2026-12-25)

All browser checks used the actual installed Chrome on the user's Windows laptop with isolated disposable profiles, no personal browser history inspected, no global installs/settings changed. The test server used port 18844 to avoid the original in-use port 8766. The final launcher remains the original one-click START_RHYTHMDNA.bat with default port 8766.

## Verified user flows

- Original native browser regression after enhancements and final versioned launcher URL: 32 actual keyboard events, 32 matched, report/export, persistence/reopen, original drill and transfer load, mic/MIDI guards, offline service-worker reload, one real emulated touch event and partial report, 2-session history export; zero JS runtime exceptions.
- Full native enhanced browser flow: profile Voice/Intermediate/re-entry, 20 instrument-specific drills, one-minute actual 48 BPM assessment (48 actual events and 48 matched), actual scored session updates personalized daily plan. Dark theme, reduced-motion cues, consent wizard, exercise save/edit/filter/load, setlist two sections, mock feedback hidden with two-bar hands-free count-in, glance mode, 8 of 8 actual mock events matched, next setlist section, second compatible capture and longitudinal comparison. Persistence verified after reload.
- Practice Studio: explicit recording consent guard. Two temporary numerical transient WAV fixtures (not music, no audible playback) in an isolated browser; real file-picker path, browser decoding, annotations, loop at 1–1.6 seconds, analysis, save, two-attempt comparison and separate-track ensemble using chosen reference, analysis JSON and metadata export. 22 detected out of 22 known numerical attacks; estimated 120.27 BPM for target 120. These are controlled numeric-fixture measurements only, not human performance or real instrument validation.
- Mobile browser viewport 390 px with emulated touch, coach and studio no horizontal page overflow. Local studio-data deletion left the three actual timing sessions in the journal. Zero JavaScript runtime exceptions for the integrated acceptance.
- Actual Chrome MediaRecorder path tested with an isolated fake input containing only numerical transient test data: standalone local recording, stop/save/decode (2.52 seconds), and opt-in timing session recording automatically saved (8 actual timing events). No real microphone accessed or real user permission changed. No claim about physical microphone quality, devices, or route latency.

## Tests and research evidence

37/37 Node tests passed: 11 original timing/FFT/calibration, 4 instrument-planning/assessment/comparability/mistake-group tests, 22 Studio DSP tests. The DSP module has its own native randomized benchmark and limitations in docs/STUDIO_DSP.md. In particular, 99/100 controlled jittered tempo trials were within 1 BPM; weak transients under difficult noise can fail. Onset analysis is not pitch/transcription or automatic musical-intention inference. Confidence is a heuristic support indicator, not a calibrated probability.

Reproduce using the separate test scripts in tests/:
- node --test tests/analysis.test.mjs tests/musician.test.mjs tests/studio-dsp.test.mjs
- windows_browser.py — original workflow
- windows_enhanced_browser.py — full integrated enhanced workflow including the complete 60-second assessment
- windows_studio_browser.py — independent decoded numerical test-fixture workflow
- windows_recording_browser.py — fake-device MediaRecorder validation only
- windows_legacy_history.py — actual v1 fixture read/reopen/export with zero runtime exceptions

Set CHROMIUM if installed Chrome is elsewhere; set RHYTHMDNA_URL to the local test URL. The CDP scripts create dedicated browser profiles and require no pip packages. Automated timed events are not human performance evidence. The numeric WAV fixtures exist only as temporary test data, are not bundled or played audibly, and are not musical content. No copyrighted score, backing track, song excerpt or generated music included.

Screenshot evidence: enhanced-coach.png, enhanced-mock-report.png, enhanced-audio-studio.png, enhanced-ensemble.png, enhanced-mobile-coach.png, enhanced-regression-*.png. The baseline v1 screenshots are kept separately.

## Verified fixes and limits
Native testing exposed a section-loop boundary issue; fixed with a bounded timer in addition to playback timeupdate. Verified independent and integrated rerun. The standard-library single-response shell retains original source modules and avoids parallel-asset Windows socket collisions. The normal launcher uses a versioned query to bypass a stale old cache while preserving the same origin/IndexedDB. Service-worker navigation is network first with the cached local shell as offline fallback, tested on the final versioned URL. No browser data is forcibly reloaded or deleted on upgrade.

Physical Samsung device/haptics, real recording microphone and its permissions, wired MIDI, microphone-loopback calibration, singing pitch, instrument-specific tone or efficacy are not validated. User-supplied audio can be replayed locally; no source separation or genre/intent guess. The original unscored-mic safety remains.

