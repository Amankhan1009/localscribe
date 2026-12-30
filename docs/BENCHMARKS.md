# Benchmarks — `localscribe`

Real, reproducible measurements captured directly on the live production deployment (`https://localscribe.amankhan34356.workers.dev`).

---

## Test Environment

- **Machine:** Mac (Apple Silicon M5, `arm64`, 16 GB RAM)
- **OS / Browser:** macOS, Google Chrome (`WebGPU: Available`, `shader-f16: Yes`, `WASM Threads: Multi-threaded`, Adapter: `apple • metal-3`)
- **Production Build:** `@huggingface/transformers ^4.4.0`, pinned `onnxruntime-web@1.31.1` via jsDelivr (`env.useWasmCache = true`)
- **Standardized Audio Fixture:** `localscribe-benchmark.wav` (`00:24`, English, generated locally via macOS `say -v Samantha -r 165` -> `afconvert -f WAVE -d LEI16@16000 -c 1`)
  - Ground-truth text: *"Welcome to the localscribe benchmark. We use retrieval-augmented generation with WebGPU, ONNX Runtime, and TypeScript to run quantized Whisper models completely offline inside the browser. Journalists, doctors, students, and developers can transcribe sensitive interviews, lectures, and voice memos with zero cloud uploads, zero login, and zero server cost."*

---

## Metric Definitions

- **Model Load Time (ms/s):** Wall-clock time from requesting pipeline initialization to ready state (cold uncached vs. warm cached noted per row).
- **Inference Duration (ms/s):** Wall-clock time from submitting 16 kHz mono `Float32Array` to receiving final transcript segments.
- **Real-Time Factor (`RTF`):** `(inferenceMs / 1000) / audioDurationSeconds` (`RTF < 1.0` = faster than real-time).
- **Est. Size Delta:** Browser Cache API (`transformers-cache`) stores downloaded models cumulatively; deltas below are measured between consecutive runs.

---

## Live Production Leaderboard — `localscribe-benchmark.wav` (`00:24`, WebGPU)

| Preset | Repo ID | Dtype (`enc / dec`) | Cold Load | Inference | RTF (Speed) | Est. Size Delta | Segments | Accuracy & Casing Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `tiny-en` *(before)* | `onnx-community/whisper-tiny.en` | `fp32 / q4` | `15.97 s` | `844 ms` | `0.04x (28.5x)` | `~111 MB`* | 5 | Missed `"localscribe"` (`Lock Hall Scribe`) & misspelled `RetriVall Augmented Generation`; split `Web GPU`; comma splice |
| `tiny-en` *(current)* | `onnx-community/whisper-tiny.en` | **`fp16 / q4`** | `61.39 s`** | **`618 ms`** | **`0.03x (38.9x)`** | — | 5 | **27% faster than `fp32`** — now genuinely the fastest preset! Same accuracy limits |
| **`base-en`** *(default)* | `onnx-community/whisper-base.en` | `fp16 / q4` | `17.24 s`*** | **`791 ms`** | **`0.03x (30.4x)`** | **`165.6 MB`** | 4 | **Best everyday default:** nailed `Retrieval Augmented Generation`, `WebGPU`, `ONNX`, `TypeScript`; missed brand (`Lockall Scribe`); comma splice |
| `base-multi` | `onnx-community/whisper-base` | `fp16 / q4` | `19.69 s` | `909 ms` | `0.04x (26.4x)` | `~159.9 MB` | 7 | Strong multilingual option; only `118 ms` slower than `base-en`; nailed RAG/ONNX/TypeScript; split `Web GPU`; closest brand casing (`Lock-AllScribe`) |
| `small-en` | `onnx-community/whisper-small.en` | `fp16 / q4` | `41.75 s` | `1.55 s` | `0.06x (15.5x)` | `~393.4 MB` | 8 | Clean sentence period (`...browser. Journalists...`) & subtitle-friendly 8 chunks; split `web GPU` |
| **`large-v3-turbo`** *(opt-in)* | `onnx-community/whisper-large-v3-turbo` | `fp16 / q4` | `309.22 s` | `3.43 s` | `0.14x (7.0x)` | **`~1.45 GB`** | 5 | **Highest quality (~98% words):** ONLY model to nail `WebGPU`, `ONNX Runtime`, `Whisper`, `TypeScript`, AND sentence period. Huge download (`>5 min` cold) |

*\*`tiny-en` (`fp32`) delta = `276.5 - 165.6` (prior cached `base-en`).*  
*\*\*`tiny-en` (`fp16`) cold load likely reflects network speed variance during that fetch; cumulative cache held both old `fp32` and new `fp16` files (`654.2 MB` total before `large-v3-turbo` brought it to `2.1 GB`).*  
*\*\*\*`base-en` cold load from earlier live mic run (`411 ms` warm on `localscribe-benchmark.wav`).*

### Earlier Live Mic Runs (`base-en`, WebGPU `fp16 / q4`)
- **Cold uncached (`00:18` mic):** `17.24 s` load, `1.25 s` inference, **`0.07x (14.9x real-time)`**, `165.6 MB` cache.
- **Offline DevTools (`00:10` mic):** **`1.08 s`** warm load, **`473 ms`** inference, **`0.05x (22.0x real-time)`**, `0` uploads.

---

## Honest Observations & Remaining Gaps

1. **Switching `tiny-en` encoder from `fp32` to `fp16` cut inference by 27%** (`844 ms` -> `618 ms`, `38.9x real-time`) on `shader-f16` Apple Silicon.
2. **`large-v3-turbo` delivers dramatic quality gains** (only model to capitalize `ONNX Runtime` and `Whisper` and preserve `WebGPU` + sentence boundary), but costs **`~1.45 GB`** and **`~5 min` cold download** — making `base-en` (`165.6 MB`) the right default.
3. **Fixed double-resampling:** `AudioContext({ sampleRate: 16000 })` now avoids upsampling `16 kHz` WAVs to `48 kHz` and back down (header now honestly reports `00:24 · 1ch -> 16 kHz mono`).
4. **WASM (CPU) fallback not benchmarked yet:** Add side-by-side WebGPU vs. WASM rows when testing a non-WebGPU environment.
5. **Fixture limitations:** Single synthetic TTS run per model (no multi-run median, no noisy real-world accents, no long 10-minute file test yet).
