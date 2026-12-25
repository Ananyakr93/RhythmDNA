# RhythmDNA: explain it in an interview

## 60-second pitch
RhythmDNA is a local-first practice timing laboratory. Instead of judging music quality, it matches a musician's observed timing points to an explicitly selected grid and estimates a timing-error fingerprint: drift, recurring subdivision differences, variability and recovery after silence. The app selects a tagged exercise based on reliable estimates and provides an unseen transfer check. The core uses my own dynamic programming and robust regression. The microphone path implements a bounded FFT and spectral flux in an AudioWorklet. Data stays in IndexedDB. Our tests validate algorithms, not learning outcomes; device calibration and human evaluation are future checkpoints.

## Questions and answers
1. What problem does it solve? It explains patterns of timing error rather than only a scalar accuracy score.
2. What is BPM? Beats per minute; beat interval = 60,000/BPM in milliseconds.
3. What is swing? Unequal timing of two subdivisions; target can intentionally differ from a straight grid.
4. Why not classify musical quality? Intention and expression require labels/context; a timing exercise only measures departure from its explicit target.
5. Why not use setInterval for timing? Main-thread scheduling can be delayed by rendering/work. The target clock is monotonic or audio-context time.
6. What is sample rate? Number of samples recorded per second.
7. What is an FFT? Efficient discrete Fourier transform, O(N log N); here radix-2 implemented in-place.
8. Why Hann window? Reduce spectral discontinuity at frame boundaries.
9. What is spectral flux? Positive magnitude changes between frames used as transient evidence.
10. Why a hop size? Frames overlap; smaller hops improve temporal sampling but increase computation.
11. Why a refractory interval? Prevent multiple detections of the same attack.
12. Why calibration? The measured delay includes device path and detector delay, so raw timestamps may be shifted.
13. What is loopback delay? Combined output/input/acoustic/detector delay, not pure input latency.
14. Why not trust Bluetooth automatically? Device buffering can change latency; assumptions need empirical validation.
15. How is dynamic programming used? Match, miss or extra actions minimize a global cost with bounded timing windows.
16. Why one-to-one? Prevent duplicate taps being assigned to a single target.
17. DP complexity? O(nm) in time/memory, event sequences limited to 512 each.
18. What's a signed error? Observed timestamp minus expected timestamp; early negative, late positive.
19. What is median absolute error? Median magnitude of matched deviations; missed and extra hits reported separately.
20. What is drift? Systematic timing change in ms per second, not automatically BPM change.
21. Why Huber regression? Helps limit the effect of outlier residuals.
22. What is IRLS? Repeated weighted least-squares fits, with large residuals downweighted.
23. Why reference the first subdivision? Avoid redundancy among subdivision indicator variables.
24. What's jitter? Remaining spread after modeled effects; robust MAD scale is used.
25. What is bootstrap? Resampling whole bars to approximate within-session uncertainty.
26. Why resample bars instead of individual events? Errors within a bar may be correlated.
27. Why omit estimates with few samples? They are not reliable enough to drive targeted feedback.
28. How does adaptive selection work? A rule prioritizes substantial stable error; select tagged drill near current difficulty and avoid recent repetition.
29. Is it reinforcement learning? No. That would require repeated consented measurements and a valid reward signal.
30. Why transfer check? Rehearsal can improve the practiced pattern without generalizing.
31. How compare transfer? Matched baseline skip-first and transfer skip-last have same tempo/grid settings and target count; difference descriptive only.
32. Where are sessions stored? IndexedDB, local browser origin; indexed by date and exported as timing JSON.
33. Why not store raw audio? Privacy and disk; onset timing is sufficient here.
34. Why Web MIDI? Direct note-on timestamps avoid acoustic onset ambiguity, but compatible browsers and hardware needed.
35. What is AudioWorklet? Separate Web Audio processing context for bounded low-latency sample work.
36. What are limitations? Physical mic/MIDI latency, device compatibility, restricted pattern vocabulary, no polyphonic transcription, no human validation.
37. What benchmarks are real? Actual numeric processing runs, injected timestamp tests and browser automation. Not real musician or physical hardware metrics.
38. Did spectral flux beat amplitude detection? Not established; consult measured results for conditions where either succeeds or fails.
39. How would you improve generalization? Collect consented independent performer/device sessions, hold out performers and patterns, calibrate route, preregister matched transfer outcomes.
40. What's your responsible résumé line? Built a browser-local timing coach using bounded DP, robust Huber timing fingerprint, FFT-based onset analysis, and measured algorithm/browser tests. Mention actual hardware or musician evaluation only after personally completing it.
