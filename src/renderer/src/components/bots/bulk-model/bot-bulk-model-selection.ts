// Selection linkage for the bulk bot model settings dialog: a bot's checkbox drives all of its
// chats, a chat's own checkbox drives the bot's checked/indeterminate state, and the apply targets
// are exactly the checked bots and chats.

export type BulkModelGroup = {
  botKey: string
  chatIds: readonly string[]
}

export type BulkModelSelection = {
  bots: ReadonlySet<string>
  chats: Readonly<Record<string, ReadonlySet<string>>>
}

export type BulkCheckState = 'checked' | 'unchecked' | 'indeterminate'

/** A check state as the checkbox primitive takes it. */
export function bulkCheckedState(state: BulkCheckState): boolean | 'indeterminate' {
  return state === 'indeterminate' ? 'indeterminate' : state === 'checked'
}

export function emptyBulkModelSelection(): BulkModelSelection {
  return { bots: new Set(), chats: {} }
}

function withBot(
  selection: BulkModelSelection,
  botKey: string,
  checked: boolean
): BulkModelSelection {
  const bots = new Set(selection.bots)
  if (checked) {
    bots.add(botKey)
  } else {
    bots.delete(botKey)
  }
  return { ...selection, bots }
}

export function withBotChecked(
  selection: BulkModelSelection,
  group: BulkModelGroup,
  checked: boolean
): BulkModelSelection {
  return {
    ...withBot(selection, group.botKey, checked),
    chats: {
      ...selection.chats,
      [group.botKey]: checked ? new Set(group.chatIds) : new Set()
    }
  }
}

export function withChatChecked(
  selection: BulkModelSelection,
  group: BulkModelGroup,
  chatId: string,
  checked: boolean
): BulkModelSelection {
  const chats = new Set(selection.chats[group.botKey] ?? [])
  if (checked) {
    chats.add(chatId)
  } else {
    chats.delete(chatId)
  }
  return { ...selection, chats: { ...selection.chats, [group.botKey]: chats } }
}

export function withAllChecked(
  selection: BulkModelSelection,
  groups: readonly BulkModelGroup[],
  checked: boolean
): BulkModelSelection {
  return groups.reduce((next, group) => withBotChecked(next, group, checked), selection)
}

export function botCheckState(
  selection: BulkModelSelection,
  group: BulkModelGroup
): BulkCheckState {
  const botChecked = selection.bots.has(group.botKey)
  const selected = selection.chats[group.botKey]
  const count = group.chatIds.filter((id) => selected?.has(id)).length
  if (botChecked && count === group.chatIds.length) {
    return 'checked'
  }
  return botChecked || count > 0 ? 'indeterminate' : 'unchecked'
}

export function allCheckState(
  selection: BulkModelSelection,
  groups: readonly BulkModelGroup[]
): BulkCheckState {
  const targets = bulkApplyTargets(selection, groups)
  const total = groups.reduce((sum, group) => sum + 1 + group.chatIds.length, 0)
  const checkedCount = targets.bots.length + targets.chats.length
  if (checkedCount === 0) {
    return 'unchecked'
  }
  return checkedCount === total ? 'checked' : 'indeterminate'
}

export type BulkApplyTargets = {
  bots: string[]
  chats: { botKey: string; chatId: string }[]
}

/** The rows a bulk apply touches: checked bots (their defaults) and checked chats, nothing else. */
export function bulkApplyTargets(
  selection: BulkModelSelection,
  groups: readonly BulkModelGroup[]
): BulkApplyTargets {
  const bots: string[] = []
  const chats: BulkApplyTargets['chats'] = []
  for (const group of groups) {
    if (selection.bots.has(group.botKey)) {
      bots.push(group.botKey)
    }
    const selected = selection.chats[group.botKey]
    for (const chatId of group.chatIds) {
      if (selected?.has(chatId)) {
        chats.push({ botKey: group.botKey, chatId })
      }
    }
  }
  return { bots, chats }
}

export function bulkApplyCount(
  selection: BulkModelSelection,
  groups: readonly BulkModelGroup[]
): number {
  const targets = bulkApplyTargets(selection, groups)
  return targets.bots.length + targets.chats.length
}
