import { describe, expect, it } from 'vitest'
import { applyBotUpdates } from '../../shared/rpc-contract/bots-params'
import { botTidyUp } from '../../shared/bots/soul-memory/bot-tidy-up'
import { makeTestBot } from './core/bot.test-fixture'

describe('run overrides when the bot itself changes', () => {
  it('drops a stored launch-only tidy-up override when the bot’s agent changes', () => {
    const bot = makeTestBot({
      agent: 'claude',
      tidyUp: { on: true, launch: { model: 'claude-a' } }
    })
    const next = applyBotUpdates(bot, { agent: 'codex' })
    expect(botTidyUp(next).agent).toBeUndefined()
    expect(botTidyUp(next).launch).toBeUndefined()
    expect(botTidyUp(next).on).toBe(true)
  })

  it('keeps a launch the same update names, and an override with its own agent', () => {
    const bot = makeTestBot({
      agent: 'claude',
      tidyUp: { on: true, launch: { model: 'claude-a' } }
    })
    const renamed = applyBotUpdates(bot, {
      agent: 'codex',
      tidyUp: { launch: { model: 'gpt-x' } }
    })
    expect(botTidyUp(renamed).launch).toEqual({ model: 'gpt-x' })

    const ownAgent = makeTestBot({
      agent: 'claude',
      tidyUp: { on: true, agent: 'codex', launch: { model: 'gpt-a' } }
    })
    const next = applyBotUpdates(ownAgent, { agent: 'gemini' })
    expect(botTidyUp(next)).toMatchObject({ agent: 'codex', launch: { model: 'gpt-a' } })
  })

  it('leaves the override alone when the bot’s agent stays, and clears fields on null', () => {
    const bot = makeTestBot({
      agent: 'claude',
      tidyUp: { on: true, launch: { model: 'claude-a' } }
    })
    const next = applyBotUpdates(bot, { tidyUp: { every: 'week' } })
    expect(botTidyUp(next)).toMatchObject({ every: 'week', launch: { model: 'claude-a' } })
    const cleared = applyBotUpdates(next, { tidyUp: { launch: null } })
    expect(botTidyUp(cleared).launch).toBeUndefined()
    expect(botTidyUp(cleared).every).toBe('week')
  })
})
