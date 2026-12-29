import type { DeviceCapabilities } from '../core/capabilities'
import { getModelPreset } from '../core/models'

interface CapabilityBannerProps {
  capabilities: DeviceCapabilities | null
  isDetecting: boolean
}

export function CapabilityBanner({ capabilities, isDetecting }: CapabilityBannerProps) {
  if (isDetecting) {
    return (
      <section className="card" aria-live="polite">
        <div className="muted">Probing WebGPU, WebAssembly, and local storage capacity...</div>
      </section>
    )
  }

  if (!capabilities) {
    return null
  }

  const recommendedPreset = getModelPreset(capabilities.recommendedModelId)

  return (
    <section className="card" aria-label="Device capabilities">
      <div className="card-header">
        <h2 className="card-title">Device Capability Check</h2>
        <span className="muted">
          Recommended: <strong>{recommendedPreset.label}</strong> on{' '}
          <span className="mono">{capabilities.recommendedBackend.toUpperCase()}</span>
        </span>
      </div>

      <div className="badge-row">
        <span className={`badge ${capabilities.webgpuAvailable ? 'badge-ok' : 'badge-warn'}`}>
          WebGPU: {capabilities.webgpuAvailable ? 'Available' : 'Fallback to WASM'}
        </span>
        {capabilities.webgpuAvailable && (
          <span className={`badge ${capabilities.hasShaderF16 ? 'badge-ok' : 'badge-warn'}`}>
            shader-f16: {capabilities.hasShaderF16 ? 'Yes' : 'No (fp32 fallback)'}
          </span>
        )}
        <span
          className={`badge ${capabilities.threadedWasmAvailable ? 'badge-ok' : 'badge-warn'}`}
        >
          WASM Threads: {capabilities.threadedWasmAvailable ? 'Multi-threaded' : 'Single-threaded'}
        </span>
        <span className="badge">
          Free Storage:{' '}
          {capabilities.storageAvailableMB !== null
            ? `${capabilities.storageAvailableMB} MB`
            : 'Unavailable'}
        </span>
        {capabilities.adapterLabel && (
          <span className="badge mono">{capabilities.adapterLabel}</span>
        )}
      </div>

      {capabilities.notes.length > 0 && (
        <div className="alert alert-warn">
          <ul className="alert-list">
            {capabilities.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}