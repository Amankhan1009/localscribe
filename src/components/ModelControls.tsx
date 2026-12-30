import { DEFAULT_MODEL_ID, getModelPreset, MODEL_PRESETS, type ModelId } from '../core/models'
import { formatBytes } from '../core/telemetry'

export interface AggregateProgress {
  /** 0..100 overall byte-weighted progress, or null when indeterminate (e.g., shader compile / inference). */
  percent: number | null
  activeFile: string | null
  loadedBytes: number
  totalBytes: number
  filesDone: number
  filesTotal: number
}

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
  progress: AggregateProgress | null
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
    progress && progress.percent !== null && Number.isFinite(progress.percent)
      ? Math.max(0, Math.min(100, Math.round(progress.percent)))
      : null

  const showProgressArea = isBusy || Boolean(statusMessage) || Boolean(progress)
  const showIndeterminate = isBusy && pct === null

  let detailLine = ''
  if (progress) {
    const parts: string[] = []
    if (progress.activeFile) {
      const shortName = progress.activeFile.split('/').pop() ?? progress.activeFile
      parts.push(shortName)
    }
    if (progress.totalBytes > 0) {
      parts.push(`${formatBytes(progress.loadedBytes)} / ${formatBytes(progress.totalBytes)}`)
    }
    if (progress.filesTotal > 1) {
      parts.push(`${progress.filesDone}/${progress.filesTotal} files`)
    }
    detailLine = parts.join(' · ')
  }

  return (
    <section className="rail-section" aria-label="Model settings">
      <div className="section-header">
        <h2 className="section-title">Model</h2>
        <span className="section-meta" title="Total size across all cached models">
          {formatBytes(cacheSizeBytes)} total
        </span>
      </div>

      <div className="field">
        <label htmlFor="model-select">Whisper checkpoint</label>
        <select
          id="model-select"
          value={selectedModelId}
          disabled={isBusy}
          onChange={(e) => onSelectModel(e.target.value as ModelId)}
        >
          {MODEL_PRESETS.map((item) => {
            const shortName = item.repoId.replace(/^onnx-community\//, '')
            const size = item.paramsLabel.replace(/\s*params$/, '')
            const flags: string[] = []
            if (!item.englishOnly) flags.push('multi')
            if (item.id === DEFAULT_MODEL_ID) flags.push('default')
            const suffix = flags.length > 0 ? ` (${flags.join(', ')})` : ''
            return (
              <option key={item.id} value={item.id}>
                {shortName} · {size}
                {suffix}
              </option>
            )
          })}
        </select>
        <span className="subtle mono" style={{ fontSize: 11 }}>
          Source:{' '}
          <a
            href={`https://huggingface.co/${preset.repoId}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'inherit' }}
          >
            {preset.repoId}
          </a>
        </span>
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

      {preset.warning && (
        <div className="notice notice-warn" style={{ marginTop: 10 }}>
          {preset.warning}
        </div>
      )}

      {loadedLabel && !isBusy && (
        <p className="subtle" style={{ margin: '10px 0 0' }}>
          <span className="status-dot" style={{ display: 'inline-block', marginRight: 6 }} />
          {loadedLabel}
        </p>
      )}

      {showProgressArea && (
        <div className="progress-wrap" aria-live="polite">
          <div className="progress-top">
            <span className="progress-label">{statusMessage ?? 'Working...'}</span>
            {pct !== null && <span className="progress-pct">{pct}%</span>}
          </div>

          {(pct !== null || showIndeterminate) && (
            <div
              className="progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct ?? undefined}
              aria-label={statusMessage ?? 'Progress'}
            >
              {pct !== null ? (
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              ) : (
                <div className="progress-fill-indeterminate" />
              )}
            </div>
          )}

          {detailLine && <div className="progress-detail">{detailLine}</div>}
        </div>
      )}
    </section>
  )
}
