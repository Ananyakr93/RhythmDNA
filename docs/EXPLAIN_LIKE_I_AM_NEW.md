# RhythmDNA in simple words

Imagine trying to match a blinking light at regular intervals. Sometimes your tap is early. Sometimes it is late. A simple trainer could calculate the average difference. But an average can conceal the actual reason. RhythmDNA tries to tell you which pattern of error repeats, so you can practice that specific thing.
 
**BPM** is beats per minute. At 60 BPM, one beat lasts one second. **Meter** is number of beats per bar, here three or four. **Subdivision** splits each beat into smaller equal timing targets. With a swing target, two subdivisions are deliberately unequal, for example 66:34 instead of 50:50. The app compares you with the selected target instead of calling the intentional unequal pattern a mistake. A silent bar gives you no cue; you have to keep the count internally and return when asked.
 
1. **Capture.** The browser timestamps your taps or records note-on timestamps from a compatible connected MIDI device. With microphone permission, it analyzes sound attacks locally. No audio recording is saved.
2. **Match.** Imagine 20 expected timing points and 19 taps. Which target did you miss? A simple "nearest point" approach can misassign taps. Dynamic programming finds a low-cost one-to-one alignment, allowing missed targets and extra taps.
3. **Diagnose.** It compares your tap to its matched target. Negative means early; positive means late. A robust linear model separates drift, subdivision bias, a return-after-rest effect, and the error spread left over. It refuses to invent a confident diagnosis from too few events or an uncalibrated microphone.
4. **Practice.** A tagged count-drill library helps a learner isolate a possible weakness. This is an adaptive rule-based policy, not a proven AI teacher.
5. **Transfer.** Try a new comparable target pattern at the same settings to see whether improvement carries to another task. One pre/post result does not prove that the drill caused improvement: repetition, fatigue, display/device delay and difficulty can affect the scores.
 
**Why DSP?** The microphone records a stream of samples. The Fast Fourier Transform measures how much frequency content appears in a short time window. Spectral flux measures how the frequency magnitudes have changed from the previous window. A sudden attack may produce a peak. The detector uses adaptive thresholds and waits briefly to confirm the peak; therefore it's not instantaneous and needs calibration. Numeric arrays test the algorithm without bundling any music or audio.
 
**Why OS?** Web Audio has a separate processing thread; UI drawing is not used as the audio timing reference. The program keeps a fixed sample ring to avoid unbounded buffering.
 
**Why DSA?** Dynamic programming, ring buffers, bounded FFT and array processing are implemented from scratch.
 
**Why DBMS?** Session records are stored in IndexedDB with a date index and transactional writes; you can export and delete them locally.
 
**What is AI/ML here?** Robust regression estimates stable error components and uncertainty from the timing data. A transparent rule policy prioritizes a reliable large error. The included measured numeric tests recover injected offsets; a real human learning experiment would be needed to measure coaching efficacy.
