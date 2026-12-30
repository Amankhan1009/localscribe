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
- **Cache Delta:** `'transformers-cache'` stores models cumulatively; per-model deltas below are computed from consecutive runs.

---

## Live Production Results — `localscribe-benchmark.wav` (`00:24`, WebGPU)

| Preset | Repo ID | Dtype (`enc / dec`) | Load Time | Inference | RTF (Speed) | Cumulative Cache | Est. Delta | Segments | Accuracy Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `tiny-en` | `onnx-community/whisper-tiny.en` | `fp32 / q4` | `15.97 s` *(cold)* | `844 ms` | `0.04x (28.5x)` | `276.5 MB` | `~111 MB`* | 5 | Missed `"localscribe"` (`Lock Hall Scribe`) & misspelled `"RetriVall Augmented Generation"`; split `Web GPU`; comma-spliced sentence |
| `base-en` | `onnx-community/whisper-base.en` | `fp16 / q4` | **`411 ms`** *(warm)* | **`791 ms`** | **`0.03x (30.4x)`** | `276.5 MB` | **`165.6 MB`** | 4 | **Best default:** nailed `Retrieval Augmented Generation`, `WebGPU`, `ONNX`, `TypeScript`; missed brand (`Lockall Scribe`); comma-spliced sentence |
| `base-multi` | `onnx-community/whisper-base` | `fp16 / q4` | `19.69 s` *(cold)* | `909 ms` | `0.04x (26.4x)` | `436.4 MB` | `~159.9 MB` | 7 | Strong multilingual option; only `118 ms` slower than `base-en`; nailed RAG/ONNX/TypeScript; split `Web GPU`; closest brand casing (`Lock-AllScribe`) |
| `small-en` | `onnx-community/whisper-small.en` | `fp16 / q4` | `41.75 s` *(cold)* | `1.55 s` | `0.06x (15.5x)` | `829.8 MB` | `~393.4 MB` | 8 | **Best punctuation & captions:** only model to emit `...browser. Journalists...`; nailed RAG/ONNX/TypeScript; split `web GPU`; ~2x slower & ~2.4x larger than `base-en` |

*\*`tiny-en` delta measured as `276.5 - 165.6` (prior cached `base-en` run).*

### Additional Earlier Live Mic Runs (`base-en`, WebGPU `fp16 / q4`)
- **Cold uncached (`00:18` mic):** `17.24 s` load, `1.25 s` inference, **`0.07x (14.9x real-time)`**, `165.6 MB` cache.
- **Offline DevTools (`00:10` mic):** **`1.08 s`** warm load, **`473 ms`** inference, **`0.05x (22.0x real-time)`**, `0` uploads.

---

## Honest Observations & Remaining Gaps

1. **`tiny-en` (`fp32 / q4`) was slightly slower than `base-en` (`fp16 / q4`)** on `shader-f16` Apple Silicon (`844 ms` vs `791 ms`, single run) while producing noticeably worse accuracy.
2. **Unnecessary `16 kHz -> 48 kHz -> 16 kHz` decode resample:** macOS `new AudioContext()` defaults to hardware `48000 Hz`, so Chrome upsampled the `16 kHz` WAV before `OfflineAudioContext` resampled it back down.
3. **WASM (CPU) fallback not benchmarked yet:** Add side-by-side WebGPU vs. WASM rows when testing a non-WebGPU environment or forced WASM run.
4. **Fixture limitations:** Single synthetic TTS run per model (no multi-run median, no noisy real-world accents, no long 10-minute file test yet).
