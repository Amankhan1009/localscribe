import { formatDisplayTimestamp } from '../core/exporters'
import { summarizeMetrics, type InferenceMetrics } from '../core/telemetry'

interface TelemetryPanelProps {
  metrics: InferenceMetrics | null
  fellBackToWasm: boolean
  cacheSizeBytes: number | null
}

export function TelemetryPanel({
  metrics,
  fellBackToWasm,
  cacheSizeBytes,
}: TelemetryPanelProps) {
  const summary = metrics ? summarizeMetrics(metrics) : null

  return (
    <section className="card" aria-label="Inference telemetry and privacy proof">
      <div className="card-header">
        <h2 className="card-title">Telemetry &amp; Privacy Proof</h2>
        {fellBackToWasm && <span className="badge badge-warn">WebGPU fell back to WASM</span>}
      </div>

      {metrics && summary ? (
        <div className="metrics-grid">
          <div className="metric-box">
            <div className="metric-label">Input Source</div>
            <div className="metric-value">{metrics.inputSource.toUpperCase()}</div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Backend Used</div>
            <div className="metric-value">{metrics.backend.toUpperCase()}</div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Model / Dtype</div>
            <div className="metric-value">
              {metrics.modelId} · {metrics.dtypeLabel}
            </div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Model Load Time</div>
            <div className="metric-value">{summary.modelLoadLabel}</div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Audio Duration</div>
            <div className="metric-value">
              {formatDisplayTimestamp(metrics.audioDurationSeconds)}
            </div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Inference Time</div>
            <div className="metric-value">{summary.inferenceLabel}</div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Real-Time Factor</div>
            <div className="metric-value">{summary.rtfLabel}</div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Cache Size</div>
            <div className="metric-value">{summary.cacheSizeLabel}</div>
          </div>
        </div>
      ) : (
        <p className="muted" style={{ margin: 0 }}>
          Run a transcription to measure real load time, inference duration, and Real-Time Factor
          (RTF = inference time / audio duration).{' '}
          {cacheSizeBytes !== null && (
            <span className="mono">
              Current cache: {(cacheSizeBytes / (1024 * 1024)).toFixed(1)} MB
            </span>
          )}
        </p>
      )}

      <p className="muted" style={{ margin: '12px 0 0' }}>
        <strong>Zero-upload check:</strong> Once a model is cached, open DevTools → Network (or
        turn off Wi-Fi) and transcribe again. Zero audio bytes leave your device.
      </p>
    </section>
  )
}