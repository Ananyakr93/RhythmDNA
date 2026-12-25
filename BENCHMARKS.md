# Measurements and evaluation
 
The tests actually executed in the development environment. Numeric sample arrays contain impulses and background noise for algorithm checks only: no rendered or delivered audio, no real microphone capture, no musical recordings. Synthetic timestamps are labeled as such. Browser tests issue actual keyboard/pointer interactions but are automation, not a person practicing. Test output therefore does not establish physical input/output latency, music detector generalization, or learning transfer efficacy.
 
## 1. FFT / spectral flux onset detector
32 numeric cases, eight per condition, 48 kHz sample index, 1024 Hann window and 256 hop, known isolated impulses and deterministic noise. A hit is within ±25 ms using one-to-one matching. Numeric amplitude baseline was comparison only; production detector uses spectral flux.
 
| Condition | Spectral flux F1 | Amplitude baseline F1 | Spectral true positives / true impulses |
|---|---:|---:|---:|
| Clean isolated | 1.000 | 1.000 | 82/82 |
| Low uniform noise (amplitude 0.008) | 1.000 | 1.000 | 84/84 |
| Moderate noise (0.04) | 1.000 | 1.000 | 83/83 |
| Deliberately weak impulse with stronger noise (0.10) | 0.125 | 0.726 | 6/79 |
 
The easy synthetic cases are separable; a simple threshold was also perfect. In the challenging weak/noisy condition spectral flux performed poorly (11 false positives, 73 missed), and amplitude did better. This is a measured limitation, not evidence of superiority. Keep noisy/uncalibrated microphone results unscored. Strong isolated numeric impulse case median absolute timestamp error approximately 2.9–4.2 ms, depending on noise. This is not hardware timestamp accuracy. Detector peak-confirmation/timestamp-estimate p95 gap ~10.67 ms on these numeric cases; does not include physical input, USB, browser scheduling, render, device buffering or human response.
 
## 2. Dynamic programming compared with greedy
 
100 randomized timestamp cases with missing targets, extra events and jitter. Ground-truth group label for each generated observation is known. The objective is alignment cost, not guaranteed causal labeling.
- DP lower objective cost than greedy in 97/100; never higher.
- Wrong target/extra assignments classified as matches: DP 431, greedy 466.
- The method remains ambiguous when an extra tap is closer to a target than the intended tap. Numeric test ground truth is in benchmarks/results.json; not a universal correctness proof.
 
## 3. Fingerprint recovery
 
40 synthetic timestamp cases with injected drift, subdivision bias, and recovery effect, allowing random timing errors.
- Median drift coefficient error ≈ 0.0242 ms/s.
- Median subdivision bias error ≈ 0.536 ms.
- Median recovery effect error ≈ 0.543 ms.
These are recovery of the model's known data-generating assumptions, not real-world clinical/educational accuracy. Real performance has correlated errors and device delay.
 
## 4. Actual interactive verification
 
- 11 Node algorithm tests pass (see evidence/algorithm-tests.log).
- Real local Chromium test: automated Space presses, actual timestamp capture and export, report/model calculation, drill/transfer load; IndexedDB survives reload, local data deletion confirmation, offline app-shell reload; mobile 390px viewport with real touch action and partial report; no page errors or external requests. AudioWorklet module registered in Web Audio context without generating any audio. 
- No physical microphone, MIDI controller, instrument, real registered install on mobile, learning-transfer study or calibrated feedback latency measurement. These remain user verification/research tasks.
 
![Measured numeric results](evidence/benchmark_chart.png)
 
Raw runs: benchmarks/results.json. Browser session evidence: evidence/browser_session.json (automation only). Exact browser output: evidence/browser-test.log.
