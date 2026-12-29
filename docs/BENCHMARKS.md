# Benchmarks — `localscribe`

> **Status:** _Pending Phase 8._ No fabricated numbers are included here. All cells marked `TBD` will be filled with real, reproducible measurements captured on the test machine below after the Web Worker engine (Phase 5) and UI Telemetry Panel (Phase 6) are complete.

---

## Test Environment

- **Machine:** Mac (Apple Silicon M5, `arm64`, 16 GB RAM)
- **OS / Browser:** macOS, Google Chrome (WebGPU: Available, `shader-f16`: Yes, WASM Threads: Multi-threaded, Adapter: `apple • metal-3`)
- **Node / Tooling:** Node `v26.5.0`, npm `11.17.0`, `@huggingface/transformers ^4.4.0`
- **Audio Test Fixtures:** Live 18s English mic capture (`48000 Hz / 1ch -> 16 kHz mono`) for initial Phase 6/7 smoke test; standardized fixtures for full Phase 8 matrix `TBD`.

---

## Metric Definitions

- **Model Load Time (ms/s):** Wall-clock time from requesting pipeline initialization to ready state (measure **cold uncached** and **warm cached** separately).
- **Inference Duration (ms/s):** Wall-clock time from submitting 16 kHz mono `Float32Array` to receiving final transcript segments.
- **Real-Time Factor (`RTF`):** `(inferenceMs / 1000) / audioDurationSeconds`
  - `RTF < 1.0` -> faster than real-time (e.g., `0.20x` = 5x faster than real-time).
  - `RTF > 1.0` -> slower than real-time.
- **Cache Size (MB):** Actual bytes stored in Browser Cache API / DevTools Storage estimate after downloading each preset.

---

## Benchmark Matrix (To Be Measured in Phase 8)

| Preset | Repo ID | Backend | Dtype (`enc / dec`) | Cold Load | Warm Load | Audio Dur. | Inference | RTF | Cache Size | Qualitative Accuracy Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `tiny-en` | `onnx-community/whisper-tiny.en` | WebGPU | `fp32 / q4` | TBD | TBD | TBD | TBD | TBD | TBD | TBD |
| `tiny-en` | `onnx-community/whisper-tiny.en` | WASM | `q8 / q8` | TBD | TBD | TBD | TBD | TBD | TBD | TBD |
| `base-en` | `onnx-community/whisper-base.en` | WebGPU | `fp16 / q4` | `17.24 s` | `1.08 s` | `00:18` cold / `00:10` warm (mic) | `1.25 s` / `473 ms` | `0.07x (14.9x)` / `0.05x (22.0x)` | `165.6 MB` | Real M5 Chrome runs (`Offline` verified). Minor jargon error: "retrieval-augmented" -> "rate-trivial augmented" on `base.en` (good test case for `small.en`!). |
| `base-en` | `onnx-community/whisper-base.en` | WASM | `q8 / q8` | TBD | TBD | TBD | TBD | TBD | TBD | TBD |
| `base-multi` | `onnx-community/whisper-base` | WebGPU | `fp16 / q4` | TBD | TBD | TBD | TBD | TBD | TBD | TBD |
| `small-en` | `onnx-community/whisper-small.en` | WebGPU | `fp16 / q4` | TBD | TBD | TBD | TBD | TBD | TBD | TBD |

---

## Observations & Trade-offs

_To be populated after Phase 8 runs._
