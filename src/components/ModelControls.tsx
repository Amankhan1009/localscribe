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
  { value: '', label: 'Auto-detect' },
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
    <section className="rail-section" aria-label="Model settings">
      <div className="section-header">
        <h2 className="section-title">Model</h2>
        <span className="section-meta">{formatBytes(cacheSizeBytes)} cached</span>
      </div>

      <div className="field">
        <label htmlFor="model-select">Whisper checkpoint</label>
        <select
          id="model-select"
          value={selectedModelId}
          disabled={isBusy}
          onChange={(e) => onSelectModel(e.target.value as ModelId)}
        >
          {MODEL_PRESETS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label} — {item.paramsLabel}
            </option>
          ))}
        </select>
      </div>

      {!preset.englishOnly && (
        <div className="field">
          <label htmlFor="language-select">Language</label>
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

      <div className="btn-row" style={{ marginTop: 12, justifyContent: 'space-between' }}>
        <div className="btn-row">
          <button
            type="button"
            className="btn btn-sm"
            disabled={isBusy}
            onClick={onLoadModel}
          >
            {isLoaded ? 'Reload' : 'Preload'}
          </button>
          {isBusy && (
            <button type="button" className="btn btn-danger btn-sm" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>

        <button
          type="button"
          className="btn-link"
          disabled={isBusy}
          onClick={onClearCache}
        >
          Clear cache
        </button>
      </div>

      {loadedLabel && (
        <p className="subtle" style={{ margin: '10px 0 0' }}>
          <span className="status-dot" style={{ display: 'inline-block', marginRight: 6 }} />
          {loadedLabel}
        </p>
      )}

      {(statusMessage || progress) && (
        <div className="progress-wrap" aria-live="polite">
          <div className="progress-meta">
            <span>{statusMessage ?? progress?.status ?? 'Working...'}</span>
            {(progress?.file || pct !== null) && (
              <span className="progress-meta-file">
                {progress?.file ?? ''}
                {pct !== null ? ` ${pct}%` : ''}
              </span>
            )}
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
