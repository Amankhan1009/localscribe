import { getModelPreset, MODEL_PRESETS, type ModelId } from '../core/models'
import { formatBytes } from '../core/telemetry'
import type { ModelProgressPayload } from '../worker/protocol'

interface ModelControlsProps {
  selectedModelId: ModelId
  onSelectModel: (id: ModelId) => void
  language: string
  onLanguageChange: (language: string) => void
  isBusy: boolean
  isLoaded: boolean
  loadedLabel: string | null
  cacheSizeBytes: number | null
  statusMessage: string | null
  progress: ModelProgressPayload | null
  onLoadModel: () => void
  onCancel: () => void
  onClearCache: () => void
}

const MULTILINGUAL_OPTIONS = [
  { value: '', label: 'Auto-detect language' },
  { value: 'english', label: 'English' },
  { value: 'hindi', label: 'Hindi' },
  { value: 'spanish', label: 'Spanish' },
  { value: 'french', label: 'French' },
  { value: 'german', label: 'German' },
  { value: 'japanese', label: 'Japanese' },
] as const

export function ModelControls({
  selectedModelId,
  onSelectModel,
  language,
  onLanguageChange,
  isBusy,
  isLoaded,
  loadedLabel,
  cacheSizeBytes,
  statusMessage,
  progress,
  onLoadModel,
  onCancel,
  onClearCache,
}: ModelControlsProps) {
  const preset = getModelPreset(selectedModelId)
  const pct =
    progress && typeof progress.progress === 'number' && Number.isFinite(progress.progress)
      ? Math.max(0, Math.min(100, Math.round(progress.progress)))
      : null

  return (
    <section className="card" aria-label="Whisper model controls">
      <div className="card-header">
        <h2 className="card-title">Model &amp; Offline Cache</h2>
        <span className="muted mono">Cache: {formatBytes(cacheSizeBytes)}</span>
      </div>

      <div className="form-grid">
        <div className="field">
          <label htmlFor="model-select">Whisper Preset (one-time download)</label>
          <select
            id="model-select"
            value={selectedModelId}
            disabled={isBusy}
            onChange={(e) => onSelectModel(e.target.value as ModelId)}
          >
            {MODEL_PRESETS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label} ({item.paramsLabel})
              </option>
            ))}
          </select>
        </div>

        {!preset.englishOnly && (
          <div className="field">
            <label htmlFor="language-select">Spoken Language</label>
            <select
              id="language-select"
              value={language}
              disabled={isBusy}
              onChange={(e) => onLanguageChange(e.target.value)}
            >
              {MULTILINGUAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="btn-row">
          <button
            type="button"
            className="btn btn-primary"
            disabled={isBusy}
            onClick={onLoadModel}
          >
            {isLoaded ? 'Reload Model' : 'Preload Model'}
          </button>
          {isBusy && (
            <button type="button" className="btn btn-danger" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button
            type="button"
            className="btn"
            disabled={isBusy}
            onClick={onClearCache}
          >
            Clear Cached Models
          </button>
        </div>
      </div>

      <p className="muted" style={{ margin: '10px 0 0' }}>
        {preset.summary} Repo: <span className="mono">{preset.repoId}</span>
      </p>

      {loadedLabel && (
        <div style={{ marginTop: 8 }}>
          <span className="badge badge-ok">Ready: {loadedLabel}</span>
        </div>
      )}

      {(statusMessage || progress) && (
        <div className="progress-wrap" aria-live="polite">
          <div className="progress-meta">
            <span>{statusMessage ?? progress?.status ?? 'Working...'}</span>
            <span className="mono">
              {progress?.file ? `${progress.file}` : ''}
              {pct !== null ? ` (${pct}%)` : ''}
            </span>
          </div>
          {pct !== null && (
            <div
              className="progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
            >
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
      )}
    </section>
  )
}