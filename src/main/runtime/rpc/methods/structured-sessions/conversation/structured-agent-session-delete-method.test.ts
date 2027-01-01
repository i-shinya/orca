import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentSessionRecord } from '../../../../../../shared/agent-session/lifecycle/agent-session-record'
import type { OrcaRuntimeService } from '../../../../orca-runtime'
import type { RpcContext } from '../../../core'
import type { StructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-host'
import { setStructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { STRUCTURED_AGENT_SESSION_DELETE_METHOD } from './structured-agent-session-delete-method'

const REFUSAL = 'Only the owner deletes chats, in Orca.'

const BOT_A = { id: 'bot-a', folderWorkspaceId: 'home-a', chatSessionId: 'a-home-chat', shares: [] }
const BOT_B = { id: 'bot-b', folderWorkspaceId: 'home-b', chatSessionId: 'b-home-chat', shares: [] }
const BOTS = [BOT_A, BOT_B]

// Where each session lives: a bot owns the chats in its home workspace, wherever they came from.
const WORKSPACES: Record<string, string> = {
  'a-home-chat': 'folder:home-a',
  'a-side-chat': 'folder:home-a',
  'a-auto-chat': 'folder:home-a',
  'a-old-home': 'folder:home-a',
  'a-worker': 'folder:home-a',
  'b-home-chat': 'folder:home-b',
  'b-side-chat': 'folder:home-b',
  'plain-chat': 'folder:plain-workspace',
  'bot-group-member-1': 'folder:home-a'
}

const RECORDS: Record<string, AgentSessionRecord> = Object.fromEntries(
  Object.keys(WORKSPACES).map((sessionId) => [
    sessionId,
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the gate and deleteOrcaChat read only sessionId, provider and providerHandleChain of a record here.
    { sessionId, provider: 'claude', providerHandleChain: [] } as unknown as AgentSessionRecord
  ])
)

const forgetChat = vi.fn(async () => true)

function installHost(openDispatches: ReadonlySet<string> = new Set()): void {
  const store = {
    readOnly: false,
    getConversation: (sessionId: string) =>
      WORKSPACES[sessionId] ? { location: { workspaceId: WORKSPACES[sessionId] } } : undefined,
    listConversations: () => [],
    getRecord: (sessionId: string) => RECORDS[sessionId],
    listRecords: () => Object.values(RECORDS),
    chatMove: () => undefined,
    forgetChat
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the gate and deleteOrcaChat read only the members stubbed here.
  setStructuredAgentSessionHost({
    deps: {
      store,
      hasOpenDispatch: (record: AgentSessionRecord) => openDispatches.has(record.sessionId)
    },
    hasSession: () => false,
    tabs: { isSessionTabVisible: () => false },
    serialize: (_sessionId: string, work: () => Promise<unknown>) => work(),
    mutations: { removeStatus: vi.fn() }
  } as unknown as StructuredAgentSessionHost)
}

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads only these runtime members; deleteOrcaChat's orchestration-db steps catch this throw.
const runtime = {
  ensureStructuredAgentSessionHost: async () => {},
  // The caller gate reads the bot controller at the runtime's top level.
  bots: { list: () => BOTS, update: vi.fn(async () => {}) },
  parts: {
    chatHost: { ensureStructuredAgentSessionHost: async () => {} },
    chats: { chatTabPeople: () => [] },
    layout: {
      // The method is a layout-write method since v1.4.310: its wrapper runs the handler
      // through answerLayoutWrite, which stamps the reply with the layout frame sequence.
      answerLayoutWrite: async <T>(run: () => Promise<T>): Promise<T & { frameSeq: number }> => ({
        ...(await run()),
        frameSeq: 1
      })
    },
    bots: {
      records: { list: () => BOTS, update: vi.fn(async () => {}) }
    },
    events: {
      mobileNotifications: {
        // deleteOrcaChat reconciles question attention for every forgotten record after deletion.
        reconcileStructuredQuestionAttention: () => {}
      }
    },
    orchestration: {
      getExistingOrchestrationDb: () => {
        throw new Error('no orchestration db in this test')
      }
    }
  }
} as unknown as OrcaRuntimeService

function context(caller: RpcContext['caller'], pairedDeviceId?: string): RpcContext {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads only caller, pairedDeviceId, clientKind, clientCapabilities and runtime.
  return {
    caller,
    pairedDeviceId,
    runtime,
    clientKind: undefined,
    clientCapabilities: undefined
  } as unknown as RpcContext
}

const agentContext = () => context({ kind: 'local-cli' })
const ownerContext = () => context({ kind: 'desktop' })

type DeleteParamsInput = { sessionId: string; callerSessionId?: string }

/** The whole handler path: capability check, caller gate, then the delete itself. */
function callDelete(ctx: RpcContext, params: DeleteParamsInput) {
  return STRUCTURED_AGENT_SESSION_DELETE_METHOD.handler(
    STRUCTURED_AGENT_SESSION_DELETE_METHOD.params.parse(params),
    ctx
  )
}

/** A caller chat of bot A (the common case in these tests). */
const asBotA = (callerSessionId = 'a-home-chat'): DeleteParamsInput => ({
  sessionId: '',
  callerSessionId
})

afterEach(() => {
  setStructuredAgentSessionHost(null)
  forgetChat.mockClear()
})

describe('agentSession.delete through the handler (design cases 1-10)', () => {
  it('case 1: a bot may delete a side chat in its own home', async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { ...asBotA(), sessionId: 'a-side-chat' })
    ).resolves.toEqual({ outcome: 'deleted' })
    expect(forgetChat).toHaveBeenCalledTimes(1)
  })

  it('case 2: a bot may delete an automation-created chat in its own home (place, not creator)', async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { ...asBotA('a-side-chat'), sessionId: 'a-auto-chat' })
    ).resolves.toEqual({ outcome: 'deleted' })
  })

  it('case 3: a bot may delete an old chat of its Home lineage that is not the current Home Chat', async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { ...asBotA(), sessionId: 'a-old-home' })
    ).resolves.toEqual({ outcome: 'deleted' })
  })

  // Design case 4 was "may not delete another bot's chat" until the owner's 2026-12-15
  // decision: in this personal fork any bot may clean up chats across bot homes.
  it("case 4 (revised): a bot may delete another bot's chat", async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { ...asBotA(), sessionId: 'b-side-chat' })
    ).resolves.toEqual({ outcome: 'deleted' })
    expect(forgetChat).toHaveBeenCalledTimes(1)
  })

  it("a caller naming another bot's chat as its own is likewise admitted", async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { sessionId: 'a-side-chat', callerSessionId: 'b-home-chat' })
    ).resolves.toEqual({ outcome: 'deleted' })
  })

  it("case 5: a bot may not delete its own current Home Chat (deleteOrcaChat's home guard)", async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { ...asBotA('a-side-chat'), sessionId: 'a-home-chat' })
    ).resolves.toEqual({ outcome: 'refused', reason: 'home' })
    expect(forgetChat).not.toHaveBeenCalled()
  })

  it("another bot's current Home Chat is refused by the same home guard", async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { ...asBotA(), sessionId: 'b-home-chat' })
    ).resolves.toEqual({ outcome: 'refused', reason: 'home' })
    expect(forgetChat).not.toHaveBeenCalled()
  })

  it("case 6: a group room member's chat may not be deleted (deleteOrcaChat's group guard)", async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { ...asBotA(), sessionId: 'bot-group-member-1' })
    ).resolves.toEqual({ outcome: 'refused', reason: 'group' })
    expect(forgetChat).not.toHaveBeenCalled()
  })

  it('case 7: a bot may not delete a chat outside every bot home', async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { ...asBotA(), sessionId: 'plain-chat' })
    ).rejects.toThrow(REFUSAL)
    expect(forgetChat).not.toHaveBeenCalled()
  })

  it("case 8: a chat an orchestration still waits on may not be deleted (deleteOrcaChat's workers guard)", async () => {
    installHost(new Set(['a-worker']))
    await expect(
      callDelete(agentContext(), { ...asBotA(), sessionId: 'a-worker' })
    ).resolves.toEqual({ outcome: 'refused', reason: 'workers' })
    expect(forgetChat).not.toHaveBeenCalled()
  })

  it('case 9: a chat that does not exist is refused as not-found, through the gate too', async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { ...asBotA(), sessionId: 'missing-chat' })
    ).resolves.toEqual({ outcome: 'refused', reason: 'not-found' })
    expect(forgetChat).not.toHaveBeenCalled()
  })

  it('case 10: the owner still deletes any chat, with no caller chat named', async () => {
    installHost()
    await expect(callDelete(ownerContext(), { sessionId: 'b-side-chat' })).resolves.toEqual({
      outcome: 'deleted',
      frameSeq: 1
    })
    await expect(callDelete(ownerContext(), { sessionId: 'plain-chat' })).resolves.toEqual({
      outcome: 'deleted',
      frameSeq: 1
    })
  })

  it("case 10 (phone): the owner's paired phone, not acting as an agent, still deletes any chat", async () => {
    installHost()
    const phone = context({ kind: 'paired-device', deviceId: 'phone-1' }, 'phone-1')
    await expect(callDelete(phone, { sessionId: 'b-side-chat' })).resolves.toEqual({
      outcome: 'deleted',
      frameSeq: 1
    })
  })
})

describe('agentSession.delete caller gate (the caller must be a real bot session)', () => {
  it('a caller chat that does not exist is refused', async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { sessionId: 'a-side-chat', callerSessionId: 'missing-caller' })
    ).rejects.toThrow(REFUSAL)
    expect(forgetChat).not.toHaveBeenCalled()
  })

  it('a caller chat outside every bot home is refused', async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { sessionId: 'a-side-chat', callerSessionId: 'plain-chat' })
    ).rejects.toThrow(REFUSAL)
    expect(forgetChat).not.toHaveBeenCalled()
  })

  it('an agent naming no caller chat is refused', async () => {
    installHost()
    await expect(callDelete(agentContext(), { sessionId: 'a-side-chat' })).rejects.toThrow(REFUSAL)
    expect(forgetChat).not.toHaveBeenCalled()
  })

  it('an agent caller on a paired device may not use the bot-home path', async () => {
    installHost()
    const pairedAgent = context(
      { kind: 'paired-device', deviceId: 'device-1', agent: true },
      'device-1'
    )
    await expect(
      callDelete(pairedAgent, { ...asBotA(), sessionId: 'a-side-chat' })
    ).rejects.toThrow(REFUSAL)
    expect(forgetChat).not.toHaveBeenCalled()
  })

  it('a bot may delete the very chat it runs in, when that chat is not its Home Chat', async () => {
    installHost()
    await expect(
      callDelete(agentContext(), { ...asBotA('a-side-chat'), sessionId: 'a-side-chat' })
    ).resolves.toEqual({ outcome: 'deleted' })
  })
})
