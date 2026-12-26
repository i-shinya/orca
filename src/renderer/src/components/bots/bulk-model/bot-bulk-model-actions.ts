// Writes behind the bulk bot model settings dialog: bot defaults through bots.update, and a
// chat's own agent/model staged for its next send, as the composer's harness switch stages it.
import type { BotAgentSetup } from '@/components/bots/chats/BotAgentLaunchPicker'
import { setNativeChatComposerTargetSelection } from '@/store/native-chat/drafts/native-chat-composer-draft-store'
import { structuredAgentSessionDraftScopeKey } from '@/store/native-chat/drafts/native-chat-draft-scope'
import { setStructuredSessionStagedTarget } from '@/components/native-chat/session/options/structured/native-chat-harness-switch-rpc'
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

/** A chat is its own when it runs on another agent than its bot's default. */
export function chatIsCustom(bot: Bot, chat: BotChatTreeChat): boolean {
  return chat.provider !== undefined && chat.provider !== bot.agent
}

/** Stage a chat's next-send agent (with the options picked alongside it), as the composer's
 *  harness switch does. A pick naming the chat's own agent stages nothing: the composer clears
 *  the stage for that case, and a model-only change is the live session surface's own path. */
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
  return setStructuredSessionStagedTarget({
    target: botTarget(bot),
    sessionId,
    fence: null,
    targetSelection: { agent: selection.agent, ...(options ? { options } : {}) }
  })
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
