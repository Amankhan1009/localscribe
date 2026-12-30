# Future Improvements & Roadmap — `localscribe`

`localscribe` **v1.5.1** is complete, verified, benchmarked, and live at https://localscribe.amankhan34356.workers.dev.  
This roadmap tracks optional future improvements ranked by real-world user value — build them only as real user feedback warrants.

---

## Quick Wins (Low Effort, High Value)

| Feature | Why It Matters | Effort |
| :--- | :--- | :--- |
| **Per-model cache breakdown & single-model delete** | Right now `Clear cache` wipes all cached models at once (deleting `large-v3-turbo`'s `~1.45 GB` also deletes `base-en`'s `166 MB`). Showing per-model size + individual delete keeps storage easy to manage. | Small |
| **Inline transcript editing** | Lets users fix a single misheard word (e.g., `"Lockall Scribe"` -> `"localscribe"`) directly inside the browser before exporting `.srt`, `.md`, or `.txt`. | Small |
| **WASM (CPU) vs. WebGPU benchmark rows** | Add real forced-WASM comparison rows and one noisy human-speech clip (with multi-run medians) to [`BENCHMARKS.md`](./BENCHMARKS.md). | Small |
| **WebVTT (`.vtt`) export & SRT line wrapping** | Adds HTML `<track>` subtitle export and smart line-length wrapping for YouTube/Shorts captions. | Small |
| **Timestamped plain-text copy** | Option to copy `[MM:SS] text` alongside plain paragraph copy. | Tiny |

---

## Bigger V2 Features (Build Based on User Demand)

| Feature | Why It Matters | Key Consideration |
| :--- | :--- | :--- |
| **Streaming chunk-by-chunk transcript output** | Shows text progressively during long 10–30 minute recordings instead of waiting until inference finishes. | Requires incremental segment emission from `whisper.worker.ts` while preserving clean cancel handling. |
| **Custom vocabulary / hotwords (`prompt_ids`)** | Helps Whisper spell brand names, acronyms, and domain jargon (medical, legal, engineering). | Verify exact `prompt_ids` / `get_prompt_ids` support in the installed `@huggingface/transformers` release before shipping. |
| **On-device speaker diarization** | Labels `"Speaker 1"` / `"Speaker 2"` for interviews, podcasts, and meetings. | Needs a lightweight browser-compatible ONNX diarization model with honest RAM/speed warnings. |
| **Custom domain** | Replace `*.workers.dev` with a clean custom domain (optional; `$0` Cloudflare DNS routing still applies). | Only cost is domain registration. |
| **Automated Playwright smoke tests in CI** | Tests real browser UI, theme toggle, mobile header layout (`390×844`), and disclosures on every PR. | Run headless without requiring giant model downloads during CI. |

---

## Explicitly Out of Scope (Preserve the Core Promise)

To protect `localscribe`'s *"zero install -> zero login -> zero upload -> $0 forever"* promise, do **not** add:
- Any backend API server or cloud transcription fallback
- Databases, user accounts, or logins
- Analytics trackers, ads, or third-party font/script CDNs
- Paid APIs or paywalled tiers
