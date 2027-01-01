import { describe, expect, it } from 'vitest'
import { idleCompactMinTokensForWorkspace } from './bot-idle-compact-min-tokens'
import { applyBotUpdates, BotUpdate } from '../../rpc-contract/bots-params'
import type { Bot } from './bot-record-schemas'

const BOTS = [
  { folderWorkspaceId: 'mise-home', idleCompactMinTokens: 100_000 },
  { folderWorkspaceId: 'plain-home', idleCompactMinTokens: undefined }
]

describe('idleCompactMinTokensForWorkspace', () => {
  it('takes the floor of the bot whose home folder the chat runs in', () => {
    expect(idleCompactMinTokensForWorkspace(BOTS, 'folder:mise-home')).toBe(100_000)
  })

  it('keeps 200,000 for an unset bot, its worker worktrees and non-bot workspaces', () => {
    expect(idleCompactMinTokensForWorkspace(BOTS, 'folder:plain-home')).toBe(200_000)
    expect(idleCompactMinTokensForWorkspace(BOTS, 'worktree:worker-1')).toBe(200_000)
    expect(idleCompactMinTokensForWorkspace(BOTS, 'folder:not-a-bot')).toBe(200_000)
  })
})

describe('bots.update idleCompactMinTokens', () => {
  it('accepts a positive integer and null, refuses anything else', () => {
    expect(
      BotUpdate.safeParse({ botId: 'b1', updates: { idleCompactMinTokens: 100_000 } }).success
    ).toBe(true)
    expect(
      BotUpdate.safeParse({ botId: 'b1', updates: { idleCompactMinTokens: null } }).success
    ).toBe(true)
    for (const bad of [0, -1, 1.5, '100000']) {
      expect(
        BotUpdate.safeParse({ botId: 'b1', updates: { idleCompactMinTokens: bad } }).success
      ).toBe(false)
    }
  })

  it('saves the floor, and null clears it back to unset', () => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: fixture sets only the fields applyBotUpdates reads; the rest of Bot is inert here.
    const bot = { idleCompactMinTokens: 100_000, members: [] } as unknown as Bot
    expect(applyBotUpdates(bot, {}).idleCompactMinTokens).toBe(100_000)
    expect(applyBotUpdates(bot, { idleCompactMinTokens: 150_000 }).idleCompactMinTokens).toBe(
      150_000
    )
    expect(
      applyBotUpdates(bot, { idleCompactMinTokens: null }).idleCompactMinTokens
    ).toBeUndefined()
    // And an unset bot resolves to the default again once cleared.
    const cleared = applyBotUpdates(bot, { idleCompactMinTokens: null })
    expect(
      idleCompactMinTokensForWorkspace(
        [{ folderWorkspaceId: 'mise-home', idleCompactMinTokens: cleared.idleCompactMinTokens }],
        'folder:mise-home'
      )
    ).toBe(200_000)
  })
})
