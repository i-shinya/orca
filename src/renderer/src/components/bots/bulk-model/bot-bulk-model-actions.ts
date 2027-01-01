// Writes behind the bulk bot model settings dialog: bot defaults through bots.update, a chat's
// agent switch staged for its next send (as the composer's harness switch stages it), and a
// same-agent chat's own picks through the session options path the live session surface uses.
import type { BotAgentSetup } from '@/components/bots/chats/BotAgentLaunchPicker'
import { setNativeChatComposerTargetSelection } from '@/store/native-chat/drafts/native-chat-composer-draft-store'
import { structuredAgentSessionDraftScopeKey } from '@/store/native-chat/drafts/native-chat-draft-scope'
import { setStructuredSessionStagedTarget } from '@/components/native-chat/session/options/structured/native-chat-harness-switch-rpc'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { createNonSecureContextUuid as createBrowserUuid } from '#shared/identifiers/non-secure-context-uuid'
import {
  createStructuredAgentSessionOperationId,
  structuredAgentSessionPayloadFingerprint
} from '#shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import type {
  AgentSessionMutationResult,
  AgentSessionOptionResult
} from '#shared/agent-session/agent-session-wire'
import { updateBot } from '@/lib/bot-catalog'
import { botTarget } from '@/lib/bot-hosts'
import { isAgentSessionProviderSwitchReleased } from '../../../../../shared/agent-session/lifecycle/provider-switch/agent-session-provider-switch-release'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotLaunch } from '../../../../../shared/bots/chats/bot-launch'
import type { BotChatTreeChat } from '../../../../../shared/bots/chat-tree/bot-chat-tree'
import { botSidebarListedChats } from '../../../../../shared/bots/sidebar/bot-sidebar-chat-groups'

export type SessionOptions = Record<string, string>
export type ConfirmAgentSwitch = (botName: string, agent: string) => Promise<boolean>

/** A bot launch as session options: its model rides beside the other picks. */
export function launchToOptions(launch: BotLaunch | undefined): SessionOptions | undefined {
  const options: SessionOptions = {
    ...launch?.options,
    ...(launch?.model ? { model: launch.model } : {})
  }
  return Object.keys(options).length ? options : undefined
}

/** The chats the panel lists: the sidebar's listed chats (Home always, the rest only with an open
 *  tab) of home or side origin, never terminal-only runs. */
export function bulkModelChatsOf(chats: readonly BotChatTreeChat[]): BotChatTreeChat[] {
  return botSidebarListedChats(chats).filter(
    (chat) => !chat.run && (chat.origin === 'home' || chat.origin === 'side')
  )
}

/** A chat is its own when it runs on another agent than its bot's default, or on another model. */
export function chatIsCustom(bot: Bot, chat: BotChatTreeChat): boolean {
  if (chat.provider !== undefined && chat.provider !== bot.agent) {
    return true
  }
  return chat.model !== undefined && chat.model !== bot.launch?.model
}

/** What applying a pick to one chat did: an agent switch waits for the next send, same-agent
 *  picks are written to the chat's session options at once, and a failed write is reported so
 *  the row can say so instead of silently keeping the old value. */
export type ChatSelectionOutcome = 'staged' | 'options' | 'unchanged' | 'failed'

/** One `agentSession.setOption` call, the live session surface's own write path. The panel
 * holds no runtime fence for the chat; the envelope's fence is nullable and current hosts
 * ignore it, so a null fence is the regular call from outside a pane (the staged-target call
 * below makes the same one). */
async function setChatOption(
  bot: Bot,
  sessionId: string,
  key: string,
  value: string
): Promise<boolean> {
  const fields = { key, value }
  try {
    const result = await callStructuredAgentSession<
      AgentSessionMutationResult<AgentSessionOptionResult>
    >(botTarget(bot), 'agentSession.setOption', {
      envelope: {
        sessionId,
        clientOperationId: createStructuredAgentSessionOperationId(createBrowserUuid),
        expectedRuntimeFence: null,
        payloadFingerprint: structuredAgentSessionPayloadFingerprint({
          method: 'agentSession.setOption',
          sessionId,
          fields
        })
      },
      ...fields
    })
    return result.ok
  } catch {
    return false
  }
}

/** Write same-agent picks to the chat's persisted session options; every key must be
 *  accepted for the pick to count as applied. */
export async function applyChatOptions(
  bot: Bot,
  chat: BotChatTreeChat,
  options: SessionOptions
): Promise<boolean> {
  const sessionId = chat.liveSessionId ?? chat.chatId
  for (const [key, value] of Object.entries(options)) {
    if (!(await setChatOption(bot, sessionId, key, value))) {
      return false
    }
  }
  return true
}

/** Apply a pick to one chat. A different agent stages a next-send switch; the chat's own agent
 *  writes the picks as the chat's session options, so a model-only change takes effect instead
 *  of being dropped. A pick that matches the chat's current model and carries no other option
 *  has nothing to write. */
export async function applyChatSelection(
  bot: Bot,
  chat: BotChatTreeChat,
  selection: { agent: string; options?: SessionOptions }
): Promise<ChatSelectionOutcome> {
  const activeProvider = chat.provider ?? bot.agent
  if (selection.agent !== activeProvider) {
    return (await stageChatSelection(bot, chat, selection)) ? 'staged' : 'failed'
  }
  const options = selection.options
  if (!options || Object.keys(options).length === 0) {
    return 'unchanged'
  }
  const keys = Object.keys(options)
  if (keys.length === 1 && keys[0] === 'model' && options.model === chat.model) {
    return 'unchanged'
  }
  return (await applyChatOptions(bot, chat, options)) ? 'options' : 'failed'
}

/** Stage a chat's next-send agent (with the options picked alongside it), as the composer's
 *  harness switch does. Only a pick naming another agent can stage: the host clears the stage
 *  for the chat's own agent, whose picks go through the session options path instead. */
export async function stageChatSelection(
  bot: Bot,
  chat: BotChatTreeChat,
  selection: { agent: string; options?: SessionOptions }
): Promise<boolean> {
  const activeProvider = chat.provider ?? bot.agent
  if (selection.agent === activeProvider || !isAgentSessionProviderSwitchReleased()) {
    return false
  }
  const sessionId = chat.liveSessionId ?? chat.chatId
  const options = selection.options
  setNativeChatComposerTargetSelection(structuredAgentSessionDraftScopeKey(sessionId), {
    agent: selection.agent,
    ...(options ? { options } : {}),
    pickedFromAgent: activeProvider
  })
  // A null failure is a staged pick; anything else is the write's refusal.
  return (
    (await setStructuredSessionStagedTarget({
      target: botTarget(bot),
      sessionId,
      fence: null,
      targetSelection: { agent: selection.agent, ...(options ? { options } : {}) }
    })) === null
  )
}

/** The bot settings page's save semantics: launch only for the same agent, confirm a switch. */
export async function saveBotSetup(
  bot: Bot,
  setup: BotAgentSetup,
  confirmAgentSwitch: ConfirmAgentSwitch
) {
  if (setup.agent === bot.agent) {
    if (JSON.stringify(setup.launch ?? null) !== JSON.stringify(bot.launch ?? null)) {
      await updateBot(bot, { launch: setup.launch ?? null })
    }
    return
  }
  if (await confirmAgentSwitch(bot.name, setup.agent)) {
    await updateBot(bot, { agent: setup.agent, launch: setup.launch ?? null })
  }
}
