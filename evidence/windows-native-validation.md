# Native Windows validation (2026-12-25)

Actual Windows laptop; installed Python 3.13, installed Chrome, isolated disposable headless browser profiles. No software packages, security settings, real user history or mic/MIDI permissions changed.

## Observed failures and fixes

* On the actual original server, /sw.js returned text/plain on Windows; nosniff prevented the service worker from registering. Corrected explicit JavaScript, CSS, HTML and manifest MIME mappings; updated service-worker cache version.
* Chrome occasionally failed multiple simultaneous local resource connections with net::ERR_ADDRESS_IN_USE. Persistent HTTP/1.1 alone was insufficient. A deterministic standard-library shell builder now embeds the unchanged canonical app modules and CSS into a single local HTML response. Module scopes remain isolated; the optional worklet remains a separate source module. Service-worker setup caches required shell responses sequentially with bounded retries. Browser registration retries transient connection failures. No OS settings were changed. A failure before the initial HTML arrives may still require a browser refresh.
* START_RHYTHMDNA.bat now validates working Python 3 rather than merely checking the launcher executable. It recognizes standard per-user Python installations and accepts optional arguments. The original launcher also successfully launched on this laptop when run in cmd.

## Actual tests

Two fresh isolated Chrome profiles after final hardening both passed the same native UI workflow using normal START_RHYTHMDNA.bat server on port 8766:
- rendered actual responsive application; 32 actual CDP keyboard presses / 32 matched events in each run; report JSON download and recommendation load.
- IndexedDB history persisted across reload; reopened actual report, loaded unseen transfer, mic/MIDI not-enabled guards.
- Service worker activated and actual offline reload succeeded.
- Emulated 390px touch viewport: actual touch event and partial-session export, no horizontal overflow; two saved sessions exported.
- Zero JavaScript runtime exceptions in each run. No microphone or MIDI permission granted. Automated timing is not human performance evidence.
- Node algorithm tests: 11 passed, 0 failed on Windows.

Screenshot files: windows-practice.png, windows-report.png, windows-mobile.png.
Reproduction: launch with START_RHYTHMDNA.bat --no-browser then run python tests/windows_browser.py (set CHROMIUM if Chrome is elsewhere). No pip required. Physical Samsung, microphone, MIDI and calibrated audible cue performance remain unverified.
