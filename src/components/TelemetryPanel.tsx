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
    <section className="rail-section" aria-label="Run details">
      <details className="disclosure" open={Boolean(metrics)}>
        <summary>
          <span className="section-title">Run details</span>
          <span className="section-meta">
            {summary ? summary.inferenceLabel : '—'}{' '}
            <span className="disclosure-chevron" aria-hidden="true">
              ▸
            </span>
          </span>
        </summary>

        <div className="disclosure-body">
          {fellBackToWasm && (
            <div className="notice notice-warn" style={{ marginBottom: 8 }}>
              WebGPU unavailable — ran on WASM (CPU).
            </div>
          )}

          {metrics && summary ? (
            <div className="kv-list">
              <div className="kv-row">
                <span className="kv-key">Source</span>
                <span className="kv-val">{metrics.inputSource}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Backend</span>
                <span className="kv-val">{metrics.backend.toUpperCase()}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Model</span>
                <span className="kv-val">
                  {metrics.modelId} ({metrics.dtypeLabel})
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Model load</span>
                <span className="kv-val">{summary.modelLoadLabel}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Audio</span>
                <span className="kv-val">
                  {formatDisplayTimestamp(metrics.audioDurationSeconds)}
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Inference</span>
                <span className="kv-val">{summary.inferenceLabel}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">RTF</span>
                <span className="kv-val">{summary.rtfLabel}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Cache</span>
                <span className="kv-val">{summary.cacheSizeLabel}</span>
              </div>
            </div>
          ) : (
            <p className="subtle" style={{ margin: 0 }}>
              Metrics appear after a run.
              {cacheSizeBytes !== null && ` Cache: ${(cacheSizeBytes / (1024 * 1024)).toFixed(1)} MB.`}
            </p>
          )}

          <p className="subtle" style={{ margin: '10px 0 0' }}>
            Processed locally in browser memory. Audio never leaves this device.
          </p>
        </div>
      </details>
    </section>
  )
}
