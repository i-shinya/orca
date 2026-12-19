// Orca's Tools and Rules a running bot chat should have, with the bot's name, against what its
// provider context holds. The block is the host's own: a newer build's reaches a chat on its first
// turn under that build, and a rename on the next turn of each chat.

import type { BotAgent } from '../../../shared/bot-types'
import {
  formatBotRulesText,
  formatBotRulesUpdate
} from '../../../shared/bots/turns/bot-rules-update-text'
import {
  botConnectedChatApps,
  type ChatAppSource
} from '../../../shared/connectors/chat-app-registry'
import type { StructuredAgentSessionTurnContextPlan } from '../../native-chat/agent-session-wire/structured-agent-session-turn-context'
import { botTurnFingerprint as fingerprint } from '../soul-memory/bot-turn-memory-update'
import { botRulesBlock, type BotRulesOwner } from './bot-preamble'
import {
  ALL_BOT_PREAMBLE_CONNECTORS,
  botPreambleConnectors,
  type BotPreambleConnectors
} from '../bot-preamble-connectors'

// Bumped when stored keys stop vouching for contexts; v2: resumed Claude kept its first prompt.
const KEY_VERSION = 'v2'

/** The key a session's receipt stores for what an update sends. */
export const botRulesKey = (rules: { block: string; name: string }): string =>
  fingerprint(`${KEY_VERSION}\n${formatBotRulesText(rules)}`)

/** What a launch knows of the block. */
export type BotLaunchedRules = {
  /** The Tools and Rules this host renders for the session's agent. */
  block: string
  /** Session provider so dynamic host-setting and per-bot chat app rules refresh on later turns. */
  agent?: BotAgent
  /** The bot record's connectors at launch, so its gated block re-derives the same way. */
  connectors?: BotPreambleConnectors
  /** The bot's name the launch prompt states. */
  name: string
  /** The session's resolved Orca CLI command, kept across rules updates. */
  cliCommand?: string
  /** Whether the launch gave the agent `block` (a fresh context, or one that rebuilds its prompt). */
  delivered: boolean
  /** The session's receipt: the key its context was confirmed to hold; null: unknown. */
  recorded: string | null
  /** Whether the agent rebuilds its prompt on every start, resumed or not. */
  rebuilt: boolean
}

export type BotTurnRules = {
  block: string
  agent?: BotAgent
  connectors?: BotPreambleConnectors
  /** The bot's name as of the latest turn, or the launch's. */
  name: string
  cliCommand?: string
  /** The key the agent holds, as far as Orca knows; null: unknown, so the next turn sends it. */
  held: string | null
  /** The session's receipt as this host last knew it. */
  recorded: string | null
  rebuilt: boolean
}

export function botLaunchedTurnRules(launch: BotLaunchedRules): BotTurnRules {
  const { block, agent, connectors, name, cliCommand, delivered, recorded, rebuilt } = launch
  return {
    block,
    ...(agent ? { agent } : {}),
    ...(connectors ? { connectors } : {}),
    name,
    ...(cliCommand ? { cliCommand } : {}),
    held: delivered ? botRulesKey(launch) : recorded,
    recorded,
    rebuilt
  }
}

/** What a confirmed open records: the key, and whether any context it opens was given it. */
export function botLaunchedInstructions(rules: BotTurnRules): { key: string; rebuilt: boolean } {
  return { key: botRulesKey(rules), rebuilt: rules.rebuilt }
}

/** A running chat's connectors re-derived: the record's now, else the launch's, else all. */
function deriveBotConnectors(
  rules: { connectors?: BotPreambleConnectors },
  botId: string,
  currentConnectors: ((botId: string) => BotPreambleConnectors | null) | undefined,
  bot: BotRulesOwner | null
): BotPreambleConnectors {
  return (
    currentConnectors?.(botId) ??
    (bot ? botPreambleConnectors(bot) : null) ??
    rules.connectors ??
    ALL_BOT_PREAMBLE_CONNECTORS
  )
}

/** The turn context's live source: the fork's connectors callback or upstream's chat-app source. */
export type BotTurnLiveSource =
  | ((botId: string) => BotPreambleConnectors | null)
  | ((botId: string, agent: BotAgent) => readonly ChatAppSource[] | null)

/** One live source slot shared by the fork's connectors callback and upstream's chat-app source:
 *  an array result reads as chat apps, a connectors object as the connector gate. */
export function resolvedBotTurnRulesFromLive(
  orcaRules: BotTurnRules,
  botId: string,
  bot: BotRulesOwner | null,
  currentBotLive: BotTurnLiveSource | undefined,
  currentBotChatApps?: (botId: string, agent: BotAgent) => readonly ChatAppSource[] | null
): BotTurnRules {
  const chatApps = (id: string, agent: BotAgent): readonly ChatAppSource[] | null => {
    const live = currentBotLive?.(id, agent)
    return Array.isArray(live) ? live : currentBotChatApps ? currentBotChatApps(id, agent) : null
  }
  const connectors = (id: string): BotPreambleConnectors | null => {
    const live = currentBotLive?.(id, 'claude')
    return live && !Array.isArray(live) ? (live as BotPreambleConnectors) : null
  }
  return resolvedBotTurnRules(
    orcaRules,
    botId,
    bot,
    currentBotLive || currentBotChatApps ? chatApps : undefined,
    currentBotLive ? connectors : undefined
  )
}

/** Refreshes a running chat's rules block and name from live bot and chat-app state.
 *  Fork patch 1 integrated here (no second mechanism): when a connectors source is supplied, the
 *  block re-derives through the connector gate; otherwise upstream's chat-app re-derivation runs. */
export function resolvedBotTurnRules(
  orcaRules: BotTurnRules,
  botId: string,
  bot: BotRulesOwner | null,
  currentBotChatApps?: (botId: string, agent: BotAgent) => readonly ChatAppSource[] | null,
  currentBotConnectors?: (botId: string) => BotPreambleConnectors | null
): BotTurnRules {
  const { agent, block, name, cliCommand } = orcaRules
  const nextChatApps = currentBotChatApps && agent ? currentBotChatApps(botId, agent) : null
  const gated = currentBotConnectors ? currentBotConnectors(botId) !== null : false
  const effectiveConnectors = gated
    ? deriveBotConnectors(orcaRules, botId, currentBotConnectors, bot)
    : undefined
  const nextBlock =
    agent && (nextChatApps !== null || bot !== null || gated)
      ? botRulesBlock(
          agent,
          bot,
          nextChatApps ?? (bot ? botConnectedChatApps(bot) : undefined),
          effectiveConnectors,
          cliCommand
        )
      : block
  return {
    ...orcaRules,
    block: nextBlock,
    name: bot?.name ?? name,
    ...(effectiveConnectors ? { connectors: effectiveConnectors } : {})
  }
}

/** `plan` with the block put first when the agent may not hold it, or only its receipt owed when the
 *  launch gave it. At least once: only a written receipt moves `held`, so an unwritten one (a crash,
 *  a takeover) sends the block again. */
export function withBotRulesUpdate(
  known: BotTurnRules,
  /** The record's receipt now; when it moved from what this host knew (a rewind dropped it, an
   *  open set it), it is what the agent's context holds. */
  held: string | null | undefined,
  plan: StructuredAgentSessionTurnContextPlan | null,
  keep: (rules: BotTurnRules, sent?: boolean) => void
): StructuredAgentSessionTurnContextPlan | null {
  const moved = held !== undefined && held !== known.recorded
  const rules = moved ? { ...known, held, recorded: held } : known
  if (moved) {
    keep(rules)
  }
  const key = botRulesKey(rules)
  const send = rules.held !== key
  if (!send && rules.recorded === key) {
    return plan
  }
  const withRules = (text?: string) =>
    [send ? formatBotRulesUpdate(rules) : null, text].filter(Boolean).join('\n\n')
  return {
    ...plan,
    text: withRules(plan?.text),
    ...(plan?.standing
      ? { standing: { ...plan.standing, rest: withRules(plan.standing.rest) } }
      : {}),
    instructionsKey: key,
    given: (receipt) => {
      plan?.given(receipt)
      if (receipt.instructionsRecorded) {
        keep({ ...rules, held: key, recorded: key }, send)
      }
    }
  }
}
