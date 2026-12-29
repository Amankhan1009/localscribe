import { getModelPreset, type ExecutionBackend, type ModelId } from './models'

export interface CapabilityProbeInput {
  webgpuSupported: boolean
  webgpuAdapterFound: boolean
  webgpuError?: string
  hasShaderF16: boolean
  adapterLabel: string | null
  wasmSupported: boolean
  crossOriginIsolated: boolean
  storageQuotaBytes: number | null
  storageUsageBytes: number | null
}

export interface DeviceCapabilities {
  recommendedBackend: ExecutionBackend
  recommendedModelId: ModelId
  webgpuAvailable: boolean
  hasShaderF16: boolean
  adapterLabel: string | null
  wasmSupported: boolean
  threadedWasmAvailable: boolean
  storageAvailableMB: number | null
  storageQuotaMB: number | null
  storageUsageMB: number | null
  notes: string[]
  canRunInference: boolean
}

const MB = 1024 * 1024

function toMB(bytes: number | null): number | null {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) {
    return null
  }
  return Math.floor(bytes / MB)
}

export function buildCapabilityReport(probe: CapabilityProbeInput): DeviceCapabilities {
  const webgpuAvailable = probe.webgpuSupported && probe.webgpuAdapterFound
  const threadedWasmAvailable = probe.wasmSupported && probe.crossOriginIsolated
  const canRunInference = webgpuAvailable || probe.wasmSupported

  const quotaMB = toMB(probe.storageQuotaBytes)
  const usageMB = toMB(probe.storageUsageBytes)
  const storageAvailableMB =
    probe.storageQuotaBytes !== null &&
    probe.storageUsageBytes !== null &&
    Number.isFinite(probe.storageQuotaBytes) &&
    Number.isFinite(probe.storageUsageBytes)
      ? Math.max(0, Math.floor((probe.storageQuotaBytes - probe.storageUsageBytes) / MB))
      : null

  const notes: string[] = []
  const recommendedBackend: ExecutionBackend = webgpuAvailable ? 'webgpu' : 'wasm'
  let recommendedModelId: ModelId = webgpuAvailable ? 'base-en' : 'tiny-en'

  if (!webgpuAvailable) {
    if (!probe.webgpuSupported) {
      notes.push('WebGPU is not supported in this browser; using WASM (CPU) fallback.')
    } else if (probe.webgpuError) {
      notes.push(`WebGPU initialization failed (${probe.webgpuError}); using WASM (CPU) fallback.`)
    } else {
      notes.push('No compatible WebGPU adapter was found; using WASM (CPU) fallback.')
    }
  } else if (!probe.hasShaderF16) {
    notes.push('WebGPU adapter lacks shader-f16; fp16 models will fall back to fp32 where needed.')
  }

  if (!probe.wasmSupported) {
    notes.push('WebAssembly is unavailable. This browser cannot run local Whisper inference.')
  } else if (!probe.crossOriginIsolated) {
    notes.push(
      'Cross-origin isolation is off; WASM fallback will run single-threaded (slower than multi-threaded).',
    )
  }

  if (storageAvailableMB !== null) {
    const basePreset = getModelPreset('base-en')
    const tinyPreset = getModelPreset('tiny-en')

    if (storageAvailableMB < tinyPreset.minRecommendedStorageMB) {
      recommendedModelId = 'tiny-en'
      notes.push(
        `Low browser storage (~${storageAvailableMB} MB free). Model caching may fail; clear site data if needed.`,
      )
    } else if (storageAvailableMB < basePreset.minRecommendedStorageMB) {
      recommendedModelId = 'tiny-en'
      notes.push(
        `Limited browser storage (~${storageAvailableMB} MB free); recommending Whisper Tiny.`,
      )
    }
  }

  return {
    recommendedBackend,
    recommendedModelId,
    webgpuAvailable,
    hasShaderF16: webgpuAvailable ? probe.hasShaderF16 : false,
    adapterLabel: webgpuAvailable ? probe.adapterLabel : null,
    wasmSupported: probe.wasmSupported,
    threadedWasmAvailable,
    storageAvailableMB,
    storageQuotaMB: quotaMB,
    storageUsageMB: usageMB,
    notes,
    canRunInference,
  }
}

function formatAdapterLabel(adapter: GPUAdapter): string | null {
  const info = adapter.info
  const parts = [info.vendor, info.architecture, info.device, info.description]
    .map((value) => value.trim())
    .filter(Boolean)

  if (parts.length === 0) {
    return null
  }
  return Array.from(new Set(parts)).join(' • ')
}

export async function detectDeviceCapabilities(): Promise<DeviceCapabilities> {
  const hasNavigator = typeof navigator !== 'undefined'
  const wasmSupported =
    typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function'
  const crossOriginIsolated = globalThis.crossOriginIsolated === true

  const webgpuSupported = hasNavigator && 'gpu' in navigator && Boolean(navigator.gpu)
  let webgpuAdapterFound = false
  let webgpuError: string | undefined
  let hasShaderF16 = false
  let adapterLabel: string | null = null

  if (webgpuSupported && navigator.gpu) {
    try {
      const adapter = await navigator.gpu.requestAdapter()
      if (adapter) {
        webgpuAdapterFound = true
        hasShaderF16 = adapter.features.has('shader-f16')
        adapterLabel = formatAdapterLabel(adapter)
      }
    } catch (error) {
      webgpuError = error instanceof Error ? error.message : String(error)
    }
  }

  let storageQuotaBytes: number | null = null
  let storageUsageBytes: number | null = null

  if (hasNavigator && navigator.storage && typeof navigator.storage.estimate === 'function') {
    try {
      const estimate = await navigator.storage.estimate()
      storageQuotaBytes = typeof estimate.quota === 'number' ? estimate.quota : null
      storageUsageBytes = typeof estimate.usage === 'number' ? estimate.usage : null
    } catch {
      // Storage estimation is optional and may throw in restricted/private contexts.
    }
  }

  return buildCapabilityReport({
    webgpuSupported,
    webgpuAdapterFound,
    webgpuError,
    hasShaderF16,
    adapterLabel,
    wasmSupported,
    crossOriginIsolated,
    storageQuotaBytes,
    storageUsageBytes,
  })
}