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

/** The pull-request Rules, carried only when GitHub is among the connectors. The procedure
 *  itself lives in the bots reference's 'Pull requests' section; these lines point to it. */
export function botGithubRules(cli: string): string[] {
  return [
    '- Whoever opens a pull request owns it until it is ready to merge (checks green, review asks answered). Normally that is the worker: say so in its spec. Nothing wakes you about a pull request unless you made a wait for it.',
    `- Watching a pull request yourself (its wait and the signed-off prompt for it), stopping a watch, and waiting on one GitHub Actions run: the bots reference's 'Pull requests' section has the full procedure; read it before making a PR wait or an Actions wait (\`${cli} skills get orca-cli --reference bots\`).`
  ]
}
