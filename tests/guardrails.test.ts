import { describe, expect, it } from 'vitest'
import {
  INPUT_LIMITS,
  getFileExtension,
  validateAudioFile,
  validateDuration,
  validateVideoFile,
} from '../src/core/guardrails'
import {
  DEFAULT_MODEL_ID,
  MODEL_PRESETS,
  getModelPreset,
  resolveModelDtype,
} from '../src/core/models'

const MB = 1024 * 1024

describe('getFileExtension', () => {
  it('extracts lowercase extension safely', () => {
    expect(getFileExtension('Lecture.WAV')).toBe('.wav')
    expect(getFileExtension('my.clip.m4a ')).toBe('.m4a')
  })

  it('returns empty string for missing or dotfile names', () => {
    expect(getFileExtension('README')).toBe('')
    expect(getFileExtension('.hidden')).toBe('')
    expect(getFileExtension('file.')).toBe('')
  })
})

describe('validateAudioFile', () => {
  it('accepts valid audio files', () => {
    expect(validateAudioFile({ name: 'note.wav', size: 2 * MB, type: 'audio/wav' })).toEqual({
      ok: true,
    })
    expect(validateAudioFile({ name: 'memo.m4a', size: 5 * MB, type: '' })).toEqual({ ok: true })
    expect(validateAudioFile({ name: 'rec.webm', size: 1 * MB, type: 'video/webm' })).toEqual({
      ok: true,
    })
  })

  it('warns on large audio files within limit', () => {
    const result = validateAudioFile({ name: 'interview.mp3', size: 60 * MB, type: 'audio/mpeg' })
    expect(result.ok).toBe(true)
    expect(result.warning).toBeTruthy()
  })

  it('rejects empty, oversized, unsupported, and spoofed files', () => {
    expect(validateAudioFile({ name: 'empty.wav', size: 0, type: 'audio/wav' }).ok).toBe(false)
    expect(
      validateAudioFile({
        name: 'huge.wav',
        size: INPUT_LIMITS.audioMaxBytes + 1,
        type: 'audio/wav',
      }).ok,
    ).toBe(false)
    expect(validateAudioFile({ name: 'doc.pdf', size: 1024, type: 'application/pdf' }).ok).toBe(
      false,
    )
    expect(validateAudioFile({ name: 'fake.mp3', size: 1024, type: 'image/png' }).ok).toBe(false)
  })
})

describe('validateVideoFile', () => {
  it('accepts supported video formats including empty MIME .mov', () => {
    const result = validateVideoFile({ name: 'demo.mov', size: 20 * MB, type: '' })
    expect(result.ok).toBe(true)
    expect(result.warning).toBeTruthy()
  })

  it('rejects unsupported extensions, spoofed MIME, and oversized video', () => {
    expect(validateVideoFile({ name: 'clip.avi', size: 5 * MB, type: 'video/x-msvideo' }).ok).toBe(
      false,
    )
    expect(validateVideoFile({ name: 'fake.mp4', size: 5 * MB, type: 'text/plain' }).ok).toBe(
      false,
    )
    expect(
      validateVideoFile({
        name: 'movie.mp4',
        size: INPUT_LIMITS.videoMaxBytes + 1,
        type: 'video/mp4',
      }).ok,
    ).toBe(false)
  })
})

describe('validateDuration', () => {
  it('rejects non-finite, zero, and negative durations', () => {
    expect(validateDuration(0, 'file', 'webgpu').ok).toBe(false)
    expect(validateDuration(-5, 'mic', 'webgpu').ok).toBe(false)
    expect(validateDuration(Number.NaN, 'video', 'webgpu').ok).toBe(false)
    expect(validateDuration(Number.POSITIVE_INFINITY, 'file', 'wasm').ok).toBe(false)
  })

  it('enforces per-source limits', () => {
    expect(validateDuration(INPUT_LIMITS.videoMaxSeconds + 1, 'video', 'webgpu').ok).toBe(false)
    expect(validateDuration(INPUT_LIMITS.micMaxSeconds + 1, 'mic', 'webgpu').ok).toBe(false)
    expect(validateDuration(INPUT_LIMITS.audioMaxSeconds + 1, 'file', 'webgpu').ok).toBe(false)
  })

  it('warns on long audio when running on WASM fallback', () => {
    const wasmResult = validateDuration(12 * 60, 'file', 'wasm')
    expect(wasmResult.ok).toBe(true)
    expect(wasmResult.warning).toBeTruthy()

    const gpuResult = validateDuration(12 * 60, 'file', 'webgpu')
    expect(gpuResult.ok).toBe(true)
    expect(gpuResult.warning).toBeUndefined()
  })
})

describe('models registry', () => {
  it('contains unique IDs and valid default preset', () => {
    const ids = MODEL_PRESETS.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    const defaultPreset = getModelPreset(DEFAULT_MODEL_ID)
    expect(defaultPreset.repoId).toBe('onnx-community/whisper-base.en')
  })

  it('resolves split encoder/decoder dtypes per backend', () => {
    const preset = getModelPreset('base-en')
    expect(resolveModelDtype(preset, 'webgpu')).toEqual({
      encoder_model: 'fp16',
      decoder_model_merged: 'q4',
    })
    expect(resolveModelDtype(preset, 'wasm')).toEqual({
      encoder_model: 'q8',
      decoder_model_merged: 'q8',
    })
  })
})