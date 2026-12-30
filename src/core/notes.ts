import type { ExecutionBackend } from './models'

export const NOTES_MODEL_REPO_ID = 'onnx-community/Qwen2.5-0.5B-Instruct'
export const NOTES_MODEL_LABEL = 'Qwen2.5 0.5B Instruct'
export const MAX_NOTES_INPUT_CHARS = 12_000

export interface ChatMessage {
  role: 'system' | 'user'
  content: string
}

export interface PreparedNotesInput {
  text: string
  truncated: boolean
  originalChars: number
}

export function resolveNotesDtype(
  _backend: ExecutionBackend,
  _hasShaderF16: boolean,
): 'q4' {
  // Prefer standard q4 over q4f16 for Qwen2.5-0.5B: avoids fp16 numerical drift
  // and repetition loops observed on WebGPU q4f16 in Chrome/Metal.
  return 'q4'
}

export function prepareNotesInput(rawText: string): PreparedNotesInput {
  const trimmed = rawText.trim()
  if (trimmed.length <= MAX_NOTES_INPUT_CHARS) {
    return {
      text: trimmed,
      truncated: false,
      originalChars: trimmed.length,
    }
  }
  return {
    text: trimmed.slice(0, MAX_NOTES_INPUT_CHARS),
    truncated: true,
    originalChars: trimmed.length,
  }
}

export function buildNotesMessages(text: string): ChatMessage[] {
  return [
    {
      role: 'system',
      content:
        'You create concise, factual study and meeting notes from transcripts. Only use facts present in the text. Do not invent names, dates, or tasks. Respond strictly in Markdown with three headings: "## Summary", "## Key Points", and "## Action Items". If no action items exist, write "- None mentioned." under "## Action Items".',
    },
    {
      role: 'user',
      content: `Create structured notes from this text:\n\n${text}`,
    },
  ]
}

function cleanAssistantText(text: string): string {
  const withoutStop = text.includes('<|im_end|>') ? text.split('<|im_end|>')[0] : text
  return withoutStop.trim()
}

export function extractAssistantContent(rawOutput: unknown): string {
  if (typeof rawOutput === 'string') {
    return cleanAssistantText(rawOutput)
  }

  if (!Array.isArray(rawOutput) || rawOutput.length === 0) {
    return ''
  }

  const first = rawOutput[0] as { generated_text?: unknown } | undefined
  const generated = first?.generated_text

  if (typeof generated === 'string') {
    return cleanAssistantText(generated)
  }

  if (Array.isArray(generated) && generated.length > 0) {
    const last = generated[generated.length - 1] as { content?: unknown } | undefined
    if (typeof last?.content === 'string') {
      return cleanAssistantText(last.content)
    }
  }

  return ''
}
