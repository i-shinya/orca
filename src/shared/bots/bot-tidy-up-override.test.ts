import { describe, expect, it } from 'vitest'
import { BotTidyUpSchema, botTidyUp, patchTidyUp } from './soul-memory/bot-tidy-up'
import { botWithRunOverride } from './bot-run-override'
import { makeTestBot } from './core/bot.test-fixture'

describe('tidy-up run override', () => {
  it('reads old settings, with no override, as the bot’s own', () => {
    const setting = botTidyUp({ tidyUp: { on: true } })
    expect(setting.agent).toBeUndefined()
    expect(setting.launch).toBeUndefined()
  })

  it('round-trips a stored override and drops an agent no bot runs as', () => {
    const parsed = BotTidyUpSchema.parse({
      on: true,
      agent: 'codex',
      launch: { model: 'gpt-x' }
    })
    const setting = botTidyUp({ tidyUp: parsed })
    expect(setting.agent).toBe('codex')
    expect(setting.launch).toEqual({ model: 'gpt-x' })

    const bad = BotTidyUpSchema.parse({ on: true, agent: 'not-an-agent' })
    expect(botTidyUp({ tidyUp: bad }).agent).toBeUndefined()
    expect(botTidyUp({ tidyUp: bad }).on).toBe(true)
  })

  it('drops the old launch when the override agent changes without a new one', () => {
    const current = botTidyUp({
      tidyUp: { on: true, agent: 'claude', launch: { model: 'claude-a' } }
    })
    const next = patchTidyUp(current, { agent: 'codex' }, 100)
    expect(next.agent).toBe('codex')
    expect(next.launch).toBeUndefined()
  })

  it('keeps a launch given with its agent, and a launch alone applies to the bot’s agent', () => {
    const current = botTidyUp({ tidyUp: { on: true } })
    const withBoth = patchTidyUp(current, { agent: 'codex', launch: { model: 'gpt-x' } }, 100)
    expect(withBoth).toMatchObject({ agent: 'codex', launch: { model: 'gpt-x' } })
    const launchOnly = patchTidyUp(current, { launch: { model: 'claude-b' } }, 100)
    expect(launchOnly.agent).toBeUndefined()
    expect(launchOnly.launch).toEqual({ model: 'claude-b' })
  })

  it('clears one field on null and leaves the rest of the setting alone', () => {
    const current = botTidyUp({
      tidyUp: { on: true, every: 'week', agent: 'codex', launch: { model: 'gpt-x' } }
    })
    const next = patchTidyUp(current, { agent: null }, 100)
    expect(next.agent).toBeUndefined()
    expect(next.launch).toEqual({ model: 'gpt-x' })
    expect(next).toMatchObject({ on: true, every: 'week' })
    const cleared = patchTidyUp(next, { launch: null }, 100)
    expect(cleared.launch).toBeUndefined()
  })

  it('resolves the bot a run starts on', () => {
    const bot = makeTestBot({ agent: 'claude', launch: { model: 'claude-a' } })
    expect(botWithRunOverride(bot, {})).toBe(bot)
    const onCodex = botWithRunOverride(bot, { agent: 'codex' })
    expect(onCodex.agent).toBe('codex')
    expect(onCodex.launch).toBeUndefined()
    expect(onCodex.id).toBe(bot.id)
    const launchOnly = botWithRunOverride(bot, { launch: { model: 'claude-b' } })
    expect(launchOnly.agent).toBe('claude')
    expect(launchOnly.launch).toEqual({ model: 'claude-b' })
    const both = botWithRunOverride(bot, { agent: 'codex', launch: { model: 'gpt-x' } })
    expect(both).toMatchObject({ agent: 'codex', launch: { model: 'gpt-x' } })
    // Naming the bot's own agent, with no launch, names nothing different.
    expect(botWithRunOverride(bot, { agent: 'claude' })).toBe(bot)
  })
})
