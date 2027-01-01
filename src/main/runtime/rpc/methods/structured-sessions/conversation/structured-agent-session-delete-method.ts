import { defineLayoutWriteMethod } from '../../../layout-write-method'
import { MEMBER_SCOPED } from '../../../callers/rpc-method-callers'
import { DeleteParams } from '#shared/rpc-contract/structured-agent-session/structured-agent-session-delete-params'
import { deleteOrcaChat } from '../../../../../native-chat/chat-deletion/orca-chat-delete'
import { getStructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { ownerOnlyOrAnyBotHome, type AnyBotHomeClaim } from '../../bots/access/caller-gates'
import { requireStructuredCapability } from '../creation/structured-agent-session-gate'
import type { RpcResultByMethod } from '#shared/rpc-contract/rpc-result-by-method'

function deleteClaim(params: { sessionId: string; callerSessionId?: string }): AnyBotHomeClaim {
  const host = getStructuredAgentSessionHost()
  return {
    callerSessionId: params.callerSessionId,
    // No host to read means the state is unknown; fail closed and let the gate refuse.
    targetExists: host ? host.deps.store.getRecord(params.sessionId) !== undefined : true
  }
}

export const STRUCTURED_AGENT_SESSION_DELETE_METHOD = defineLayoutWriteMethod({
  // Deletes the chat for good on this host: its records, journal and tabs; the agent's transcript stays.
  name: 'agentSession.delete',
  permission: 'workspace',
  share: 'not-shared',
  // Delete chat in an agent's Chats; phones gate on agent-session.delete.phone.v1.
  callers: { phone: 'execution-host', teammate: MEMBER_SCOPED },
  params: DeleteParams,
  handler: async (params, ctx): Promise<RpcResultByMethod['agentSession.delete']> => {
    requireStructuredCapability(ctx)
    await ctx.runtime.parts.chatHost.ensureStructuredAgentSessionHost()
    ownerOnlyOrAnyBotHome(
      ctx,
      params.sessionId,
      deleteClaim(params),
      'Only the owner deletes chats, in Orca.'
    )
    return deleteOrcaChat(ctx.runtime, params.sessionId)
  }
})
