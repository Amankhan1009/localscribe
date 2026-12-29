# Known Limitations & Honest Constraints — `localscribe`

Being transparent about browser-ML trade-offs is part of `localscribe`'s engineering promise.

---

## 1. Input Size & Duration Guardrails (`src/core/guardrails.ts`)

`AudioContext.decodeAudioData()` decodes compressed media into **uncompressed 32-bit float PCM** in RAM. For example, a 10-minute 48 kHz stereo track expands to roughly `600 × 48,000 × 2 × 4 bytes ≈ 230 MB` *before* resampling to 16 kHz mono or loading Whisper weights.

| Input Mode | Max File Size | Max Duration | Notes |
| :--- | :--- | :--- | :--- |
| Audio file (`.wav`, `.mp3`, `.m4a`, `.webm`) | `100 MB` | `30 min` | Warning shown above `40 MB` or above `10 min` on WASM |
| Live microphone | N/A | `15 min` | Single session recording limit |
| Short video (`.mp4`, `.mov`, `.webm`) | `150 MB` | `10 min` | Audio track extracted locally only; video frames are not processed |

---

## 2. Browser Codec Support

- Decoding relies on the user's browser media stack (`AudioContext.decodeAudioData()`).
- Some video containers/audio codecs (e.g., AC-3/Dolby, DTS, certain proprietary `.mov` encodings) are not supported across all browsers and will fail cleanly with an actionable error message.
- Silent videos with **no audio track** cannot be transcribed.

---

## 3. WebGPU & WASM Compatibility

- **WebGPU availability** varies by browser, OS, GPU driver, and VM/headless environments. Unsupported setups fall back automatically to **WASM (CPU)**, which is noticeably slower—especially for `whisper-small.en` or audio longer than 10 minutes.
- **`shader-f16` support** varies across GPUs. Adapters lacking `shader-f16` cannot execute `fp16` shaders directly and must fall back to `fp32` where needed.
- **Multi-threaded WASM (`SharedArrayBuffer`)** requires `COOP: same-origin` + `COEP: credentialless`. If a hosting environment strips those headers, WASM runs single-threaded (slower).

---

## 4. First-Run Download & Browser Storage

- Quantized Whisper models must be downloaded **once** from Hugging Face Hub before offline use works.
- Exact download/cache sizes vary by preset and dtype (real measured values will be recorded in `docs/BENCHMARKS.md` during Phase 8).
- Private/incognito browsing modes and low-disk devices may restrict or evict Browser Cache API storage unpredictably.

---

## 5. Model Accuracy & Scope

- English-only `.en` presets (`tiny.en`, `base.en`, `small.en`) will not accurately transcribe non-English speech; users should select `Base (Multilingual)` for non-English audio.
- Whisper can occasionally emit `end: null` on the final timestamp or hallucinate text during long periods of silence/music.
- Speaker diarization ("who spoke when") and cloud fallback are **out of scope** for v1.
- Live transcription during recording is not streamed token-by-token in v1; recording stops cleanly and then decodes + transcribes locally.
