// What a new chat in a bot's Home starts with.
import { randomUUID } from 'node:crypto'
import type { BotConversationActsFor } from '../../runtime/orchestration/db/bot-requests/bot-conversation-acts-for-store'
import type { InProcessCreateOptions } from '../../native-chat/agent-session-wire/acquisition/structured-agent-session-create-options'
import type { BotRunFields } from '../runs/bot-run-message-body'
import type { Bot } from '../../../shared/bot-types'
import { botHomeActsFor, type BotHomeOf } from '../../../shared/bots/chats/bot-home-of'

export type BotSessionStart = {
  sessionId?: string
  message?: { text: string; clientMessageId: string; run?: BotRunFields }
  /** Background work that cancels instead of installing the host once it is shutting down. */
  refuseDuringShutdown?: true
} & (
  | {
      background: true
      /** Whom the conversation acts for, recorded before it starts; unrecorded, its first message says. */
      actsFor?: BotConversationActsFor
    }
  // A chat with a tab names whom it acts for before it starts, which names whose tab it is.
  | { background?: undefined; actsFor: BotConversationActsFor; tabGroupId?: string }
) &
  InProcessCreateOptions

/** A person's Home Chat start: at rest, or with `firstMessage` as its first turn, begun as the
 *  Chat is created. */
export function botHomeChatStart(
  bot: Bot,
  sessionId: string,
  of: BotHomeOf,
  firstMessage?: string
): BotSessionStart {
  return {
    sessionId,
    actsFor: { actsFor: botHomeActsFor(bot, of) },
    ...(firstMessage?.trim()
      ? { message: { text: firstMessage, clientMessageId: randomUUID() } }
      : {})
  }
}
