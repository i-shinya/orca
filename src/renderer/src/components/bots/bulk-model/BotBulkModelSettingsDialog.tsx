// Bulk bot model settings: every bot's default agent/model and each chat's own picks, in one
// list. Bot rows save through bots.update; chat rows stage an agent switch for their next
// send or write same-agent picks as session options at once.
import React, { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import {
  BotAgentLaunchPicker,
  type BotAgentSetup
} from '@/components/bots/chats/BotAgentLaunchPicker'
import { useConfirmBotHomeAgentSwitch } from '@/components/bots/home-chat/bot-home-agent-switch-confirm'
import { useBotAgentMenu } from '@/components/bots/settings-view/use-bot-agent-choices'
import { useBotChatTree } from '@/components/bots/chat-tree/use-bot-chat-tree'
import { useBotSettingsModel } from '@/components/settings/bots/use-bot-settings-model'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { toast } from 'sonner'
import { botHostHas, useBotHostHas } from '@/lib/bot-host-status'
import { botRefKey } from '@/lib/bot-hosts'
import { BOTS_BULK_MODEL_SETTINGS_RUNTIME_CAPABILITY } from '../../../../../shared/bot-runtime-capabilities'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotChatTreeChat } from '../../../../../shared/bots/chat-tree/bot-chat-tree'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import {
  allCheckState,
  bulkCheckedState,
  botCheckState,
  bulkApplyCount,
  bulkApplyTargets,
  emptyBulkModelSelection,
  withAllChecked,
  withBotChecked,
  withChatChecked,
  type BulkApplyTargets,
  type BulkCheckState,
  type BulkModelGroup
} from './bot-bulk-model-selection'
import { ChatBulkRow } from './BotBulkChatRow'
import {
  applyChatSelection,
  bulkModelChatsOf,
  chatIsCustom,
  launchToOptions,
  saveBotSetup,
  type ConfirmAgentSwitch
} from './bot-bulk-model-actions'

type ChatsByBot = Record<string, BotChatTreeChat[]>
type ExpandedMap = Record<string, boolean>

// Module level so the try/finally stays out of the component (React Compiler). Returns how
// many checked chats the host refused, so the caller can say so instead of applying silently.
async function runBulkApply(args: {
  bots: readonly Bot[]
  chatsByBot: ChatsByBot
  targets: BulkApplyTargets
  setup: BotAgentSetup
  confirmAgentSwitch: ConfirmAgentSwitch
  onDone: () => void
}): Promise<number> {
  const { bots, chatsByBot, targets, setup, confirmAgentSwitch } = args
  let failed = 0
  try {
    for (const botKey of targets.bots) {
      const bot = bots.find((entry) => botRefKey(entry) === botKey)
      if (bot && botHostHas(bot.hostId, BOTS_BULK_MODEL_SETTINGS_RUNTIME_CAPABILITY)) {
        await saveBotSetup(bot, setup, confirmAgentSwitch)
      }
    }
    const options = launchToOptions(setup.launch)
    const targetedBots = new Set(targets.bots)
    for (const target of targets.chats) {
      const bot = bots.find((entry) => botRefKey(entry) === target.botKey)
      const chat = (chatsByBot[target.botKey] ?? []).find((entry) => entry.chatId === target.chatId)
      if (!bot || !chat || !botHostHas(bot.hostId, BOTS_BULK_MODEL_SETTINGS_RUNTIME_CAPABILITY)) {
        continue
      }
      // A checked bot's own default change already reaches its chats that follow it.
      if (targetedBots.has(target.botKey) && !chatIsCustom(bot, chat)) {
        continue
      }
      const outcome = await applyChatSelection(bot, chat, { agent: setup.agent, options })
      if (outcome === 'failed') {
        failed += 1
      }
    }
    return failed
  } finally {
    args.onDone()
  }
}

export function BotBulkModelSettingsDialog({
  bots,
  open,
  onClose
}: {
  bots: readonly Bot[]
  open: boolean
  onClose: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const confirmAgentSwitch = useConfirmBotHomeAgentSwitch()
  const [selection, setSelection] = useState(() => emptyBulkModelSelection())
  const [chatsByBot, setChatsByBot] = useState<ChatsByBot>({})
  const [expanded, setExpanded] = useState<ExpandedMap>(() =>
    bots[0] ? { [botRefKey(bots[0])]: true } : {}
  )
  const [bulkSetup, setBulkSetup] = useState<BotAgentSetup | undefined>(undefined)
  const [applying, setApplying] = useState(false)
  // Bumped after a bulk apply so every group re-reads its chat tree: rows that follow a
  // changed bot default (or a chat pick the host stored) show the new values while the
  // dialog stays open, instead of the values from when it opened.
  const [refreshEpoch, setRefreshEpoch] = useState(0)

  if (!open) {
    return null
  }

  const groups: BulkModelGroup[] = bots.map((bot) => {
    const botKey = botRefKey(bot)
    return { botKey, chatIds: (chatsByBot[botKey] ?? []).map((chat) => chat.chatId) }
  })
  const capableGroups = groups.filter((group) => {
    const bot = bots.find((entry) => botRefKey(entry) === group.botKey)
    return bot !== undefined && botHostHas(bot.hostId, BOTS_BULK_MODEL_SETTINGS_RUNTIME_CAPABILITY)
  })
  const applyTargets = bulkApplyTargets(selection, groups)
  const applyCount = bulkApplyCount(selection, groups)
  const menuBot =
    bots.find((bot) => botHostHas(bot.hostId, BOTS_BULK_MODEL_SETTINGS_RUNTIME_CAPABILITY)) ??
    bots[0]

  const registerChats = (botKey: string, chats: BotChatTreeChat[]) => {
    setChatsByBot((current) =>
      current[botKey] === chats ? current : { ...current, [botKey]: chats }
    )
  }

  const applyBulk = async () => {
    if (!menuBot) {
      return
    }
    const setup: BotAgentSetup = bulkSetup ?? {
      agent: menuBot.agent,
      launch: menuBot.launch
    }
    setApplying(true)
    const failed = await runBulkApply({
      bots,
      chatsByBot,
      targets: applyTargets,
      setup,
      confirmAgentSwitch,
      onDone: () => setApplying(false)
    })
    setRefreshEpoch((epoch) => epoch + 1)
    if (failed > 0) {
      toast.error(
        t('bots.bulkModel.applyFailed', '{{count}} chats could not be changed.', { count: failed })
      )
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onClose()
        }
      }}
    >
      <DialogContent size="list" scrollable busy={applying} className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t('bots.bulkModel.title', 'Bot model settings')}</DialogTitle>
          <DialogDescription>
            {t(
              'bots.bulkModel.description',
              'Changes to a bot default propagate to its chats that follow the default. Row changes save immediately; bulk apply touches only checked rows.'
            )}
          </DialogDescription>
        </DialogHeader>
        {menuBot ? (
          <BulkApplyBar
            menuBot={menuBot}
            setup={bulkSetup}
            onSetupChange={setBulkSetup}
            allState={allCheckState(selection, capableGroups)}
            onToggleAll={(checked) =>
              setSelection((current) => withAllChecked(current, capableGroups, checked))
            }
            applyCount={applyCount}
            applying={applying}
            onApply={() => void applyBulk()}
          />
        ) : null}
        <div className="flex flex-col">
          {bots.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t('bots.bulkModel.noBots', 'No bots')}
            </p>
          ) : (
            bots.map((bot) => {
              const botKey = botRefKey(bot)
              return (
                <BotBulkGroup
                  key={botKey}
                  bot={bot}
                  selection={selection}
                  expanded={expanded[botKey] === true}
                  onToggleExpanded={() =>
                    setExpanded((current) => ({
                      ...current,
                      [botKey]: current[botKey] !== true
                    }))
                  }
                  onBotChecked={(group, checked) =>
                    setSelection((current) => withBotChecked(current, group, checked))
                  }
                  onChatChecked={(group, chatId, checked) =>
                    setSelection((current) => withChatChecked(current, group, chatId, checked))
                  }
                  onRegisterChats={registerChats}
                  refreshEpoch={refreshEpoch}
                />
              )
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function BulkApplyBar({
  menuBot,
  setup,
  onSetupChange,
  allState,
  onToggleAll,
  applyCount,
  applying,
  onApply
}: {
  menuBot: Bot
  setup: BotAgentSetup | undefined
  onSetupChange: (setup: BotAgentSetup) => void
  allState: BulkCheckState
  onToggleAll: (checked: boolean) => void
  applyCount: number
  applying: boolean
  onApply: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const menu = useBotAgentMenu(menuBot.hostId, true, setup?.agent ?? menuBot.agent)
  const worktreeId = folderWorkspaceKey(menuBot.folderWorkspaceId)
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={bulkCheckedState(allState)}
          onCheckedChange={(checked) => onToggleAll(checked === true)}
          aria-label={t('bots.bulkModel.selectAll', 'Select all')}
        />
        {t('bots.bulkModel.selectAll', 'Select all')}
      </label>
      <div className="min-w-56 flex-1">
        <BotAgentLaunchPicker
          model={menu.model}
          choices={menu.choices}
          value={setup ?? { agent: menuBot.agent, launch: menuBot.launch }}
          worktreeId={worktreeId}
          withPermission={false}
          variant="switcher"
          disabled={!botHostHas(menuBot.hostId, BOTS_BULK_MODEL_SETTINGS_RUNTIME_CAPABILITY)}
          onChange={onSetupChange}
        />
      </div>
      <Button type="button" disabled={applyCount === 0 || applying} onClick={onApply}>
        {t('bots.bulkModel.apply', 'Apply to selected ({{count}})', { count: applyCount })}
      </Button>
    </div>
  )
}

function BotBulkGroup({
  bot,
  selection,
  expanded,
  onToggleExpanded,
  onBotChecked,
  onChatChecked,
  onRegisterChats,
  refreshEpoch
}: {
  bot: Bot
  selection: ReturnType<typeof emptyBulkModelSelection>
  expanded: boolean
  onToggleExpanded: () => void
  onBotChecked: (group: BulkModelGroup, checked: boolean) => void
  onChatChecked: (group: BulkModelGroup, chatId: string, checked: boolean) => void
  onRegisterChats: (botKey: string, chats: BotChatTreeChat[]) => void
  refreshEpoch: number
}): React.JSX.Element {
  const t = useTranslate()
  const capable = useBotHostHas(bot.hostId, BOTS_BULK_MODEL_SETTINGS_RUNTIME_CAPABILITY)
  const tree = useBotChatTree(bot)
  const retryRef = useRef(tree.retry)
  useEffect(() => {
    retryRef.current = tree.retry
  })
  // A bulk apply (or another group's bot save) can change what this tree should show.
  useEffect(() => {
    if (refreshEpoch > 0) {
      retryRef.current()
    }
  }, [refreshEpoch])
  const chats = bulkModelChatsOf(tree.chats)
  const botKey = botRefKey(bot)
  const group: BulkModelGroup = { botKey, chatIds: chats.map((chat) => chat.chatId) }
  const signature = chats
    .map((chat) => [chat.chatId, chat.provider ?? '', chat.model ?? ''].join(':'))
    .join('|')
  const registerRef = useRef(onRegisterChats)
  useEffect(() => {
    registerRef.current = onRegisterChats
  })
  // The parent re-reads registered chats only when the fields it reads change (the signature).
  const signatureRef = useRef<string | null>(null)
  const chatsRef = useRef(chats)
  useEffect(() => {
    if (signatureRef.current !== signature) {
      signatureRef.current = signature
      chatsRef.current = chats
    }
  })
  useEffect(() => {
    registerRef.current(botKey, chatsRef.current)
  }, [botKey, signature])

  const confirmAgentSwitch = useConfirmBotHomeAgentSwitch()
  const menu = useBotAgentMenu(bot.hostId, true, bot.agent)
  const worktreeId = folderWorkspaceKey(bot.folderWorkspaceId)
  const defaultModelHint = useBotSettingsModel(bot, worktreeId)
  const customCount = chats.filter((chat) => chatIsCustom(bot, chat)).length
  const state = botCheckState(selection, group)

  return (
    <div className="border-t border-border first:border-t-0">
      <div className="flex items-center gap-2 py-2">
        <Checkbox
          checked={bulkCheckedState(state)}
          disabled={!capable}
          onCheckedChange={(checked) => onBotChecked(group, checked === true)}
          aria-label={bot.name}
        />
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={expanded}
          className="flex w-44 shrink-0 items-center gap-1 text-left text-sm font-medium"
        >
          {expanded ? (
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate">{bot.name}</span>
        </button>
        <div className="min-w-0 flex-1">
          <BotAgentLaunchPicker
            model={menu.model}
            choices={menu.choices}
            value={{ agent: bot.agent, launch: bot.launch, permissionMode: bot.permissionMode }}
            worktreeId={worktreeId}
            defaultModelHint={defaultModelHint}
            withPermission={false}
            variant="switcher"
            disabled={!capable}
            onChange={(setup) =>
              void saveBotSetup(bot, setup, confirmAgentSwitch).then(() => tree.retry())
            }
          />
        </div>
        <span className="w-44 shrink-0 text-right text-xs text-muted-foreground">
          {!capable
            ? t('bots.bulkModel.hostUnsupported', 'Not supported on this host')
            : t('bots.bulkModel.chatsSummary', '{{count}} chats ({{custom}} custom)', {
                count: chats.length,
                custom: customCount
              })}
        </span>
      </div>
      {expanded
        ? chats.map((chat) => (
            <ChatBulkRow
              key={chat.chatId}
              bot={bot}
              chat={chat}
              checked={selection.chats[botKey]?.has(chat.chatId) === true}
              disabled={!capable}
              onCheckedChange={(checked) => onChatChecked(group, chat.chatId, checked)}
              onChanged={() => tree.retry()}
            />
          ))
        : null}
    </div>
  )
}

export default BotBulkModelSettingsDialog
