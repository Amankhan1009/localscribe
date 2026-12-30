import { describe, expect, it } from 'vitest'
import {
  MAX_NOTES_INPUT_CHARS,
  buildNotesMessages,
  extractAssistantContent,
  prepareNotesInput,
  resolveNotesDtype,
} from '../src/core/notes'

describe('resolveNotesDtype', () => {
  it('selects q4 across backends to avoid q4f16 WebGPU repetition loops', () => {
    expect(resolveNotesDtype('webgpu', true)).toBe('q4')
    expect(resolveNotesDtype('webgpu', false)).toBe('q4')
    expect(resolveNotesDtype('wasm', true)).toBe('q4')
    expect(resolveNotesDtype('wasm', false)).toBe('q4')
  })
})

describe('prepareNotesInput', () => {
  it('trims short text without truncation', () => {
    expect(prepareNotesInput('  hello world  ')).toEqual({
      text: 'hello world',
      truncated: false,
      originalChars: 11,
    })
  })

  it('truncates text exceeding MAX_NOTES_INPUT_CHARS honestly', () => {
    const longText = 'a'.repeat(MAX_NOTES_INPUT_CHARS + 250)
    const prepared = prepareNotesInput(longText)
    expect(prepared.truncated).toBe(true)
    expect(prepared.text.length).toBe(MAX_NOTES_INPUT_CHARS)
    expect(prepared.originalChars).toBe(MAX_NOTES_INPUT_CHARS + 250)
  })
})

describe('buildNotesMessages', () => {
  it('creates grounded system + user chat messages', () => {
    const messages = buildNotesMessages('We decided to ship v1.5.')
    expect(messages).toHaveLength(2)
    expect(messages[0].role).toBe('system')
    expect(messages[0].content).toContain('## Summary')
    expect(messages[0].content).toContain('## Action Items')
    expect(messages[1].role).toBe('user')
    expect(messages[1].content).toContain('We decided to ship v1.5.')
  })
})

describe('extractAssistantContent', () => {
  it('extracts assistant reply from chat generated_text array', () => {
    const output = [
      {
        generated_text: [
          { role: 'system', content: 'sys' },
          { role: 'user', content: 'usr' },
          { role: 'assistant', content: '  ## Summary\nShort recap.  ' },
        ],
      },
    ]
    expect(extractAssistantContent(output)).toBe('## Summary\nShort recap.')
  })

  it('strips trailing <|im_end|> token and handles plain string/empty outputs', () => {
    expect(extractAssistantContent([{ generated_text: ' plain text <|im_end|> extra ' }])).toBe(
      'plain text',
    )
    expect(extractAssistantContent(' direct ')).toBe('direct')
    expect(extractAssistantContent([])).toBe('')
    expect(extractAssistantContent(null)).toBe('')
  })
})
