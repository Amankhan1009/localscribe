# `localscribe` Documentation Index

This directory holds the living engineering documentation for **`localscribe`**—a zero-server, offline WebGPU audio, microphone, and video transcription studio.

Every document here is updated **only after real verification** (passing tests, builds, browser checks, or measured benchmarks). No fabricated metrics or premature checkmarks are added.

---

## Documents

| Document | Purpose | Current Status |
| :--- | :--- | :--- |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | End-to-end data flow, folder boundaries, model presets, and WebGPU/WASM architectural decisions | Active (through Phase 3) |
| [`PRIVACY_MODEL.md`](./PRIVACY_MODEL.md) | Zero-upload guarantees, expected network activity, threat model, and independent verification procedure | Active (CSP & offline test in Phase 7) |
| [`BENCHMARKS.md`](./BENCHMARKS.md) | Reproducible benchmark methodology and result matrix for WebGPU vs. WASM on Apple Silicon M5 | Template ready (`TBD` until Phase 8) |
| [`DEVELOPMENT_LOG.md`](./DEVELOPMENT_LOG.md) | Chronological step-by-step engineering log mapped to verified Git commits | Active (through commit `3d2a1d7`) |
| [`MILESTONES.md`](./MILESTONES.md) | Phase-by-phase checklist and completion criteria | Active (Phases 1–6 done, Phase 7 & 9 in progress) |
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | `$0` Cloudflare Pages hosting plan, build settings, security headers, and post-deploy checks | Planned (Phase 9) |
| [`LIMITATIONS.md`](./LIMITATIONS.md) | Honest browser memory guardrails, codec limits, WebGPU/`shader-f16` caveats, and v1 scope boundaries | Active |

---

## Quick Navigation

- Looking for project overview and local dev commands? See the root [`README.md`](../README.md).
- Want to understand how audio flows without leaving the browser? Start with [`ARCHITECTURE.md`](./ARCHITECTURE.md) and [`PRIVACY_MODEL.md`](./PRIVACY_MODEL.md).
- Checking what is built vs. what is next? Open [`MILESTONES.md`](./MILESTONES.md) and [`DEVELOPMENT_LOG.md`](./DEVELOPMENT_LOG.md).
- Reviewing real-world trade-offs before running large videos? Check [`LIMITATIONS.md`](./LIMITATIONS.md).
