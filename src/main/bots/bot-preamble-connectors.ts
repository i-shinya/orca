// Which connector sections a bot's prompt carries, decided by its own record alone.
import { botLinearWorkspaces, botSlackApps, type Bot } from '../../shared/bot-types'

/** A section is in only when its connector is set on the bot. */
export type BotPreambleConnectors = Readonly<{
  slack: boolean
  linear: boolean
  github: boolean
  google: boolean
}>

/** Every section in: what a caller with no bot record (an eval) renders, as before. */
export const ALL_BOT_PREAMBLE_CONNECTORS: BotPreambleConnectors = Object.freeze({
  slack: true,
  linear: true,
  github: true,
  google: true
})

/** Which sections a bot's own record calls for; the record alone decides. */
export function botPreambleConnectors(
  bot: Pick<Bot, 'slack' | 'slackApps' | 'linear' | 'linearWorkspaces' | 'github' | 'google'>
): BotPreambleConnectors {
  return {
    slack: botSlackApps(bot).length > 0,
    linear: botLinearWorkspaces(bot).length > 0,
    github: bot.github != null,
    google: bot.google === true
  }
}
