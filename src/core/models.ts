export type ExecutionBackend = 'webgpu' | 'wasm'

export type ModelDtype = 'fp32' | 'fp16' | 'q8' | 'q4'

export type ModelId = 'tiny-en' | 'base-en' | 'small-en' | 'base-multi' | 'large-v3-turbo'

export interface WhisperComponentDtypes {
  encoder_model: ModelDtype
  decoder_model_merged: ModelDtype
}

export interface ModelPreset {
  id: ModelId
  label: string
  repoId: string
  paramsLabel: string
  englishOnly: boolean
  minRecommendedStorageMB: number
  summary: string
  warning?: string
  dtypes: Record<ExecutionBackend, WhisperComponentDtypes>
}

export const MODEL_PRESETS: readonly ModelPreset[] = [
  {
    id: 'tiny-en',
    label: 'Tiny (English)',
    repoId: 'onnx-community/whisper-tiny.en',
    paramsLabel: '~39M params',
    englishOnly: true,
    minRecommendedStorageMB: 250,
    summary: 'Fastest option for older laptops, mobile devices, and quick drafts.',
    dtypes: {
      webgpu: { encoder_model: 'fp16', decoder_model_merged: 'q4' },
      wasm: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    },
  },
  {
    id: 'base-en',
    label: 'Base (English)',
    repoId: 'onnx-community/whisper-base.en',
    paramsLabel: '~74M params',
    englishOnly: true,
    minRecommendedStorageMB: 450,
    summary: 'Recommended default balancing speed, memory, and English accuracy.',
    dtypes: {
      webgpu: { encoder_model: 'fp16', decoder_model_merged: 'q4' },
      wasm: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    },
  },
  {
    id: 'base-multi',
    label: 'Base (Multilingual)',
    repoId: 'onnx-community/whisper-base',
    paramsLabel: '~74M params',
    englishOnly: false,
    minRecommendedStorageMB: 450,
    summary: 'Supports multiple languages with balanced speed and footprint.',
    dtypes: {
      webgpu: { encoder_model: 'fp16', decoder_model_merged: 'q4' },
      wasm: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    },
  },
  {
    id: 'small-en',
    label: 'Small (English)',
    repoId: 'onnx-community/whisper-small.en',
    paramsLabel: '~244M params',
    englishOnly: true,
    minRecommendedStorageMB: 1000,
    summary: 'Higher accuracy for accents and technical speech. Best on desktop GPUs.',
    dtypes: {
      webgpu: { encoder_model: 'fp16', decoder_model_merged: 'q4' },
      wasm: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    },
  },
  {
    id: 'large-v3-turbo',
    label: 'Large v3 Turbo',
    repoId: 'onnx-community/whisper-large-v3-turbo',
    paramsLabel: '~809M params',
    englishOnly: false,
    minRecommendedStorageMB: 2000,
    summary: 'Highest accuracy, casing, and punctuation across languages (multilingual).',
    warning:
      '~1.5 GB one-time download (may take several minutes on Wi-Fi). Best on desktop WebGPU (8 GB+ RAM); very slow on CPU (WASM).',
    dtypes: {
      webgpu: { encoder_model: 'fp16', decoder_model_merged: 'q4' },
      wasm: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    },
  },
] as const

export const DEFAULT_MODEL_ID: ModelId = 'base-en'

export function getModelPreset(id: ModelId): ModelPreset {
  const preset = MODEL_PRESETS.find((item) => item.id === id)
  if (!preset) {
    throw new Error(`Unknown model preset: ${id}`)
  }
  return preset
}

export function resolveModelDtype(
  preset: ModelPreset,
  backend: ExecutionBackend,
): WhisperComponentDtypes {
  return preset.dtypes[backend]
}