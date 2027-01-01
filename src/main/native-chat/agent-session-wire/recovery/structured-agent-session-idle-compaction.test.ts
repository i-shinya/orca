import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  idleCompactionDue,
  startStructuredAgentSessionIdleCompaction,
  type AgentSessionPromptCacheClock
} from './structured-agent-session-idle-compaction'
import type { StructuredAgentSessionMutationContext } from '../operations/structured-agent-session-mutation-context'
import type { StructuredAgentSessionHost } from '../host/structured-agent-session-host'
import { idleCompactMinTokensForWorkspace } from '#shared/bots/core/bot-idle-compact-min-tokens'

const NOW = 1_767_000_000_000
const ONE_HOUR_MS = 60 * 60_000
const DUE_AFTER_MS = ONE_HOUR_MS * 0.9

const clock = (contextTokens: number, ttlMs = ONE_HOUR_MS): AgentSessionPromptCacheClock => ({
  requestedAt: NOW,
  ttlMs,
  contextTokens
})

describe('idleCompactionDue', () => {
  it('keeps the default floor at 200,000 tokens', () => {
    expect(idleCompactionDue(clock(199_999))).toBeNull()
    expect(idleCompactionDue(clock(200_000))).toEqual({
      dueAt: NOW + DUE_AFTER_MS,
      expiresAt: NOW + ONE_HOUR_MS
    })
  })

  it('uses a bot floor of 100,000 when one is given', () => {
    expect(idleCompactionDue(clock(99_999), 100_000)).toBeNull()
    expect(idleCompactionDue(clock(100_000), 100_000)).not.toBeNull()
  })

  it('never compacts a five-minute cache, however large', () => {
    expect(idleCompactionDue(clock(500_000, 5 * 60_000))).toBeNull()
    expect(idleCompactionDue(clock(500_000, 5 * 60_000), 100_000)).toBeNull()
  })
})

type Subscriber = {
  emit: (event: unknown) => void
  onObserved: (sessionId: string, running: boolean) => void
  onClosed: (sessionId: string) => void
}

const BOTS = [{ folderWorkspaceId: 'bot-home', idleCompactMinTokens: 100_000 }]

function setupRig(
  sessions: Record<string, { workspaceId: string; clock: AgentSessionPromptCacheClock }>
) {
  const records = new Map(
    Object.entries(sessions).map(([sessionId, { workspaceId }]) => [
      sessionId,
      {
        provider: 'claude',
        options: {},
        providerHandleChain: [],
        location: { workspaceId, executionHostId: 'local' }
      }
    ])
  )
  const journal = {
    reads: {
      newestTurn: async () => ({
        turnId: 'turn-1',
        state: 'completed',
        contextUsage: { used: { kind: 'report', autoCompactAtTokens: 1 } }
      }),
      pendingSubmissions: async () => [],
      usageLimitCut: async () => null
    },
    queuedMessages: { list: async () => [] },
    readWork: async () => null
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: fixture sets only the deps, sessions and conversation members the idle compaction loop reads; the rest of the context is inert here.
  const context = {
    deps: {
      store: {
        getRecord: (sessionId: string) => records.get(sessionId) ?? null,
        isSessionExplicitlyClosed: () => false,
        getConversation: () => ({ currentFence: 1 })
      },
      adapter: {
        promptCacheClock: (sessionId: string) => sessions[sessionId]?.clock ?? null
      },
      idleCompaction: {
        enabled: () => true,
        minTokens: (workspaceId: string) => idleCompactMinTokensForWorkspace(BOTS, workspaceId)
      },
      logger: { warn: vi.fn() }
    },
    sessions: new Map(Object.keys(sessions).map((sessionId) => [sessionId, { journal }])),
    conversation: async () => ({ journal }),
    readChildWork: () => undefined,
    childWorkOpen: () => false,
    readStatusSummary: () => undefined,
    now: () => NOW
  } as unknown as StructuredAgentSessionMutationContext

  let subscriber: Subscriber | undefined
  const conversationCommand = vi.fn(async () => ({ ok: true, value: { state: 'completed' } }))
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: fixture sets only subscribeTurnCompletions, conversationCommand and releaseIdleSession, the host members the loop calls; the rest of the host is inert here.
  const host = {
    subscribeTurnCompletions: (sub: Subscriber) => {
      subscriber = sub
      return () => {}
    },
    conversationCommand,
    releaseIdleSession: vi.fn(async () => {})
  } as unknown as StructuredAgentSessionHost

  const idle = startStructuredAgentSessionIdleCompaction(() => context, host)
  const complete = (sessionId: string) =>
    subscriber?.emit({
      type: 'completion',
      completion: { sessionId, turnId: 'turn-1', outcome: 'success' }
    })
  return { idle, complete, subscriber: () => subscriber, conversationCommand }
}

describe('startStructuredAgentSessionIdleCompaction', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('compacts a bot home chat at its own 100,000 floor, once', async () => {
    const rig = setupRig({ s1: { workspaceId: 'folder:bot-home', clock: clock(100_000) } })
    rig.complete('s1')
    await vi.advanceTimersByTimeAsync(DUE_AFTER_MS)
    expect(rig.conversationCommand).toHaveBeenCalledTimes(1)
    // The same idle stretch never arms a second compaction.
    await vi.advanceTimersByTimeAsync(ONE_HOUR_MS)
    expect(rig.conversationCommand).toHaveBeenCalledTimes(1)
    rig.idle.dispose()
  })

  it('does not compact a bot home chat below its floor', async () => {
    const rig = setupRig({ s1: { workspaceId: 'folder:bot-home', clock: clock(99_999) } })
    rig.complete('s1')
    await vi.advanceTimersByTimeAsync(ONE_HOUR_MS)
    expect(rig.conversationCommand).not.toHaveBeenCalled()
    rig.idle.dispose()
  })

  it('keeps the 200,000 default for a worker worktree and a non-bot chat', async () => {
    const rig = setupRig({
      worker: { workspaceId: 'worktree:child-1', clock: clock(150_000) },
      plain: { workspaceId: 'folder:someone-else', clock: clock(150_000) }
    })
    rig.complete('worker')
    rig.complete('plain')
    await vi.advanceTimersByTimeAsync(ONE_HOUR_MS)
    expect(rig.conversationCommand).not.toHaveBeenCalled()
    rig.idle.dispose()
  })

  it('cancels the pending compaction when a new turn starts', async () => {
    const rig = setupRig({ s1: { workspaceId: 'folder:bot-home', clock: clock(100_000) } })
    rig.complete('s1')
    rig.subscriber()?.onObserved('s1', true)
    await vi.advanceTimersByTimeAsync(ONE_HOUR_MS)
    expect(rig.conversationCommand).not.toHaveBeenCalled()
    rig.idle.dispose()
  })
})
