// One chat row in the bulk bot model settings dialog: a follow-default chat shows its bot's
// agent/model disabled; a custom chat's picks stage for its next send.
import {
  BotAgentLaunchPicker,
  type BotAgentSetup
} from '@/components/bots/chats/BotAgentLaunchPicker'
import { useBotAgentMenu } from '@/components/bots/settings-view/use-bot-agent-choices'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useTranslate } from '@/i18n/use-translate'
import { isBotAgent, type Bot } from '../../../../../shared/bot-types'
import type { BotChatTreeChat } from '../../../../../shared/bots/chat-tree/bot-chat-tree'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { chatIsCustom, launchToOptions, stageChatSelection } from './bot-bulk-model-actions'

export function ChatBulkRow({
  bot,
  chat,
  checked,
  disabled,
  onCheckedChange,
  onChanged
}: {
  bot: Bot
  chat: BotChatTreeChat
  checked: boolean
  disabled: boolean
  onCheckedChange: (checked: boolean) => void
  onChanged: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const custom = chatIsCustom(bot, chat)
  const providerAgent: Bot['agent'] =
    chat.provider !== undefined && isBotAgent(chat.provider) ? chat.provider : bot.agent
  const menu = useBotAgentMenu(bot.hostId, true, providerAgent)
  const worktreeId = folderWorkspaceKey(bot.folderWorkspaceId)
  const value: BotAgentSetup = custom
    ? {
        agent: providerAgent,
        launch: chat.model ? { model: chat.model } : undefined
      }
    : { agent: bot.agent, launch: bot.launch }

  const applySetup = async (setup: BotAgentSetup) => {
    await stageChatSelection(bot, chat, {
      agent: setup.agent,
      options: launchToOptions(setup.launch)
    })
    onChanged()
  }
  const resetToBotDefault = async () => {
    await stageChatSelection(bot, chat, {
      agent: bot.agent,
      options: launchToOptions(bot.launch)
    })
    onChanged()
  }

  return (
    <div className="flex items-center gap-2 py-1.5">
      <span className="flex w-10 shrink-0 justify-end">
        <Checkbox
          checked={checked}
          disabled={disabled}
          onCheckedChange={(next) => onCheckedChange(next === true)}
          aria-label={chat.title}
        />
      </span>
      <span className="flex w-44 shrink-0 items-center gap-1.5 truncate text-[13px] text-muted-foreground">
        <span className="truncate">{chat.title}</span>
        {custom ? (
          <Badge variant="secondary" className="shrink-0">
            {t('bots.bulkModel.thisChatOnly', 'This chat only')}
          </Badge>
        ) : null}
      </span>
      <div className="min-w-0 flex-1">
        <BotAgentLaunchPicker
          model={menu.model}
          choices={menu.choices}
          value={value}
          worktreeId={worktreeId}
          withPermission={false}
          variant="switcher"
          disabled={disabled || !custom}
          onChange={(setup) => void applySetup(setup)}
        />
      </div>
      <span className="flex w-44 shrink-0 items-center justify-end gap-2 text-xs text-muted-foreground">
        {custom ? (
          <>
            <span>{t('bots.bulkModel.custom', 'Custom settings')}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => void resetToBotDefault()}
            >
              {t('bots.bulkModel.resetToBotDefault', 'Reset to bot default')}
            </Button>
          </>
        ) : (
          <span>{t('bots.bulkModel.followsBotDefault', 'Follows bot default')}</span>
        )}
      </span>
    </div>
  )
}
