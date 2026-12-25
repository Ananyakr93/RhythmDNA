# RhythmDNA — Musician workflow (enhanced)
 
## Start in one click
Extract the complete ZIP and double-click START_RHYTHMDNA.bat. It uses a working Python 3 installation; no packages, Node, paid API, Docker or cloud service are needed. Open http://127.0.0.1:8766/ on your laptop. Keep the terminal open. Stop the prior server if port 8766 is occupied. Profiles and history are origin-specific. A rare Windows connection allocation failure before the HTML arrives may require Refresh; the app bundles the shell into one response to minimize that risk.

The default Practice lab is still available. No music, song score, copyrighted sample, generated audible cue or synthesized musical beat is bundled. Use the visual pulse, supported optional vibration, or your own authorized short click file. You may play or upload your own material.

## 1. My coach
- Enter Voice, Piano, Drums, Guitar or Other, experience level, and the skill you want to focus on. Save the profile.
- Load the 60-second assessment (48 BPM, 12 bars in four counts, one target per beat). Wait for the count-in. Tap Space/pad, or configure a compatible input in Setup. Complete the full minute. This measures timing only—not tone, singing pitch, technique or a general musical ability.
- A complete, scored assessment updates the daily routine from its actual recommendation. Unscored or partial results do not create a precise weakness claim.
- Complete warm-up, instrument-focused and transfer steps; the check mark appears only when a complete scored session has been recorded. The transfer uses altered count targets with the same basic settings and may have a different target count. For a matched equal-count protocol, choose Matched transfer setup in Practice lab before the baseline, then Load unseen transfer.
- Select from 20 additional instrument-specific drills alongside the 24 original visual drills. They use simple counting guidance, not supplied melodies.
- Save current Practice lab settings under a custom title and song/skill group. Search by title/group; load, edit current settings and Update loaded exercise, add to setlist, or delete its entry.

## 2. Practice / performance
- Configure tempo, meter, subdivisions, bars, swing and silent bars as before. Choose a one, two or four bar hands-free count-in.
- Practice offers provisional live feedback. Rehearsal retains cues. Mock performance hides live timing/error/count feedback and shows the report only after completion. The app refuses view changes while a timing session is active.
- Glance mode enlarges the performance area. Enter starts, Space captures taps, Escape finishes early and G toggles glance mode when no input control has keyboard focus.
- Choose a declared intentional feel (on, ahead, behind). Set its magnitude. The original report measures the actual reference grid; the detective panel compares observed deviations with the declared intent. It never guesses a musician's artistic intention.
- Live tempo is provisional; it needs regular, sufficiently supported events and uses sustained changes only. Irregular patterns/rests, extreme subdivision rate, sparse/uncertain or stale input can suppress it. The microphone route remains unscored under the original calibration rules.
- After completion, Fingerprint includes actual matched/missed/extra events, median signed timing, robust variability, worst bars and focused next step. Beginner mode emphasizes plain words; Advanced shows the original detailed residual chart/Huber estimates and intervals.
- Exact same-exercise comparison filters complete scored sessions by exercise ID, instrument, input mode, confidence, clock cue status (hardware route itself is not known), configuration and declared feel. This is descriptive, not proof of learning efficacy.

## 3. Rehearsal and mock setlist
- Build a setlist using the current setup or Add to set from instrument drills/custom library. Give each section a title from your own practice repertoire.
- Reorder, remove, select rehearsal or mock. Load first section then start. After each result use Next setlist exercise. Reports and any separately opted-in recordings are local individual attempts.

## 4. Private Practice Studio
Import an authorized audio file (50 MB file maximum, 180 seconds decoded maximum). Local compressed audio format support depends on your browser. The decoder checks duration and uses a bounded internal sample rate. No network uploads or external model calls.
- Alternatively, enable the explicit recording consent and select Start local recording; browser permission is still required. Stop recording, review, then save it locally if desired. Recording stops at three minutes. The separate checkbox in Practice lab opts into a private local performance recording of that timing session; it is not on by default.
- The audio player plays your own material. Add time-stamped annotations, replay from reported sections, jump to suspected deviations, and choose a loop range. You may analyze only that range. Looped audio is just replay of the supplied material.
- Enter target BPM (0 for estimation), subdivisions and known first beat; explicitly confirm a known reference. Alternatively enter strictly increasing known onset reference times in seconds. Supply known capture latency offset if available (positive milliseconds are subtracted). If the reference is unknown, leave the phase unconfirmed. Absolute ahead/behind cannot be inferred from audio alone.
- The detector identifies transient onsets heuristically. Estimated tempo, confidence, drift/tempo change, candidate ambiguity, section/transition summaries and chosen-feel residuals appear in Performance Detective. Time estimates are not calibrated instrument hardware measurements; weak/breathy/noisy/continuous sources can be missed. Review the displayed warnings.
- Save multiple attempts. Compare two under the same explicit reference settings; positive reduction means a smaller measured error, not proven learning benefit.
- For ensemble mode, upload separately recorded synchronized tracks, select 2–8, choose the reference and provide known offsets if necessary. The model compares common events with a robust lag estimate; it cannot automatically isolate instruments from a mixed recording or determine who caused a lag.
- Export an analysis JSON, comparison, ensemble report, saved audio or local metadata. Audio export is your own supplied/recorded bytes only.

## 5. Setup and local data
- Light/dark themes, larger/ring/reduced-motion/high-contrast visual cues, Beginner/Advanced analytics, optional vibration only if the browser supports it.
- Input wizard opens tap, wired MIDI, or microphone setup. Hardware access requires a separate explicit browser permission at the Enable button. The original loopback calibration uses only a user-provided short click and requires the unchanged route/isolated cue. Without it the mic timing remains unscored.
- Timing history (existing IndexedDB database) is preserved; Studio uses a separate local IndexedDB database for preferences, exercise/setlist, annotations and audio recordings. The app does not read or write outside browser storage.
- Delete a Studio attempt to remove its local recording/annotation/analysis. Delete all studio data removes that database's records but not your existing timing journal. Delete local history in Session journal removes original timing history. Exported files outside the browser are separate copies and are not removed automatically.

## What is verified and what remains
See evidence/ENHANCED_WINDOWS_VALIDATION.md and docs/STUDIO_DSP.md for exact tests. No real musician efficacy study, physical Samsung vibration, real microphone, wired MIDI or calibrated hardware latency validation is claimed. The default silent visual drill remains the easiest reliable way to begin.

