import { describe, expect, it } from 'vitest'
import {
  allCheckState,
  botCheckState,
  bulkApplyCount,
  bulkApplyTargets,
  emptyBulkModelSelection,
  withAllChecked,
  withBotChecked,
  withChatChecked,
  type BulkModelGroup
} from './bot-bulk-model-selection'

const peco: BulkModelGroup = { botKey: 'host-a:peco', chatIds: ['home', 'side-1', 'side-2'] }
const kabe: BulkModelGroup = { botKey: 'host-a:kabe', chatIds: ['home'] }
const lonely: BulkModelGroup = { botKey: 'host-b:lonely', chatIds: [] }
const groups = [peco, kabe, lonely]

describe('bulk model selection linkage', () => {
  it('checking a bot checks all of its chats, and unchecking clears them', () => {
    const checked = withBotChecked(emptyBulkModelSelection(), peco, true)
    expect(botCheckState(checked, peco)).toBe('checked')
    expect(bulkApplyTargets(checked, groups).chats).toEqual([
      { botKey: 'host-a:peco', chatId: 'home' },
      { botKey: 'host-a:peco', chatId: 'side-1' },
      { botKey: 'host-a:peco', chatId: 'side-2' }
    ])
    const cleared = withBotChecked(checked, peco, false)
    expect(botCheckState(cleared, peco)).toBe('unchecked')
    expect(bulkApplyTargets(cleared, groups).chats).toEqual([])
  })

  it('unchecking one chat makes its bot indeterminate but keeps the bot itself a target', () => {
    const checked = withBotChecked(emptyBulkModelSelection(), peco, true)
    const partial = withChatChecked(checked, peco, 'side-1', false)
    expect(botCheckState(partial, peco)).toBe('indeterminate')
    expect(bulkApplyTargets(partial, groups).bots).toEqual(['host-a:peco'])
    expect(bulkApplyTargets(partial, groups).chats).toEqual([
      { botKey: 'host-a:peco', chatId: 'home' },
      { botKey: 'host-a:peco', chatId: 'side-2' }
    ])
    const restored = withChatChecked(partial, peco, 'side-1', true)
    expect(botCheckState(restored, peco)).toBe('checked')
    expect(bulkApplyTargets(restored, groups).bots).toEqual(['host-a:peco'])
  })

  it('checking every chat by hand leaves the bot itself out of the targets', () => {
    let selected = emptyBulkModelSelection()
    for (const chatId of peco.chatIds) {
      selected = withChatChecked(selected, peco, chatId, true)
    }
    expect(botCheckState(selected, peco)).toBe('indeterminate')
    expect(bulkApplyTargets(selected, groups).bots).toEqual([])
    expect(bulkApplyTargets(selected, groups).chats).toHaveLength(3)
  })

  it('a chat checked on its own applies without its bot default', () => {
    const selected = withChatChecked(emptyBulkModelSelection(), peco, 'home', true)
    expect(bulkApplyTargets(selected, groups)).toEqual({
      bots: [],
      chats: [{ botKey: 'host-a:peco', chatId: 'home' }]
    })
  })

  it('a bot with no chats yet keeps its own checked state', () => {
    const checked = withBotChecked(emptyBulkModelSelection(), lonely, true)
    expect(botCheckState(checked, lonely)).toBe('checked')
    expect(bulkApplyTargets(checked, groups).bots).toEqual(['host-b:lonely'])
  })

  it('select all checks every bot and chat, and clearing empties the targets', () => {
    const all = withAllChecked(emptyBulkModelSelection(), groups, true)
    expect(allCheckState(all, groups)).toBe('checked')
    expect(bulkApplyCount(all, groups)).toBe(3 + 4)
    const none = withAllChecked(all, groups, false)
    expect(allCheckState(none, groups)).toBe('unchecked')
    expect(bulkApplyCount(none, groups)).toBe(0)
  })

  it('one partial chat makes the all checkbox indeterminate', () => {
    const all = withAllChecked(emptyBulkModelSelection(), groups, true)
    const partial = withChatChecked(all, peco, 'home', false)
    expect(allCheckState(partial, groups)).toBe('indeterminate')
  })
})
