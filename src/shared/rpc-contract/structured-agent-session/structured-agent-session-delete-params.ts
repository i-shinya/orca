import { lazyZodSchema } from '../../schema/lazy-zod-schema'
// Split out of structured-agent-session-params.ts, which is at its line limit.

import { OptionsParams } from './structured-agent-session-params'
import { SessionId } from './structured-agent-session-identifiers'

// Why `callerSessionId`: an agent deleting a chat names the chat it runs in, so the host can
// check against its own records that the caller is a real bot session — a chat that lives in
// some bot's home. It is a claim the host verifies against its own records, never proof on its own.
export const DeleteParams = lazyZodSchema(() =>
  OptionsParams.extend({ callerSessionId: SessionId.optional() }).strict()
)
