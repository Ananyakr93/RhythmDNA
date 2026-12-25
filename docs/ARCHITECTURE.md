# Architecture

~~~mermaid
flowchart LR
 Config[Visual count settings] --> Grid[Expected timestamp grid]
 Grid --> Clock[Monotonic clock / optional user file scheduling]
 Clock --> UI[Silent visual pulse]
 Tap[Keyboard/touch] --> Capt[Event timestamps]
 MIDI[Wired MIDI note-on] --> Capt
 Mic[Permission-gated microphone] --> Worklet[Silent FFT spectral flux detector]
 Worklet --> Gate[Calibration / confidence gate]
 Gate --> Capt
 Grid --> DP[Bounded dynamic-programming alignment]
 Capt --> DP
 DP --> Huber[Robust timing fingerprint]
 Huber --> Coach[Drill policy + transfer check]
 Huber --> IDB[(IndexedDB local session ledger)]
 Coach --> Config
 IDB --> Export[Timing JSON export]
~~~

## Clock
Visual mode measures against performance.now() high-resolution monotonic time and event.timeStamp. requestAnimationFrame only paints the UI; it does not increment the target clock. When a local click file is supplied, AudioBufferSourceNode.start(sample-clock time) schedules that already-existing file at count positions, not synthesized signals. Mic event sample indices are converted to audio context seconds. A manually confirmed loopback offset is applied only to provisional calibrated mic scoring. Display and driver latency are not individually identified.
 
## Alignment
Each expected onset e_i and observed onset o_j can match, miss, or be extra. D[i,j] = min(D[i-1,j]+1, D[i,j-1]+1, D[i-1,j-1]+abs(o_j-e_i)/window), with matches outside the tempo-dependent window forbidden. Traceback assigns each event at most once. Time O(nm), memory O(nm), capped at 512×512 (arrays of floats and one-byte traceback). Positive residual late, negative early. A live nearest-target estimate is provisional and can change after DP. Hidden-page sessions have no score.
 
## DSP
AudioWorklet runs a fixed ring buffer, Hann window and in-place radix-2 FFT. N=1024, H=256. At 48 kHz frame interval 5.33 ms, window ~21.33 ms. Positive spectral change is summed over magnitudes after log compression, adaptive median/MAD threshold. Confirm local maximum in a following hop. Estimate onset timestamp from frame's center plus quarter-window and use refractory guard. These are heuristic positions; hardware calibration required. Numeric impulses and noise validate implementation, not physical musical attacks. No waveform outputs from worklet.
 
## Fingerprint
For matching events fit observed-target = intercept + drift * elapsed seconds + selected subdivision indicators + post-silence indicator. First subdivision is reference. Huber IRLS downweights outliers; median absolute deviation of modeled residuals is reported as spread. Columns require count thresholds; small samples omit regression estimates. Whole-bars block-bootstrap (120 replicates, at least four bars) gives descriptive percentile intervals; constant signs are called stable direction. Bootstrap uncertainty is within-session; no musician-population inference. Recommendations use stable substantial signals; heuristics are not a trained causal model. Rest reentry indicator applies to first beat of first active bar following rest.
 
## Transfer
Select a baseline using Matched transfer setup (skip first beat). Practice a tagged drill. The app's transfer button switches baseline omission to skip last beat at same BPM/meter/bars/subdivision/swing/rests; target count equal in this protocol. Other starting patterns may differ in counts/difficulty; report displays this. Comparison allows same complete scored settings/input. It is descriptive, not efficacy evidence.
 
## Persistence and security
IndexedDB schema v1 contains sessions (primary key id, date index), settings/calibrations stores reserved; each session embeds metadata, config, arrays of expected and observed timing points, derived model and chosen drill. No actual pitch, velocity, audio files or mic waveform retained. UI shows newest 100, export all returns all stored records. Delete is user-confirmed. Local Python server binds loopback. Service worker caches only same-origin assets. No third-party scripts, remote APIs or authentication. Do not host publicly with broader permissions. 
