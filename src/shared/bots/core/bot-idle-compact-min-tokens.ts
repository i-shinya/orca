import { parseWorkspaceKey } from '../../workspace/identity/workspace-scope'
import type { Bot } from './bot-record-schemas'

/** Idle auto-compaction's token floor for every chat that has no bot override. */
export const IDLE_COMPACT_DEFAULT_MIN_TOKENS = 200_000

type IdleCompactBot = Pick<Bot, 'folderWorkspaceId' | 'idleCompactMinTokens'>

/**
 * The idle-compaction floor for a chat in `workspaceId`: only a chat that runs in a bot's own
 * home folder takes that bot's `idleCompactMinTokens`. Worktrees a bot spawned (its workers)
 * and every other workspace keep the default — deliberately not `botOwnerOf`, which would
 * follow the parent chain into those workers.
 */
export function idleCompactMinTokensForWorkspace(
  bots: readonly IdleCompactBot[],
  workspaceId: string
): number {
  const scope = parseWorkspaceKey(workspaceId)
  if (scope?.type !== 'folder') {
    return IDLE_COMPACT_DEFAULT_MIN_TOKENS
  }
  const bot = bots.find((entry) => entry.folderWorkspaceId === scope.folderWorkspaceId)
  return bot?.idleCompactMinTokens ?? IDLE_COMPACT_DEFAULT_MIN_TOKENS
}
