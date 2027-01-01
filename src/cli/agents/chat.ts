import { HOSTS_BEFORE, isMethodMissing } from '#shared/older-versions/hosts-before'
import type { CommandHandler } from '../dispatch/dispatch'
import {
  getPresentNonBlankStringFlag,
  getPresentStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { normalizeAgentReference } from '../tab-reference/copied-tab-reference'
import { parseOrcaSessionAddress } from '#shared/agent-session/identity/orca-session-address'
import { callerChat } from '../automations/automation-caller-chat'
import { readInjectedAgentSessionId } from '#shared/agent-session/lifecycle/launch/agent-session-caller-env'
import type { OrcaChatDeleteResult } from '#shared/agent-session/chat-deletion/orca-chat-delete'
import type { RpcResultByMethod } from '#shared/rpc-contract/rpc-result-by-method'

// The shared module keeps its refusal union private; the delete result's reason is the same union.
type OrcaChatDeleteRefusal = Extract<OrcaChatDeleteResult, { outcome: 'refused' }>['reason']

export const CHAT_HANDLERS: Record<string, CommandHandler> = {
  'chat rename': async ({ flags, client, json }) => {
    const name = getRequiredStringFlag(flags, 'name')
    // An empty --session must not fall back to this chat; the injected id is local-only.
    const rawSessionId =
      getPresentNonBlankStringFlag(flags, 'session') ??
      (client.isRemote ? undefined : readInjectedAgentSessionId())
    if (!rawSessionId) {
      throw new RuntimeClientError(
        'invalid_argument',
        client.isRemote
          ? 'Missing required --session: on a paired host, name the chat by its session id.'
          : 'Missing required --session: this is not running inside a chat, so name the chat by its session id.'
      )
    }
    // Accept copied chat tab IDs and the `orca_session_id:` address `orca agent list` prints.
    const reference = normalizeAgentReference(rawSessionId)
    const sessionId = parseOrcaSessionAddress(reference) ?? reference
    const result = await client
      .call('agentSession.rename', { sessionId, name })
      .catch((error: unknown) => {
        throw explainRenameRefusal(error, sessionId)
      })
    if (!result.result.applied) {
      throw new RuntimeClientError('invalid_argument', 'Not renamed: the name has no visible text.')
    }
    printResult(result, json, (value) => `Renamed chat to "${value.name}".`)
  },

  'chat delete': async ({ flags, client, json }) => {
    // A present-but-empty --session throws in getPresentStringFlag; only an absent one falls
    // back to the injected id, which is local-only.
    const sessionId =
      getPresentStringFlag(flags, 'session') ??
      (client.isRemote ? undefined : readInjectedAgentSessionId())
    if (!sessionId) {
      throw new RuntimeClientError(
        'invalid_argument',
        client.isRemote
          ? 'Missing required --session: on a paired host, name the chat by its session id.'
          : 'Missing required --session: this is not running inside a chat, so name the chat by its session id.'
      )
    }
    const result = await client
      .call<RpcResultByMethod['agentSession.delete']>('agentSession.delete', {
        sessionId,
        // Names this chat so the host can check, against its own records, that the caller
        // is a real bot session; the claim alone proves nothing.
        ...(client.isRemote ? {} : callerChat())
      })
      .catch((error: unknown) => {
        throw explainDeleteRefusal(error)
      })
    if (result.result.outcome === 'refused') {
      throw new RuntimeClientError(
        'invalid_argument',
        deleteRefusalMessage(result.result.reason, sessionId)
      )
    }
    printResult(result, json, () => 'Deleted chat.')
  }
}

function deleteRefusalMessage(reason: OrcaChatDeleteRefusal, sessionId: string): string {
  switch (reason) {
    case 'group':
      return "A group room's chat can't be deleted."
    case 'home':
      return "A managed agent's Home Chat can't be deleted."
    case 'workers':
      return 'An orchestration still waits on this chat.'
    case 'not-found':
      return `No chat with session id ${sessionId} on this host.`
    case 'unavailable':
      return "Couldn't delete the chat."
  }
}

function explainDeleteRefusal(error: unknown): unknown {
  if (!(error instanceof RuntimeClientError)) {
    return error
  }
  // The host answers with bare wire codes, and a refusal's code may ride in the message slot
  // rather than the code slot, so read both — the same reading agent-conversations gives its refusals.
  if (
    isMethodMissing(error, HOSTS_BEFORE.v1_4_315) ||
    [error.code, error.message].includes('structured_agent_session_unsupported')
  ) {
    return new RuntimeClientError(
      'incompatible_runtime',
      'This Orca host cannot delete chats from the CLI. Update Orca on that host, or check that it has chats turned on.'
    )
  }
  return error
}

// The host answers with bare wire codes; say what they mean for this command.
function explainRenameRefusal(error: unknown, sessionId: string): unknown {
  if (!(error instanceof RuntimeClientError)) {
    return error
  }
  if (error.message === 'agent_session_identity_required') {
    return new RuntimeClientError(
      'agent_session_identity_required',
      `No chat with session id ${sessionId} on this host.`
    )
  }
  if (
    error.message === 'structured_agent_session_unsupported' ||
    isMethodMissing(error, HOSTS_BEFORE.v1_4_241)
  ) {
    return new RuntimeClientError(
      'incompatible_runtime',
      'This Orca host cannot rename chats from the CLI. Update Orca on that host, or check that it has chats turned on.'
    )
  }
  return error
}
