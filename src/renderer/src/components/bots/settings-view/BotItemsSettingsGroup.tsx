// Bot settings: the Items group — how long an untouched item waits before it moves to Stale, and
// the unanswered-question reminder switch.
import { Hourglass, MessageCircleQuestion } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { Switch } from '@/components/ui/switch'
import {
  BOT_ITEMS_STALE_CHOICES as CHOICES,
  type Bot,
  type BotItemsStale
} from '../../../../../shared/bot-types'
import { BOT_ITEM_DEFAULT_STALE_DAYS } from '../../../../../shared/bots/items/bot-items'
import type { BotUpdateParams } from '../../../../../shared/rpc-contract/bots-params'
import { SettingsInsetRow } from './BotSettingsRows'
import { useBotHostHas } from '@/lib/bot-host-status'
import { BOTS_UNANSWERED_QUESTION_REMINDER_RUNTIME_CAPABILITY } from '../../../../../shared/bot-runtime-capabilities'

export function BotItemsSettingsGroup({
  bot,
  update
}: {
  bot: Bot
  update: (updates: BotUpdateParams['updates']) => Promise<Bot | null>
}): React.JSX.Element {
  return (
    <>
      <BotItemsStaleRow bot={bot} update={update} />
      <BotUnansweredQuestionReminderRow bot={bot} update={update} />
    </>
  )
}

function BotUnansweredQuestionReminderRow({
  bot,
  update
}: {
  bot: Bot
  update: (updates: BotUpdateParams['updates']) => Promise<Bot | null>
}): React.JSX.Element {
  const t = useTranslate()
  const supportsReminder = useBotHostHas(
    bot.hostId,
    BOTS_UNANSWERED_QUESTION_REMINDER_RUNTIME_CAPABILITY
  )
  const title = t(
    'bots.settingsView.unansweredQuestionReminder.title',
    'Unanswered question reminder'
  )
  return (
    <SettingsInsetRow
      icon={<MessageCircleQuestion />}
      title={title}
      detail={t(
        'bots.settingsView.unansweredQuestionReminder.detail',
        'Every fifth of your turns in its chat, Orca adds a note telling the bot to put a question you left unanswered on a Needs you item.'
      )}
      wrapDetail
      end={
        <Switch
          size="compact"
          disabled={!supportsReminder}
          checked={bot.unansweredQuestionReminder !== false}
          onCheckedChange={(checked) => {
            void update({ unansweredQuestionReminder: checked })
          }}
          aria-label={title}
        />
      }
    />
  )
}

function BotItemsStaleRow({
  bot,
  update
}: {
  bot: Bot
  update: (updates: BotUpdateParams['updates']) => Promise<Bot | null>
}): React.JSX.Element {
  const t = useTranslate()
  const value = bot.itemsStale ?? BOT_ITEM_DEFAULT_STALE_DAYS
  const choiceLabel = t('bots.settingsView.itemsStale.title', 'Mark items stale after')
  const label = (choice: BotItemsStale): string =>
    choice === 'never'
      ? t('bots.settingsView.itemsStale.never', 'Never')
      : t('bots.settingsView.itemsStale.days', '{{days}} days', { days: choice })
  return (
    <SettingsInsetRow
      icon={<Hourglass />}
      title={choiceLabel}
      wrapEnd="select"
      end={
        <Select
          value={String(value)}
          onValueChange={(next) => {
            const choice = CHOICES.find((entry) => String(entry) === next)
            if (choice !== undefined) {
              void update({ itemsStale: choice })
            }
          }}
        >
          <SelectTrigger size="xs" aria-label={choiceLabel}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CHOICES.map((choice) => (
              <SelectItem key={choice} value={String(choice)}>
                {label(choice)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    />
  )
}
