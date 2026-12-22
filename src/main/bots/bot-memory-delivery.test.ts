import { describe, expect, it } from 'vitest'
import { tagBotMemoryChanges } from '../../shared/bot-memory-lines'
import {
  BOT_MEMORY_AUTOMATION_LINE_CAP,
  botMemoryForDelivery,
  quotedBotMemory
} from './bot-memory-delivery'

describe('bot memory delivery form', () => {
  it('cuts only the source suffix from fact lines, keeping prefix, date and text as written', () => {
    const file =
      '- 2026-12-05  deploy   freeze · from: Webhook, example\n- owner fact\nPlain fact · from: Example Source\n'
    expect(botMemoryForDelivery(file)).toBe(
      '- 2026-12-05  deploy   freeze\n- owner fact\nPlain fact\n'
    )
  })

  it('leaves non-fact and fenced lines byte for byte, and keeps CRLF endings', () => {
    const file = [
      '# Notes · from: Example Source',
      '| row · from: Example Source',
      '```md',
      '- fenced · from: Example Source',
      '```',
      '- real · from: Example Source',
      ''
    ].join('\n')
    expect(botMemoryForDelivery(file)).toBe(
      [
        '# Notes · from: Example Source',
        '| row · from: Example Source',
        '```md',
        '- fenced · from: Example Source',
        '```',
        '- real',
        ''
      ].join('\n')
    )
    expect(botMemoryForDelivery('- fact · from: Example Source\r\n- other\r\n')).toBe(
      '- fact\r\n- other\r\n'
    )
  })

  it('loads only the automation index lines under the automation cap, with the omitted note', () => {
    const memory = Array.from({ length: 60 }, (_, i) => `- fact ${i + 1}`).join('\n')
    const delivered = quotedBotMemory(memory, BOT_MEMORY_AUTOMATION_LINE_CAP)
    expect(delivered).toContain('- fact 40')
    expect(delivered).not.toContain('- fact 41')
    expect(delivered).toContain('(20 more lines in MEMORY.md not loaded)')
    expect(quotedBotMemory(memory)).toContain('- fact 60')
  })

  it('still tags the stored file; only the delivered form drops the mark', () => {
    const saved = tagBotMemoryChanges('', '- 2026-12-05 new fact\n', 'Webhook, example')
    expect(saved).toBe('- 2026-12-05 new fact · from: Webhook, example\n')
    expect(botMemoryForDelivery(saved)).toBe('- 2026-12-05 new fact\n')
  })
})
