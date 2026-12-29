import type { DeviceCapabilities } from '../core/capabilities'
import { getModelPreset } from '../core/models'

interface CapabilityBannerProps {
  capabilities: DeviceCapabilities | null
  isDetecting: boolean
}

export function CapabilityBanner({ capabilities, isDetecting }: CapabilityBannerProps) {
  if (isDetecting) {
    return (
      <section className="rail-section" aria-live="polite">
        <div className="section-title">System</div>
        <p className="subtle" style={{ margin: '6px 0 0' }}>
          Checking WebGPU, WebAssembly, and storage...
        </p>
      </section>
    )
  }

  if (!capabilities) {
    return null
  }

  const recommendedPreset = getModelPreset(capabilities.recommendedModelId)
  const hasNotes = capabilities.notes.length > 0

  return (
    <section className="rail-section" aria-label="System capabilities">
      <details className="disclosure" open={hasNotes || !capabilities.webgpuAvailable}>
        <summary>
          <span className="section-title">System</span>
          <span className="section-meta">
            {capabilities.recommendedBackend.toUpperCase()}{' '}
            <span className="disclosure-chevron" aria-hidden="true">
              ▸
            </span>
          </span>
        </summary>

        <div className="disclosure-body">
          <div className="kv-list">
            <div className="kv-row">
              <span className="kv-key">Acceleration</span>
              <span className="kv-val">
                {capabilities.webgpuAvailable ? 'WebGPU' : 'WASM (CPU)'}
              </span>
            </div>
            {capabilities.webgpuAvailable && (
              <div className="kv-row">
                <span className="kv-key">shader-f16</span>
                <span className="kv-val">{capabilities.hasShaderF16 ? 'Supported' : 'Fallback fp32'}</span>
              </div>
            )}
            <div className="kv-row">
              <span className="kv-key">WASM threads</span>
              <span className="kv-val">
                {capabilities.threadedWasmAvailable ? 'Multi-threaded' : 'Single-threaded'}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Free storage</span>
              <span className="kv-val">
                {capabilities.storageAvailableMB !== null
                  ? `${capabilities.storageAvailableMB} MB`
                  : 'Unknown'}
              </span>
            </div>
            {capabilities.adapterLabel && (
              <div className="kv-row">
                <span className="kv-key">GPU</span>
                <span className="kv-val">{capabilities.adapterLabel}</span>
              </div>
            )}
            <div className="kv-row">
              <span className="kv-key">Default model</span>
              <span className="kv-val">{recommendedPreset.label}</span>
            </div>
          </div>

          {hasNotes && (
            <div className="notice notice-warn" style={{ marginTop: 10 }}>
              <ul>
                {capabilities.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </details>
    </section>
  )
}
