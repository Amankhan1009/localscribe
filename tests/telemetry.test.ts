import { describe, expect, it } from 'vitest'
import {
  computeRtf,
  formatBytes,
  formatDurationMs,
  formatRtf,
  summarizeMetrics,
} from '../src/core/telemetry'

describe('computeRtf', () => {
  it('computes real-time factor accurately', () => {
    expect(computeRtf(6000, 30)).toBeCloseTo(0.2)
    expect(computeRtf(45000, 30)).toBeCloseTo(1.5)
  })

  it('returns null on invalid inputs instead of NaN or Infinity', () => {
    expect(computeRtf(1000, 0)).toBeNull()
    expect(computeRtf(1000, -5)).toBeNull()
    expect(computeRtf(-100, 10)).toBeNull()
    expect(computeRtf(Number.NaN, 10)).toBeNull()
  })
})

describe('formatters', () => {
  it('formats RTF with speed multiplier when faster than real-time', () => {
    expect(formatRtf(0.25)).toBe('0.25x (4.0x real-time)')
    expect(formatRtf(1.5)).toBe('1.50x')
    expect(formatRtf(null)).toBe('—')
  })

  it('formats durations and byte counts cleanly', () => {
    expect(formatDurationMs(420)).toBe('420 ms')
    expect(formatDurationMs(2345)).toBe('2.35 s')
    expect(formatBytes(null)).toBe('—')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })

  it('summarizes full metrics record', () => {
    const summary = summarizeMetrics({
      inputSource: 'file',
      backend: 'webgpu',
      modelId: 'base-en',
      modelRepoId: 'onnx-community/whisper-base.en',
      dtypeLabel: 'enc:fp16 / dec:q4',
      modelLoadMs: 1200,
      audioDurationSeconds: 60,
      inferenceMs: 15000,
      cacheSizeBytes: 120 * 1024 * 1024,
    })
    expect(summary.rtf).toBeCloseTo(0.25)
    expect(summary.rtfLabel).toBe('0.25x (4.0x real-time)')
    expect(summary.modelLoadLabel).toBe('1.20 s')
    expect(summary.inferenceLabel).toBe('15.00 s')
    expect(summary.cacheSizeLabel).toBe('120.0 MB')
  })
})