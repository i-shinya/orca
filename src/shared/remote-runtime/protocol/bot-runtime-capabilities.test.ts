import { describe, expect, it } from 'vitest'
import { RUNTIME_CAPABILITIES } from './protocol-version'

describe('fork-added bot update capabilities', () => {
  it('are advertised, so clients enable them only on hosts that take them', () => {
    expect(RUNTIME_CAPABILITIES).toContain('bots.tidy-up-run.v1')
    expect(RUNTIME_CAPABILITIES).toContain('bots.look-around-run.v1')
    expect(RUNTIME_CAPABILITIES).toContain('bots.unanswered-question-reminder.v1')
    expect(RUNTIME_CAPABILITIES).toContain('bots.idle-compact-min-tokens.v1')
  })
})
