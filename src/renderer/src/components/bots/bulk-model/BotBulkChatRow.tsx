// One chat row in the bulk bot model settings dialog: any chat's picker can be changed —
// another agent stages a next-send switch, the chat's own agent writes its picks as session
// options at once, and the row shows what it applied until the chat tree catches up.
import { useState } from 'react'
import {
  BotAgentLaunchPicker,
  type BotAgentSetup
} from '@/components/bots/chats/BotAgentLaunchPicker'
import { useBotAgentMenu } from '@/components/bots/settings-view/use-bot-agent-choices'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useTranslate } from '@/i18n/use-translate'
import { toast } from 'sonner'
import { isBotAgent, type Bot } from '../../../../../shared/bot-types'
import type { BotChatTreeChat } from '../../../../../shared/bots/chat-tree/bot-chat-tree'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { applyChatSelection, chatIsCustom, launchToOptions } from './bot-bulk-model-actions'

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
  const treeValue: BotAgentSetup = custom
    ? {
        agent: providerAgent,
        launch: chat.model ? { model: chat.model } : undefined
      }
    : { agent: bot.agent, launch: bot.launch }

  // What this row last applied, shown until the chat tree read names the same agent/model.
  // Derived rather than cleared in an effect: once the tree matches, the applied pick is
  // simply the tree value, so there is nothing left to override it with.
  const [applied, setApplied] = useState<{ setup: BotAgentSetup; staged: boolean } | null>(null)
  const appliedLive =
    applied &&
    !(applied.setup.agent === providerAgent && applied.setup.launch?.model === chat.model)
      ? applied
      : null

  const value = appliedLive?.setup ?? treeValue
  const shownCustom = appliedLive
    ? appliedLive.setup.agent !== bot.agent || appliedLive.setup.launch?.model !== bot.launch?.model
    : custom

  const report = (outcome: 'staged' | 'options' | 'unchanged' | 'failed', setup: BotAgentSetup) => {
    if (outcome === 'failed') {
      toast.error(
        t(
          'bots.bulkModel.chatChangeFailed',
          'That change could not be saved. The host did not accept it.'
        )
      )
      return
    }
    if (outcome === 'staged' || outcome === 'options') {
      setApplied({ setup, staged: outcome === 'staged' })
    }
    onChanged()
  }

  const applySetup = async (setup: BotAgentSetup) => {
    const outcome = await applyChatSelection(bot, chat, {
      agent: setup.agent,
      options: launchToOptions(setup.launch)
    })
    report(outcome, setup)
  }
  const resetToBotDefault = async () => {
    const setup: BotAgentSetup = { agent: bot.agent, launch: bot.launch }
    // A model-only custom chat returns to the default by writing the bot's picks; a bot with
    // no model of its own has nothing to write over the chat's model, so say so instead of
    // silently keeping it.
    if (
      providerAgent === bot.agent &&
      chat.model !== undefined &&
      bot.launch?.model === undefined
    ) {
      toast.error(
        t(
          'bots.bulkModel.resetNeedsBotModel',
          'The bot default has no model to reset this chat to.'
        )
      )
      return
    }
    const outcome = await applyChatSelection(bot, chat, {
      agent: bot.agent,
      options: launchToOptions(bot.launch)
    })
    report(outcome, setup)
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
        {shownCustom ? (
          <Badge variant="secondary" className="shrink-0">
            {t('bots.bulkModel.thisChatOnly', 'This chat only')}
          </Badge>
        ) : null}
        {appliedLive?.staged ? (
          <Badge variant="outline" className="shrink-0">
            {t('bots.bulkModel.appliesOnNextSend', 'On next send')}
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
          disabled={disabled}
          onChange={(setup) => void applySetup(setup)}
        />
      </div>
      <span className="flex w-44 shrink-0 items-center justify-end gap-2 text-xs text-muted-foreground">
        {shownCustom ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => void resetToBotDefault()}
          >
            {t('bots.bulkModel.resetToBotDefault', 'Reset to bot default')}
          </Button>
        ) : (
          <span>{t('bots.bulkModel.followsBotDefault', 'Follows bot default')}</span>
        )}
      </span>
    </div>
  )
}
