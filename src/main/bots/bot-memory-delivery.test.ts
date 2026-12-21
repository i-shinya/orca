import { describe, expect, it } from 'vitest'
import { tagBotMemoryChanges } from '../../shared/bot-memory-lines'
import { botMemoryForDelivery } from './bot-memory-delivery'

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

  it('still tags the stored file; only the delivered form drops the mark', () => {
    const saved = tagBotMemoryChanges('', '- 2026-12-05 new fact\n', 'Webhook, example')
    expect(saved).toBe('- 2026-12-05 new fact · from: Webhook, example\n')
    expect(botMemoryForDelivery(saved)).toBe('- 2026-12-05 new fact\n')
  })
})
