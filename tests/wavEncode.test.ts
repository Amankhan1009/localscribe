import { describe, expect, it } from 'vitest'
import { encodePcmToWavBytes } from '../src/media/wavEncode'

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.slice(start, start + length))
}

describe('encodePcmToWavBytes', () => {
  it('writes a valid 44-byte RIFF/WAVE header with expected size and sample rate', () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1, -1])
    const wav = encodePcmToWavBytes(samples, 16_000)
    const view = new DataView(wav.buffer)

    expect(wav.byteLength).toBe(44 + samples.length * 2)
    expect(readAscii(wav, 0, 4)).toBe('RIFF')
    expect(readAscii(wav, 8, 4)).toBe('WAVE')
    expect(readAscii(wav, 12, 4)).toBe('fmt ')
    expect(readAscii(wav, 36, 4)).toBe('data')

    expect(view.getUint16(20, true)).toBe(1) // PCM
    expect(view.getUint16(22, true)).toBe(1) // mono
    expect(view.getUint32(24, true)).toBe(16_000) // sample rate
    expect(view.getUint16(34, true)).toBe(16) // bits per sample
    expect(view.getUint32(40, true)).toBe(samples.length * 2)
  })

  it('clamps out-of-range and non-finite samples safely', () => {
    const samples = new Float32Array([2.5, -2.5, Number.NaN])
    const wav = encodePcmToWavBytes(samples, 16_000)
    const view = new DataView(wav.buffer)

    expect(view.getInt16(44, true)).toBe(32767)
    expect(view.getInt16(46, true)).toBe(-32768)
    expect(view.getInt16(48, true)).toBe(0)
  })

  it('rejects invalid sample rates', () => {
    expect(() => encodePcmToWavBytes(new Float32Array([0]), 0)).toThrow()
    expect(() => encodePcmToWavBytes(new Float32Array([0]), -16_000)).toThrow()
  })
})
