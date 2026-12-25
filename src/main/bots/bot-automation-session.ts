// Which sessions belong to automations — the built-in looks and tidy-ups, and chats an
// automation run started — and the MEMORY.md cap those sessions load with.
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { BotLookAroundStore } from './look-around/bot-look-around-store'
import { BOT_MEMORY_AUTOMATION_LINE_CAP } from './bot-memory-delivery'

type BuiltInRuns = Pick<BotLookAroundStore, 'botOfLook' | 'botOfTidyUp'>

/** The read-only kind of a built-in automation's session, if this is one. */
export function botReadOnlySession(
  runs: BuiltInRuns,
  id: string
): 'look-around' | 'reply-only' | null {
  return runs.botOfLook(id) !== null
    ? 'look-around'
    : runs.botOfTidyUp(id) !== null
      ? 'reply-only'
      : null
}

/** The MEMORY.md line cap for a session an automation runs in; undefined loads it whole.
 *  A built-in look or tidy-up counts, as does a chat an automation run started (a wait run
 *  targets an existing chat, so it does not). Any doubt answers undefined: the cap is an
 *  optimization, and the file stays a read away either way. */
export async function automationMemoryCap(
  runs: BuiltInRuns,
  sessionId: string
): Promise<number | undefined> {
  if (botReadOnlySession(runs, sessionId) !== null) {
    return BOT_MEMORY_AUTOMATION_LINE_CAP
  }
  try {
    const host = getStructuredAgentSessionHost()
    if (!host) {
      return undefined
    }
    const first = await (await host.journalReads(sessionId)).promptItem('first')
    return first?.body.kind === 'message' &&
      (first.body.origin === 'automation-run' || first.body.automationRun !== undefined) &&
      !first.body.automationRun?.wait
      ? BOT_MEMORY_AUTOMATION_LINE_CAP
      : undefined
  } catch {
    return undefined
  }
}
