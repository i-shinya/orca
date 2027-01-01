import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '#shared/bot-types'
import type { BotChatTreeChat } from '#shared/bots/chat-tree/bot-chat-tree'

const callSession = vi.fn()
const setStagedTarget = vi.fn()

vi.mock('@/runtime/native-chat/requests/structured-agent-session-call', () => ({
  callStructuredAgentSession: (...args: unknown[]) => callSession(...args)
}))
vi.mock(
  '@/components/native-chat/session/options/structured/native-chat-harness-switch-rpc',
  () => ({
    setStructuredSessionStagedTarget: (...args: unknown[]) => setStagedTarget(...args)
  })
)
vi.mock('@/store/native-chat/drafts/native-chat-composer-draft-store', () => ({
  setNativeChatComposerTargetSelection: () => {}
}))
vi.mock('@/store/native-chat/drafts/native-chat-draft-scope', () => ({
  structuredAgentSessionDraftScopeKey: (sessionId: string) => sessionId
}))
vi.mock('@/lib/bot-catalog', () => ({ updateBot: vi.fn() }))
vi.mock('@/lib/bot-hosts', () => ({ botTarget: (bot: Bot) => ({ hostId: bot.hostId }) }))
vi.mock(
  '#shared/agent-session/lifecycle/provider-switch/agent-session-provider-switch-release',
  () => ({
    isAgentSessionProviderSwitchReleased: () => true
  })
)

import { applyChatSelection, chatIsCustom } from './bot-bulk-model-actions'

function bot(partial: Partial<Bot>): Bot {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: fixture sets only the fields the code under test reads; the rest of Bot is inert here.
  return {
    id: 'bot',
    name: 'Bot',
    agent: 'claude',
    hostId: 'local',
    launch: { model: 'bot-model' },
    ...partial
  } as Bot
}

function chat(partial: Partial<BotChatTreeChat>): BotChatTreeChat {
  return {
    chatId: 'chat',
    title: 'Chat',
    origin: 'side',
    live: 'idle',
    lastActiveAt: 0,
    unread: false,
    closed: false,
    running: [],
    runningTotal: 0,
    finished: [],
    finishedTotal: 0,
    failedTotal: 0,
    ...partial
  }
}

/** The setOption calls made, as [sessionId, key, value] triples. */
function optionWrites(): [string, string, string][] {
  return callSession.mock.calls.map((call) => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: calls come from our own callStructuredAgentSession stub, which is always invoked with this params shape.
    const params = call[2] as { envelope: { sessionId: string }; key: string; value: string }
    return [params.envelope.sessionId, params.key, params.value]
  })
}

beforeEach(() => {
  callSession.mockReset()
  callSession.mockResolvedValue({ ok: true, value: { options: {} } })
  setStagedTarget.mockReset()
  // The staged-target write now resolves null on success, or its failure otherwise.
  setStagedTarget.mockResolvedValue(null)
})

describe('applyChatSelection', () => {
  it('writes a model-only change on the chat’s own agent through agentSession.setOption', async () => {
    const outcome = await applyChatSelection(
      bot({}),
      chat({ provider: 'claude', model: 'old-model' }),
      { agent: 'claude', options: { model: 'new-model' } }
    )
    expect(outcome).toBe('options')
    expect(callSession).toHaveBeenCalledTimes(1)
    expect(callSession.mock.calls[0][1]).toBe('agentSession.setOption')
    expect(optionWrites()).toEqual([['chat', 'model', 'new-model']])
    expect(setStagedTarget).not.toHaveBeenCalled()
  })

  it('writes every picked option key for a same-agent change', async () => {
    const outcome = await applyChatSelection(
      bot({}),
      chat({ provider: 'claude', model: 'old-model' }),
      { agent: 'claude', options: { model: 'new-model', effort: 'high' } }
    )
    expect(outcome).toBe('options')
    expect(optionWrites()).toEqual([
      ['chat', 'model', 'new-model'],
      ['chat', 'effort', 'high']
    ])
  })

  it('reports unchanged and writes nothing when the pick already is the chat’s model', async () => {
    const outcome = await applyChatSelection(
      bot({}),
      chat({ provider: 'claude', model: 'same-model' }),
      { agent: 'claude', options: { model: 'same-model' } }
    )
    expect(outcome).toBe('unchanged')
    expect(callSession).not.toHaveBeenCalled()
    expect(setStagedTarget).not.toHaveBeenCalled()
  })

  it('stages a different agent for the next send instead of writing options', async () => {
    const outcome = await applyChatSelection(
      bot({}),
      chat({ provider: 'claude', model: 'old-model' }),
      { agent: 'antigravity', options: { model: 'other-model' } }
    )
    expect(outcome).toBe('staged')
    expect(setStagedTarget).toHaveBeenCalledTimes(1)
    expect(callSession).not.toHaveBeenCalled()
  })

  it('reports failed when the host refuses the option write', async () => {
    callSession.mockResolvedValue({ ok: false, refusal: { code: 'refused' } })
    const outcome = await applyChatSelection(
      bot({}),
      chat({ provider: 'claude', model: 'old-model' }),
      { agent: 'claude', options: { model: 'new-model' } }
    )
    expect(outcome).toBe('failed')
  })

  it('applies the same write for a chat reached through the bulk-apply path', async () => {
    // The dialog's bulk apply calls applyChatSelection per checked chat with the bar's setup;
    // a model-only bulk pick on a same-agent chat must land the same way as a row pick.
    const outcome = await applyChatSelection(
      bot({ agent: 'antigravity', launch: { model: 'gemini-model' } }),
      chat({ provider: 'claude', model: 'old-model' }),
      { agent: 'claude', options: { model: 'bulk-model' } }
    )
    expect(outcome).toBe('options')
    expect(optionWrites()).toEqual([['chat', 'model', 'bulk-model']])
  })
})

describe('chatIsCustom', () => {
  it('counts a chat on another model of the bot’s agent as its own', () => {
    expect(chatIsCustom(bot({}), chat({ provider: 'claude', model: 'other-model' }))).toBe(true)
  })

  it('counts a chat on the bot’s model as following the default', () => {
    expect(chatIsCustom(bot({}), chat({ provider: 'claude', model: 'bot-model' }))).toBe(false)
  })

  it('counts a chat on another agent as its own', () => {
    expect(chatIsCustom(bot({}), chat({ provider: 'antigravity' }))).toBe(true)
  })
})
