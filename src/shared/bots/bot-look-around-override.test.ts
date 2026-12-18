import { describe, expect, it } from 'vitest'
import { botForLookAround, botLookAround, patchLookAround } from './look-around/bot-look-around'
import { applyBotUpdates } from '../rpc-contract/bots-params'
import { makeTestBot } from './core/bot.test-fixture'

const LOOK = {
  on: true,
  every: 'every-4h' as const,
  weekdaysOnly: true,
  focus: ''
}

describe('look around run override', () => {
  it('patches a look’s override the same way as tidy-up’s', () => {
    const current = botLookAround({
      lookAround: { ...LOOK, agent: 'claude', launch: { model: 'claude-a' } }
    })
    const moved = patchLookAround(current, { agent: 'codex' }, 100)
    expect(moved.agent).toBe('codex')
    expect(moved.launch).toBeUndefined()
    const cleared = patchLookAround(moved, { agent: null, launch: null }, 100)
    expect(cleared.agent).toBeUndefined()
    expect(cleared.launch).toBeUndefined()
    expect(cleared).toMatchObject({ on: true, every: 'every-4h', focus: '' })
  })

  it('resolves the bot a look starts on, and only on an agent that can look', () => {
    const bot = makeTestBot({
      agent: 'codex',
      launch: { model: 'gpt-a' },
      lookAround: { ...LOOK, agent: 'claude', launch: { model: 'claude-b' } }
    })
    expect(botForLookAround(bot)).toMatchObject({
      agent: 'claude',
      launch: { model: 'claude-b' }
    })
    const unsupported = makeTestBot({
      agent: 'claude',
      lookAround: { ...LOOK, agent: 'gemini', launch: { model: 'gemini-b' } }
    })
    expect(botForLookAround(unsupported)).toBe(unsupported)
    const plain = makeTestBot({ agent: 'codex' })
    expect(botForLookAround(plain)).toBe(plain)
  })

  it('drops a stored launch-only look override when the bot’s agent changes', () => {
    const bot = makeTestBot({
      agent: 'claude',
      lookAround: { ...LOOK, launch: { model: 'claude-a' } }
    })
    const next = applyBotUpdates(bot, { agent: 'codex' })
    expect(botLookAround(next).launch).toBeUndefined()
    expect(botLookAround(next).on).toBe(true)
  })
})
