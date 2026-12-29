/**
 * Encodes mono Float32 PCM samples in [-1, 1] into a standard 16-bit PCM WAV Blob.
 *
 * Why use WAV for mic recordings and video-extracted audio?
 * - Universal playback and seeking across Chrome, Safari, Firefox, QuickTime, and editors.
 * - Fixes MediaRecorder WebM blobs that lack duration metadata (which breaks <audio> scrubbing).
 */
export function encodePcmToWavBytes(samples: Float32Array, sampleRate: number): Uint8Array {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error(`Invalid sample rate: ${sampleRate}`)
  }

  const numChannels = 1
  const bitsPerSample = 16
  const bytesPerSample = bitsPerSample / 8
  const blockAlign = numChannels * bytesPerSample
  const byteRate = Math.round(sampleRate) * blockAlign
  const dataByteLength = samples.length * bytesPerSample
  const headerByteLength = 44

  const buffer = new ArrayBuffer(headerByteLength + dataByteLength)
  const view = new DataView(buffer)

  // RIFF chunk descriptor
  writeAscii(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataByteLength, true)
  writeAscii(view, 8, 'WAVE')

  // fmt sub-chunk
  writeAscii(view, 12, 'fmt ')
  view.setUint32(16, 16, true) // PCM sub-chunk size
  view.setUint16(20, 1, true) // Audio format: 1 = linear PCM
  view.setUint16(22, numChannels, true)
  view.setUint32(24, Math.round(sampleRate), true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, bitsPerSample, true)

  // data sub-chunk
  writeAscii(view, 36, 'data')
  view.setUint32(40, dataByteLength, true)

  let offset = headerByteLength
  for (let i = 0; i < samples.length; i += 1) {
    const raw = samples[i]
    const clamped = Number.isFinite(raw) ? Math.max(-1, Math.min(1, raw)) : 0
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff)
    view.setInt16(offset, int16, true)
    offset += 2
  }

  return new Uint8Array(buffer)
}

export function encodePcmToWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const bytes = encodePcmToWavBytes(samples, sampleRate)
  // Pass a fresh ArrayBuffer slice so TS strictly accepts BlobPart without SharedArrayBuffer union issues.
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  return new Blob([arrayBuffer], { type: 'audio/wav' })
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i))
  }
}
