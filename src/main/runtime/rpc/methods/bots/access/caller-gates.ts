// Which bot changes an agent's CLI may not make; the owner's Orca and phone make them all.
import { InvalidArgumentError, type RpcContext } from '../../../core'
import { isAgentRpcCaller } from '../../../callers/rpc-caller-identity'
import { teamSharingOn } from '../../../../../bots/team-share/team-sharing-switch'
import { botOfSession } from '../../../../../bots/chats/bot-session-tabs'

const SHARING_OFF = 'Sharing with teammates is not on for this Orca account.'

/** Buttons in the owner's Orca; an agent's CLI never presses them. */
export function ownerOnly(context: RpcContext, refusal: string): void {
  if (isAgentRpcCaller(context.caller)) {
    throw new InvalidArgumentError(refusal)
  }
}

/** What a chat-delete claim carries, resolved against the host's own records by the method:
 *  the chat the caller names, and whether the target has a session record at all. */
export type AnyBotHomeClaim = {
  callerSessionId: string | undefined
  targetExists: boolean
}

/** Owner-only, except a local agent deleting a chat that lives in a bot's home: the caller must
 *  name a chat that itself lives in some bot's home — any bot's, not only its own, so one bot
 *  can clean up chats across homes (this fork's choice; upstream's same-home isolation is not
 *  adopted). A session id names a chat only on its own host, so a claim relayed from a paired
 *  device names none. A target with no record is not the gate's to refuse: the delete itself
 *  answers it as not-found, for an agent exactly as for the owner. */
export function ownerOnlyOrAnyBotHome(
  context: Pick<RpcContext, 'caller' | 'pairedDeviceId' | 'runtime'>,
  targetSessionId: string,
  claim: AnyBotHomeClaim,
  refusal: string
): void {
  if (!isAgentRpcCaller(context.caller)) {
    return
  }
  if (!claim.targetExists) {
    return
  }
  if (
    context.caller?.kind === 'local-cli' &&
    context.pairedDeviceId === undefined &&
    claim.callerSessionId !== undefined &&
    botOfSession(context.runtime.parts.bots.records, claim.callerSessionId) !== null &&
    botOfSession(context.runtime.parts.bots.records, targetSessionId) !== null
  ) {
    return
  }
  throw new InvalidArgumentError(refusal)
}

/** Refuses team-sharing RPCs while the account's team-sharing switch is off. */
export function requireTeamSharing(): void {
  if (!teamSharingOn()) {
    throw new InvalidArgumentError(SHARING_OFF)
  }
}
