# Future Improvements & V2 Roadmap — `localscribe`

`localscribe` **v1.5.2** is complete, verified, benchmarked, and live at https://localscribe.amankhan34356.workers.dev.  
Goal for V2: **make `localscribe` sharper as a private transcriber** — not turn it into a bloated `3+ GB` all-in-one suite.

*(Build only after collecting real user feedback following the Jan 20 launch.)*

---

## V2 Planned Improvements (High Value, Low Regret)

### 1. Storage & Cache Control
| Feature | Why It Matters | Effort |
| :--- | :--- | :--- |
| **Per-model cache sizes & individual delete** | Lets users delete `large-v3-turbo` (`~1.45 GB`) or `Qwen2.5-0.5B` (`~1.5 GB`) without wiping `whisper-base.en` (`166 MB`). Includes a separate **Clear Notes Model** control. | Small |
| **Exact `~1.5 GB` (`q4`) Notes download notice** | Update the `NotesPanel` warning with the real measured `q4` download size and add the `Qwen2.5-0.5B (q4)` row (`88.76 s` cold load, `6.26 s` gen) into [`BENCHMARKS.md`](./BENCHMARKS.md). | Tiny |

### 2. Core Transcription & Editing Experience
| Feature | Why It Matters | Effort |
| :--- | :--- | :--- |
| **Inline transcript editing** | Lets users click any line, fix a misheard word/acronym (e.g., `"Lockall Scribe"` -> `"localscribe"`), and export the corrected `.srt`, `.md`, `.vtt`, or `.txt`. | Small |
| **Streaming chunk-by-chunk output** | Shows text appearing progressively during long 10–30 minute recordings instead of waiting until inference finishes. | Medium |
| **WebVTT (`.vtt`) + timestamped copy + combined export** | Adds HTML `<track>` subtitle export, `[MM:SS] text` copy option, and combined **Transcript + Notes** (`.md`/`.json`) download. | Small |

### 3. Benchmark Credibility & Quality
| Feature | Why It Matters | Effort |
| :--- | :--- | :--- |
| **WASM (CPU) vs. WebGPU + real noisy-speech benchmarks** | Closes the biggest honesty gap in [`BENCHMARKS.md`](./BENCHMARKS.md) by adding forced-WASM rows and real human speech (with multi-run medians). | Small |
| **Long-transcript chunk-and-merge for Notes** | Replaces the current `12,000`-char truncation *only if* real users run the Notes panel on long 20–30 minute recordings. | Medium |
| **Custom domain** *(optional)* | Swap `*.workers.dev` for a dedicated domain while staying on Cloudflare's `$0` edge. | Tiny |

---

## Explicitly Out of Scope / Won't Build

To keep `localscribe` fast, lightweight, honest, and **$0 forever**, these are intentionally excluded:

- **Backend API, database, accounts, cloud sync, or cloud fallback** — breaks zero-upload privacy and `$0` economics.
- **Analytics trackers, ads, or third-party font/script CDNs** — breaks zero-leak trust.
- **Docker / Docker Hub** — no server to containerize; adds header config drift (`public/_headers` vs `nginx.conf`) with zero benefit to static edge hosting.
- **Strict nested JSON Notes extraction on `0.5B` Qwen** — live `v1.5.2` testing proved `0.5B (q4)` invents details/dates on short text; forcing strict JSON yields broken schemas or convincingly formatted hallucinations.
- **Heavy `3B–8B` default browser LLMs** — `2–6 GB` downloads hurt the *"open one link -> instant"* experience.
- **Browser speaker diarization (for now)** — current ONNX diarization models remain heavy and inconsistent in-browser.
- **Heavy UI bloat** — 3D waveforms, bloated icon/UI libraries, or unnecessary animations that slow offline load.
- **TTFT / tokens-per-sec vanity metrics** — skip unless streaming Notes output is ever added.
