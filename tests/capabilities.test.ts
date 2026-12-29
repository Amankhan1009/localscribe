import { describe, expect, it } from 'vitest'
import { buildCapabilityReport } from '../src/core/capabilities'

const MB = 1024 * 1024

describe('buildCapabilityReport', () => {
  it('recommends WebGPU and base-en on capable devices with shader-f16', () => {
    const report = buildCapabilityReport({
      webgpuSupported: true,
      webgpuAdapterFound: true,
      hasShaderF16: true,
      adapterLabel: 'Apple • Metal',
      wasmSupported: true,
      crossOriginIsolated: true,
      storageQuotaBytes: 5000 * MB,
      storageUsageBytes: 200 * MB,
    })

    expect(report.recommendedBackend).toBe('webgpu')
    expect(report.recommendedModelId).toBe('base-en')
    expect(report.webgpuAvailable).toBe(true)
    expect(report.hasShaderF16).toBe(true)
    expect(report.threadedWasmAvailable).toBe(true)
    expect(report.storageAvailableMB).toBe(4800)
    expect(report.canRunInference).toBe(true)
    expect(report.notes).toEqual([])
  })

  it('warns when WebGPU lacks shader-f16', () => {
    const report = buildCapabilityReport({
      webgpuSupported: true,
      webgpuAdapterFound: true,
      hasShaderF16: false,
      adapterLabel: null,
      wasmSupported: true,
      crossOriginIsolated: true,
      storageQuotaBytes: null,
      storageUsageBytes: null,
    })

    expect(report.webgpuAvailable).toBe(true)
    expect(report.hasShaderF16).toBe(false)
    expect(report.notes.some((n) => n.includes('shader-f16'))).toBe(true)
  })

  it('falls back to WASM and tiny-en when WebGPU is unavailable', () => {
    const report = buildCapabilityReport({
      webgpuSupported: false,
      webgpuAdapterFound: false,
      hasShaderF16: false,
      adapterLabel: null,
      wasmSupported: true,
      crossOriginIsolated: true,
      storageQuotaBytes: 2000 * MB,
      storageUsageBytes: 100 * MB,
    })

    expect(report.recommendedBackend).toBe('wasm')
    expect(report.recommendedModelId).toBe('tiny-en')
    expect(report.webgpuAvailable).toBe(false)
    expect(report.threadedWasmAvailable).toBe(true)
    expect(report.canRunInference).toBe(true)
    expect(report.notes.some((n) => n.includes('not supported'))).toBe(true)
  })

  it('records WebGPU adapter error cleanly and notes single-threaded WASM', () => {
    const report = buildCapabilityReport({
      webgpuSupported: true,
      webgpuAdapterFound: false,
      webgpuError: 'Adapter blocked',
      hasShaderF16: false,
      adapterLabel: null,
      wasmSupported: true,
      crossOriginIsolated: false,
      storageQuotaBytes: 400 * MB,
      storageUsageBytes: 50 * MB,
    })

    expect(report.recommendedBackend).toBe('wasm')
    expect(report.threadedWasmAvailable).toBe(false)
    expect(report.notes.some((n) => n.includes('Adapter blocked'))).toBe(true)
    expect(report.notes.some((n) => n.includes('single-threaded'))).toBe(true)
  })

  it('downgrades recommendation to tiny-en and warns when storage is tight', () => {
    const report = buildCapabilityReport({
      webgpuSupported: true,
      webgpuAdapterFound: true,
      hasShaderF16: true,
      adapterLabel: 'GPU',
      wasmSupported: true,
      crossOriginIsolated: true,
      storageQuotaBytes: 300 * MB,
      storageUsageBytes: 150 * MB,
    })

    expect(report.recommendedBackend).toBe('webgpu')
    expect(report.recommendedModelId).toBe('tiny-en')
    expect(report.storageAvailableMB).toBe(150)
    expect(report.notes.some((n) => n.includes('Low browser storage'))).toBe(true)
  })

  it('marks canRunInference false when neither WebGPU nor WASM works', () => {
    const report = buildCapabilityReport({
      webgpuSupported: false,
      webgpuAdapterFound: false,
      hasShaderF16: false,
      adapterLabel: null,
      wasmSupported: false,
      crossOriginIsolated: false,
      storageQuotaBytes: null,
      storageUsageBytes: null,
    })

    expect(report.canRunInference).toBe(false)
  })
})