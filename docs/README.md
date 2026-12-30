# `localscribe` Documentation Index

This directory holds the living engineering documentation for **`localscribe`**—a zero-server, offline WebGPU audio, microphone, and video transcription studio.

Every document here is updated **only after real verification** (passing tests, builds, browser checks, or measured benchmarks). No fabricated metrics or premature checkmarks are added.

---

## Documents

| Document | Purpose | Current Status |
| :--- | :--- | :--- |
| [`PROJECT_GUIDE.md`](./PROJECT_GUIDE.md) | Complete plain-English end-to-end guide for explaining `localscribe` to anyone (normal users, recruiters, interviewers, experts) | Active (v1.5.1 complete) |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | End-to-end data flow, folder boundaries, model presets, and WebGPU/WASM architectural decisions | Active (through Phase 3) |
| [`PRIVACY_MODEL.md`](./PRIVACY_MODEL.md) | Zero-upload guarantees, expected network activity, threat model, and independent verification procedure | Active (CSP & offline test in Phase 7) |
| [`BENCHMARKS.md`](./BENCHMARKS.md) | Reproducible benchmark methodology and verified 5-model WebGPU leaderboard (Apple Silicon M5) | Active (all 5 WebGPU presets measured) |
| [`DEVELOPMENT_LOG.md`](./DEVELOPMENT_LOG.md) | Chronological step-by-step engineering log mapped to verified Git commits | Active (v1.0.0 launch polish) |
| [`MILESTONES.md`](./MILESTONES.md) | Phase-by-phase checklist and completion criteria | Active (v1.5 — Phases 1–11 implemented) |
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | `$0` Cloudflare Workers Static Assets deployment, verified live URL, and security headers | Live (`localscribe.amankhan34356.workers.dev`) |
| [`LIMITATIONS.md`](./LIMITATIONS.md) | Honest browser memory guardrails, codec limits, WebGPU/`shader-f16` caveats, and v1 scope boundaries | Active |
| [`ROADMAP.md`](./ROADMAP.md) | Prioritized quick wins and optional v2 future improvements | Active |

---

## Quick Navigation

- Looking for project overview and local dev commands? See the root [`README.md`](../README.md).
- Want to understand how audio flows without leaving the browser? Start with [`ARCHITECTURE.md`](./ARCHITECTURE.md) and [`PRIVACY_MODEL.md`](./PRIVACY_MODEL.md).
- Checking what is built vs. what is next? Open [`MILESTONES.md`](./MILESTONES.md) and [`DEVELOPMENT_LOG.md`](./DEVELOPMENT_LOG.md).
- Reviewing real-world trade-offs before running large videos? Check [`LIMITATIONS.md`](./LIMITATIONS.md).
