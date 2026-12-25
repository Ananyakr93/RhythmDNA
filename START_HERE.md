# RhythmDNA — Start here

## What does this do?
Think of a timing coach. You follow a visual cue and tap. Instead of giving only a score, RhythmDNA tries to identify **why** you were consistently early or late, whether you get faster/slower, whether offbeats are systematically different, whether your timing becomes inconsistent, or whether you struggle to return after a rest. It recommends a basic count drill and offers a different timing grid to check whether a change carries over. A single practice session is NOT proof of learning improvement.

## Run on Windows
1. Extract the whole ZIP into a new folder.
2. Double-click **START_RHYTHMDNA.bat** (requires Python 3; no pip, Node, paid API, GPU or Docker).
3. Chrome/Edge should open the local address **http://127.0.0.1:8766/**. If not, copy that address from the terminal. Keep the terminal open.
4. Choose tempo (start at 75–90 BPM), 4 counts, 4 or 8 bars and one or two subdivisions. Select tap mode.
5. **Start session**; wait for a one-bar count-in. Tap Space or the large tap pad every time the ring pulses and shows TAP TARGET. Do not tap during silent bars. At completion open the report.
6. View missed/extra events, signed deviations, residual spread and robust estimates. Use the recommended drill. For a matched transfer protocol, choose **Matched transfer setup** before the baseline (skip-first → skip-last; same target count).
7. Export your actual timing JSON or open Session journal. Delete history only if you choose.

The default cue is SILENT. No generated audible click or musical material is bundled. You can optionally load your own authorized single click audio (5–350 ms, up to 2 MB); the app uses the existing short file as a pulse reference. No audio is recorded or uploaded.

## Enhanced musician workflow
Open **My coach** to save your instrument and goal, load the 60-second assessment, and follow your personal daily plan. Try the instrument-specific and custom exercises, then make a rehearsal or mock setlist. Use **Studio** only with your own authorized audio to replay/annotate sections and compare attempts or separate synchronized tracks. Optional local recording is off by default. Use **Setup** for consent, preferences and deletion/export controls. Read **docs/MUSICIAN_WORKFLOW.md** for every feature, exact limitations and safe use.

## Other inputs
- MIDI: Connect a wired controller in a compatible Chrome/Edge browser. Select MIDI, Enable MIDI, grant permission, and then begin. Note-on event times only; pitch/velocity aren't saved. If unsupported use tap mode.
- Mic: Select microphone, Enable microphone and grant permission. You will see signal level and detected attack counts. Timing precision remains unscored by default. Calibration requires your own authorized short click, stable output/input route and isolated cue in practice. To score, use loopback calibration and explicitly confirm the route and that click will not bleed into the mic. If uncertain, use tap/MIDI or keep mic unscored. See README for cautions. Physical hardware was not tested here.

## Your part
Windows launcher and actual Chrome UI were verified on the laptop (see evidence/windows-native-validation.md). Test on your phone browser, perform a real reference session, a focused drill and a comparable transfer check, and explain the algorithm in your own words. If using the microphone, validate it with your device before relying on precision. The ZIP includes measured algorithm and automated browser evidence, but not real musician results. No need to download a music dataset. Read **docs/EXPLAIN_LIKE_I_AM_NEW.md** and **docs/INTERVIEW_PREPARATION.md**. For the system details and exact limits read **PROJECT_STATUS.md**.
