# RhythmDNA Studio DSP — performance analysis and validation

## Purpose and boundaries

The browser-only module web/src/studio-dsp.mjs consumes decoded, user-provided mono recordings or onset timestamps. It never generates, downloads, sends or stores audio. The UI must obtain explicit permission before capturing a microphone and must retain raw recordings locally only when the musician chooses. The analyzer uses attack transients rather than pitch or automatic musical transcription. It **cannot infer intended expression, the instrument that caused an error, or the correct musical beat of every complex recording**. A musician controls grid/tempo, onset sensitivity, known recording offset, section markers and intended ahead/on/behind feel. Explicit reference timing is essential for claims about absolute beat placement.

## API contract

Seconds are used by all timestamps (including time, start, end, durationSec). Only fields ending in Ms are milliseconds. BPM values use beats per minute. Confidence is a heuristic support score between zero and one, not a probability. UI should show low-confidence estimates tentatively. A null metric means insufficient data; do not turn null into zero. Methods are deterministic synchronous JavaScript functions.

- **detectOnsets(pcm, sampleRate, options)** returns {onsets: number[], confidence, durationSec, resolutionMs, warnings: string[]}. Input PCM Float32Array (or numeric array) with sampleRate 4–192 kHz. The caller downmixes as appropriate. Options: sensitivity 0.6–1.6, minGapMs 25–250 (default 55), maxDurationSec 1–900. A short numerical impulse pattern is used only for algorithm tests, never played. Onsets use a 4ms hop; accuracy can be worse than hop resolution. For long or weak audio, advise selection of a short clean excerpt.
- **estimateTempo(onsets, {targetBpm, subdivisions})** returns {bpm, confidence, alternatives:[{bpm,score}],intervalCount,fit,coverage,warnings}; fit/coverage omitted on insufficient evidence. Tempo 30–300 BPM; weak prior on target only. Set subdivisions if user knows expected regular subdivisions (e.g. 2 for eighth notes relative to quarter-note pulse). Candidate fit combines common IOI ratios. Half/double alternatives are disclosed; target and subdivisions are needed for ambiguous pulse interpretations. Score is a fit heuristic.
- **analyzePerformance(onsets, options)**:
  - targetBpm optional; phaseOriginSec optional explicit anchor; beatTimes explicit user-provided event grid (irregular tempo allowed, supersedes phaseOriginSec); subdivisions default 1, range 1–12. offsetMs positive means known late recording offset is subtracted. sectionMarkers [{time,label}] or seconds numbers; accepts timeSec/startSec/start aliases. feel 'on'/'ahead'/'behind'/'reference'. feelOffsetMs unsigned magnitude (default 20 ms for ahead or behind; on/reference 0). windowBeats default 8, range 4–32. Optional startSec/endSec excerpt bounds, matchToleranceMs, timingToleranceMs, resolutionMs.
  - tempo as above.
  - curve [{time,bpm,confidence,start,end,count}] local sliding tempo windows with max 240-ish points.
  - drift {label ('steady','accelerating','slowing','variable','insufficient'),deltaBpm,startBpm,endBpm,slopeBpmPerMin,confidence,rangeBpm}; absent/ null when insufficient. Constant phase offset is not a tempo slope.
  - groove {label,requestedFeel,targetOffsetMs,medianOffsetMs,jitterMs,medianAbsoluteFeelErrorMs,matchedCount,referenceProvided,confidence,warning,coverage}. Positive medianOffsetMs = later than reference. Jitter = scaled median absolute deviation. If referenceProvided false, the first onset anchors a relative grid; no absolute early/late evidence. A consistent offset is only consistent **with the user-chosen timing feel**; no assertion of artistic intent.
  - events [{time,expected,residualMs,matched,feelErrorMs}]. Matching is monotonic one-to-one nearest within a bounded window (not note transcription); unmatched events carry null expected/residual. MissingReferenceCount only when an explicit reference supplied. This is a regular-grid or supplied-events diagnostic; not every real instrument attack should land on the beat.
  - sections [{start,end,label,userMarked,bpm,confidence,count,medianOffsetMs,jitterMs}]; sections respect user markers or automatic eight-beat-ish groups.
  - transitions [{time,deltaBpm,label,confidence}] detected local BPM changes (≥3 BPM and 3.5%); named markers are associations, not causes.
  - reference {provided,source,originSec,matchToleranceMs}; durationSec, eventCount, matchedCount, unmatchedCount, missingReferenceCount, warnings.
- **compareTracks([{id,label,onsets,offsetMs}], {targetBpm,referenceId,matchToleranceMs})** returns {reference:{id,label,bpm},tracks:[{id,label,isReference,bpm,tempo,medianLagMs,jitterMs,matchedCount,coverage,confidence,curve,events}],warnings}. Positive lag means later than the chosen reference. Requires tracks intentionally aligned to a common origin and preferably shared note attacks; different instrument rhythms, bleed, recording-device latency, missing/extra attacks or different arrangements invalidate causal comparisons. Up to eight tracks.
- **compareAttempts(before,after,options)** accepts arrays or objects with .onsets. Returns before/after full analysis and change {jitterImprovementMs,driftImprovementBpm,targetTempoImprovementBpm,feelImprovementMs,coverageChange,comparable}. Positive error-improvement means smaller measured error; absolute feel comparison withheld without explicit reference. Same passage/arrangement/tempo/route required. Not statistical evidence of a training effect.
- **liveTempo(onsets,{targetBpm,thresholdBpm=3,windowSec=12,nowSec,subdivisions})** returns {bpm,confidence,status ('insufficient','uncertain','stable','fast','slow'),warning:null|string,curve:[{start,end,time,bpm,confidence,coverage}]}. The target prior is weak and output is a measured pulse, not the target. A warning needs three non-overlapping recent windows, enough interval evidence, confidence ≥0.62, coverage ≥0.75, all three beyond threshold with same direction, and bounded spread. Pass nowSec on the same timeline to detect a stale stream; stale or insufficient inputs do not warn. Without target, monitor only estimates pulse. For streaming, pass just the latest ~30–60 sec of onset data and update no more than approximately once per second.

## Algorithm notes

1. Attack detection: 4 ms signal blocks, RMS/amplitude derivative energy, positive novelty relative to recent blocks, robust rolling median/MAD threshold and refractory period. The threshold rejects stationary noise; a conservative detector misses weak or sustained attacks. Peak block timing isn't sample-accurate.
2. Pulse inference: examine IOIs (inter-onset intervals) with quarter, half, triplet, integer and other common ratios against candidates at 0.5 BPM resolution. Score closeness/coverage with a weak target prior, then refine from median normalized IOIs. Cap sampled intervals at 384 for tempo scoring. This estimates apparent periodicity, not musical meter or exact beat phase.
3. Temporal localization: overlapping local windows, first-vs-last robust medians and median pairwise slope, section estimates and transitions. Rates do not determine desired feel.
4. Groove: match bounded ordered events to explicit reference or relative grid, compute median signed error and scaled median absolute deviation, compare to user-selected target.
5. Live guard: multiple consecutive supported estimates prevent many short burst/irregular detections from becoming alarming warnings.
6. Ensemble: match bounded shared attacks to one chosen reference. No source separation or automatic cause determination is claimed.

The 900-second PCM cap and 200k event cap constrain resource use. A 15-minute, 3000-event numeric test with 239 curve samples took 2.78 seconds on this Windows laptop. Browser main-thread callers should keep normal files shorter and show processing status; do not repeatedly recompute full-recording analysis on every live event.

## Native Windows test evidence (2026-12-25)

Run from project folder in a Node environment already available for development (not required to run the app):

    node --test tests/studio-dsp.test.mjs
    node tests/studio-dsp-benchmark.mjs

All **22/22** studio DSP tests passed. Coverage includes exact 35–270 BPM; explicit 100 BPM vs 200 onset/min subdivisions and octave ambiguity; fixed phase offset vs steady tempo; known device offset; reference with tempo changes; monotonic one-to-one matching with two missing and two extra events; 100→112 and 100→88 BPM transitions at labeled boundary; progressive 90→110 BPM rise; excerpt markers; positive and negative relative track offset; before/after comparison; live fast/slow/stale/transient guards; numeric isolated transients, moderate noise, and input bounds.

Extra seeded numerical benchmark, on this laptop (not human recordings):
- 100 fixed-tempo cases, 45–180 BPM, 24–49 events, ±6 ms timestamp jitter, ±35 ms common offset, 34 cases with doubled onset rate. Given target BPM and subdivision factor, **99/100** estimates within 1 BPM; median absolute error 0.087 BPM, p95 0.470 BPM, max 1.113 BPM. A naive median-IOI BPM with **no subdivision correction** achieved 66/100 within 1 BPM. This is only an illustrative baseline; the refined rule was given useful grid information, and a subdivision-aware baseline may be competitive.
- Median absolute signed-lag recovery error 0.769 ms, p95 2.177 ms, for explicit expected reference timestamps. Median whole analysis runtime 47.3 ms, p95 66.4 ms. Numerical timestamp tests do not validate acoustic timing accuracy.
- 100 irregular pseudo-random onset streams yielded zero persistent faster/slower warnings (97 uncertain, three apparently stable). That does not prove zero false alarms on real instruments.
- 12 seeds per waveform amplitude, 16 point impulses each in moderate uniform numerical white noise (peak-to-peak amplitude 0.04, 16 kHz, 10 seconds, ±12 ms event detection matching window).

| Numerical attack amplitude | Attacks matched / true | False detections | Recall |
|---:|---:|---:|---:|
| 0.120 | 192/192 | 0 | 100% |
| 0.035 | 192/192 | 0 | 100% |
| 0.020 | 45/192 | 0 | 23.44% |
| 0.012 | 0/192 | 0 | 0% |

These are in-memory numerical signals only; no generated music, instrument samples, or audio files. For the matched impulses the median absolute location error was 1 ms, but this grid-specific fixture does not validate real-world attack timing. The weakest/noisiest conditions remain an important limitation. In a noisy room, or for sustained vocal and legato notes where no sharp onset exists, prefer manually entered/tapped reference events, shorter clean recordings or an inconclusive result. Physical musician, microphone, Bluetooth, polyphonic, phone, recording-latency and training-efficacy validation are still needed.

