import { describe, expect, it } from 'vitest'
import {
  exportAsJson,
  exportAsMarkdown,
  exportAsSrt,
  exportAsTxt,
  formatDisplayTimestamp,
  formatSrtTimestamp,
  sanitizeExportFilename,
  type TranscriptSegment,
} from '../src/core/exporters'

const sampleSegments: TranscriptSegment[] = [
  { start: 0, end: 4.5, text: ' Hello world. ' },
  { start: 4.5, end: null, text: 'Private transcription offline.' },
  { start: 9, end: 10, text: '   ' },
]

describe('timestamp formatting', () => {
  it('formats display timestamps with hours only when needed', () => {
    expect(formatDisplayTimestamp(65)).toBe('01:05')
    expect(formatDisplayTimestamp(3661)).toBe('01:01:01')
    expect(formatDisplayTimestamp(-3)).toBe('00:00')
  })

  it('rounds SRT timestamps safely without 1000ms overflow', () => {
    expect(formatSrtTimestamp(0)).toBe('00:00:00,000')
    expect(formatSrtTimestamp(59.9999)).toBe('00:01:00,000')
    expect(formatSrtTimestamp(3661.234)).toBe('01:01:01,234')
  })
})

describe('exporters', () => {
  it('exports plain text skipping blank segments', () => {
    expect(exportAsTxt(sampleSegments)).toBe('Hello world.\n\nPrivate transcription offline.')
  })

  it('exports valid SRT using fallback duration when end is null', () => {
    const srt = exportAsSrt(sampleSegments, 12.5)
    expect(srt).toContain('1\n00:00:00,000 --> 00:00:04,500\nHello world.')
    expect(srt).toContain('2\n00:00:04,500 --> 00:00:12,500\nPrivate transcription offline.')
    expect(srt).not.toContain('3\n')
  })

  it('exports markdown with metadata header and timestamped rows', () => {
    const md = exportAsMarkdown(sampleSegments, {
      sourceName: 'interview.mp3',
      backend: 'webgpu',
      modelRepoId: 'onnx-community/whisper-base.en',
      durationSeconds: 12.5,
    })
    expect(md).toContain('# Transcript')
    expect(md).toContain('`WEBGPU`')
    expect(md).toContain('**[00:00 – 00:04]** Hello world.')
  })

  it('exports parseable JSON with merged text and cleaned segments', () => {
    const parsed = JSON.parse(exportAsJson(sampleSegments, { backend: 'wasm' }))
    expect(parsed.meta.backend).toBe('wasm')
    expect(parsed.text).toBe('Hello world. Private transcription offline.')
    expect(parsed.segments).toHaveLength(2)
  })
})

describe('sanitizeExportFilename', () => {
  it('strips source extension and unsafe characters', () => {
    expect(sanitizeExportFilename('my/secret:clip?.mp4', 'srt')).toBe('my-secret-clip.srt')
    expect(sanitizeExportFilename('   ', 'txt')).toBe('localscribe-transcript.txt')
  })
})