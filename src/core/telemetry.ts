import type { InputSource } from './guardrails'
import type { ExecutionBackend, ModelId } from './models'

export interface InferenceMetrics {
  inputSource: InputSource
  backend: ExecutionBackend
  modelId: ModelId
  modelRepoId: string
  dtypeLabel: string
  modelLoadMs: number
  audioDurationSeconds: number
  inferenceMs: number
  cacheSizeBytes: number | null
}

export function computeRtf(inferenceMs: number, audioDurationSeconds: number): number | null {
  if (
    !Number.isFinite(inferenceMs) ||
    !Number.isFinite(audioDurationSeconds) ||
    inferenceMs < 0 ||
    audioDurationSeconds <= 0
  ) {
    return null
  }
  return inferenceMs / 1000 / audioDurationSeconds
}

export function formatRtf(rtf: number | null): string {
  if (rtf === null || !Number.isFinite(rtf) || rtf < 0) {
    return '—'
  }
  if (rtf === 0) {
    return '0.00x'
  }
  const speedMultiplier = 1 / rtf
  if (rtf < 1) {
    return `${rtf.toFixed(2)}x (${speedMultiplier.toFixed(1)}x real-time)`
  }
  return `${rtf.toFixed(2)}x`
}

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return '—'
  }
  if (ms < 1000) {
    return `${Math.round(ms)} ms`
  }
  return `${(ms / 1000).toFixed(2)} s`
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) {
    return '—'
  }
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return unitIndex === 0 ? `${Math.round(value)} B` : `${value.toFixed(1)} ${units[unitIndex]}`
}

export function summarizeMetrics(metrics: InferenceMetrics) {
  const rtf = computeRtf(metrics.inferenceMs, metrics.audioDurationSeconds)
  return {
    rtf,
    rtfLabel: formatRtf(rtf),
    modelLoadLabel: formatDurationMs(metrics.modelLoadMs),
    inferenceLabel: formatDurationMs(metrics.inferenceMs),
    cacheSizeLabel: formatBytes(metrics.cacheSizeBytes),
  }
}