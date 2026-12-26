import { describe, expect, it } from 'vitest'
import type { BotChatTreeChat } from '../../../../../shared/bots/chat-tree/bot-chat-tree'
import { bulkModelChatsOf } from './bot-bulk-model-actions'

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

const listedIds = (chats: readonly BotChatTreeChat[]) =>
  bulkModelChatsOf(chats).map((listed) => listed.chatId)

describe('bulkModelChatsOf', () => {
  it('lists a side chat whose tab is open', () => {
    expect(listedIds([chat({ chatId: 'side-open', tab: true })])).toEqual(['side-open'])
  })

  it('leaves out a side chat whose tab is closed', () => {
    expect(listedIds([chat({ chatId: 'side-closed-tab', tab: false })])).toEqual([])
  })

  it('lists a side chat from an older host that does not say whether its tab is open', () => {
    expect(listedIds([chat({ chatId: 'side-unknown-tab' })])).toEqual(['side-unknown-tab'])
  })

  it('always lists Home Chat, even with no tab open', () => {
    expect(listedIds([chat({ chatId: 'home', origin: 'home', tab: false })])).toEqual(['home'])
  })

  it('leaves out closed chats and terminal-only runs', () => {
    expect(
      listedIds([
        chat({ chatId: 'closed-side', tab: true, closed: true }),
        chat({ chatId: 'closed-home', origin: 'home', closed: true }),
        chat({
          chatId: 'terminal-run',
          origin: 'automation',
          tab: true,
          run: { automationId: 'auto-1', runId: 'run-1' }
        })
      ])
    ).toEqual([])
  })

  it('leaves out open-tab chats of other origins', () => {
    expect(
      listedIds([chat({ chatId: 'automation-chat', origin: 'automation', tab: true })])
    ).toEqual([])
  })
})
