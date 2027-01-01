// A scheduled self-run's own agent and launch, for a job (Tidy-up, Look around) the owner wants on
// a different provider or model than the bot itself. Absent fields mean "the bot's own".
import type { Bot, BotAgent } from '../bot-types'
import type { BotLaunch } from './chats/bot-launch'
import { BOT_AGENTS, type BuiltInBotAgent } from './core/bot-agents'

export type BotRunOverride = {
  agent?: BotAgent
  launch?: BotLaunch
}

/** Reads a stored override's agent: a value no bot can run as is no override at all. */
export function runOverrideAgent(value: string | undefined): BuiltInBotAgent | undefined {
  return BOT_AGENTS.find((entry) => entry === value)
}

/** The bot a self-run starts on: the bot itself when the override names nothing different; with
 *  another agent, that agent and its own launch (a launch belongs to its agent, so the bot's
 *  never rides along); with only a launch, the bot's agent on that launch. An override naming
 *  the bot's own agent and no launch names nothing different, so the bot itself runs. The copy
 *  keeps every other field, so id-keyed home, memory and acts-for derivations are the bot's own. */
export function botWithRunOverride(bot: Bot, override: BotRunOverride): Bot {
  if (override.agent === undefined && override.launch === undefined) {
    return bot
  }
  if (override.agent === bot.agent && override.launch === undefined) {
    return bot
  }
  const agent = override.agent ?? bot.agent
  const launch = override.agent ? override.launch : (override.launch ?? bot.launch)
  if (agent === bot.agent && launch === bot.launch) {
    return bot
  }
  return { ...bot, agent, launch }
}
