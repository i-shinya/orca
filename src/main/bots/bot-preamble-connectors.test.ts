// Fork patch 1: a bot's preamble carries only the connector sections its own record sets.
import { describe, expect, it } from 'vitest'
import { botRulesBlock, botRulesSections } from './turns/bot-preamble'
import {
  ALL_BOT_PREAMBLE_CONNECTORS,
  botPreambleConnectors,
  type BotPreambleConnectors
} from './bot-preamble-connectors'
import { createBotTurnContext } from './turns/bot-turn-context'

const NONE: BotPreambleConnectors = { slack: false, linear: false, github: false, google: false }
const only = (key: keyof BotPreambleConnectors): BotPreambleConnectors => ({
  ...NONE,
  [key]: true
})

const PR_OWNERSHIP =
  "whoever opens a PR owns it until ready to merge, unless SOUL.md ends the worker's task earlier (e.g. worker_done once the PR is open); put that one stopping point in the worker spec. Nothing wakes you about a PR without a wait."

// Upstream literal strings (as of v1.4.329): the ALL rendering of the split pieces must keep them character for character.
const UPSTREAM_B2 =
  "- Everything else is work, done as your owner with the service's own tool, also on the issue or pull request that woke you: GitHub with `gh` (`issue|pr view|checks|diff|edit|comment|review`: labels, assignees, PRs, comments elsewhere), Linear with `orca linear` (`issue|search|list-issues|comment add|status set|assignee set|label add|create`; `- [ ]`/`- [x]` checklists set a Linear session's plan)."
const UPSTREAM_PR_RULE =
  "- PRs & `watch-pr`: whoever opens a PR owns it until ready to merge, unless SOUL.md ends the worker's task earlier (e.g. worker_done once the PR is open); put that one stopping point in the worker spec. Nothing wakes you about a PR without a wait. Watch one yourself only when asked or after its worker finishes: open guide `automations` first for the steps and the prompt, then use `orca automations watch-pr <owner/repo#n> --bot <you>`."

describe('botPreambleConnectors', () => {
  it('reads the record alone: link arrays, the github link and the google flag', () => {
    const base = { slack: null, linear: null, github: null }
    expect(botPreambleConnectors(base)).toEqual(NONE)
    expect(botPreambleConnectors({ ...base, slackApps: [{}] as never })).toEqual(only('slack'))
    expect(botPreambleConnectors({ ...base, slack: {} as never })).toEqual(only('slack'))
    expect(botPreambleConnectors({ ...base, linearWorkspaces: [{}] as never })).toEqual(
      only('linear')
    )
    expect(botPreambleConnectors({ ...base, github: {} as never })).toEqual(only('github'))
    expect(botPreambleConnectors({ ...base, google: true })).toEqual(only('google'))
    expect(botPreambleConnectors({ ...base, google: false })).toEqual(NONE)
    // A fixture without the connector fields at all reads as unset.
    expect(botPreambleConnectors({})).toEqual(NONE)
  })
})

describe('connector sections in identity, rules and guides', () => {
  it('leaves every connector section out for a bot with none, and keeps the rest resident', () => {
    const { identity, rules, guides } = botRulesSections('claude', NONE)
    for (const marker of [
      'Slack: `orca slack`',
      'GitHub with `gh`',
      'Linear with `orca linear`',
      'Everything else is work'
    ]) {
      expect(identity).not.toContain(marker)
    }
    expect(rules).not.toContain('Watch one yourself only when asked')
    expect(rules).not.toContain('watch-pr <owner/repo#n>')
    expect(rules).not.toContain('Leave a Slack thread')
    expect(guides).not.toContain('`slack` —')
    expect(guides).not.toContain('`google` —')
    // The PR ownership principle stays for every bot; workers open PRs with the host's gh.
    expect(rules).toContain(`PRs & \`watch-pr\`: ${PR_OWNERSHIP}`)
    // Resident text stays: woken-place identity, the connectors offer, MCP servers, Memory, Items,
    // and the guides' final line whole (google-setup is read by bots google is not set up for).
    expect(identity).toContain('you speak as yourself, the bot')
    expect(identity).toContain('bot connectors --offer')
    expect(identity).toContain('MCP servers')
    expect(rules).toContain('Memory & home')
    expect(rules).toContain('bot item add')
    expect(guides).toContain('`google-setup` · `composio` · `bot-import`')
  })

  it('keeps only the set connector’s sections', () => {
    const github = botRulesSections('claude', only('github'))
    expect(github.identity).toContain('GitHub with `gh`')
    expect(github.identity).not.toContain('Linear with `orca linear`')
    expect(github.identity).not.toContain('Slack: `orca slack`')
    expect(github.rules).toContain('Watch one yourself only when asked')
    expect(github.rules).toContain('watch-pr <owner/repo#n>')
    expect(github.rules).not.toContain('Leave a Slack thread')
    expect(github.guides).not.toContain('`slack` —')

    const slack = botRulesSections('claude', only('slack'))
    expect(slack.identity).toContain('Slack: `orca slack`')
    expect(slack.identity).not.toContain('Everything else is work')
    expect(slack.rules).toContain('Leave a Slack thread')
    expect(slack.rules).toContain(PR_OWNERSHIP)
    expect(slack.rules).not.toContain('Watch one yourself only when asked')
    expect(slack.guides).toContain('`slack` —')
    expect(slack.guides).not.toContain('`google` —')

    const linear = botRulesSections('claude', only('linear'))
    expect(linear.identity).toContain('Linear with `orca linear`')
    expect(linear.identity).not.toContain('GitHub with `gh`')

    const google = botRulesSections('claude', only('google'))
    expect(google.guides).toContain('`google` —')
    expect(google.guides).toContain('`google-setup`')
    expect(google.guides).not.toContain('`slack` —')
  })

  it('renders every section when no connectors are passed, as before', () => {
    const sections = botRulesSections('claude')
    expect(sections).toBe(botRulesSections('claude', ALL_BOT_PREAMBLE_CONNECTORS))
    expect(sections.identity).toContain('GitHub with `gh`')
    expect(sections.rules).toContain('watch-pr <owner/repo#n>')
  })

  it('keeps the ALL rendering of the split pieces character-identical to v1.4.329', () => {
    const { identity, rules } = botRulesSections('claude', ALL_BOT_PREAMBLE_CONNECTORS)
    expect(identity.split('\n')).toContain(UPSTREAM_B2)
    expect(rules.split('\n')).toContain(UPSTREAM_PR_RULE)
    expect(botRulesBlock('claude')).toBe(botRulesSections('claude').block)
  })
})

describe('connectors flipping mid-session', () => {
  it('sends a rules update with the newly gated block on the next turn', async () => {
    const memFs = {
      readText: async () => null,
      replaceText: async () => true,
      writeText: async () => true
    }
    let connectors: BotPreambleConnectors = NONE
    const turnContext = createBotTurnContext(
      memFs,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      () => connectors
    )
    turnContext.launched(
      'sess-1',
      'b1',
      '/tmp/bot-home',
      { soul: null, memory: null },
      true,
      {
        block: botRulesBlock('claude', NONE),
        agent: 'claude',
        connectors: NONE,
        name: 'OpsBot',
        delivered: true,
        recorded: null,
        rebuilt: false
      },
      false
    )
    const keyOff = turnContext.launchedInstructions?.('sess-1')?.key
    expect(keyOff).toBeTruthy()
    const msg = {
      kind: 'message' as const,
      role: 'user' as const,
      blocks: [{ type: 'text' as const, text: 'hi' }]
    }
    expect(await turnContext.plan('sess-1', msg, keyOff)).toBeNull()

    connectors = only('github')
    const onTurn = await turnContext.plan('sess-1', msg, keyOff)
    expect(onTurn?.text).toContain('[Orca rules update:')
    expect(onTurn?.text).toContain('Watch one yourself only when asked')
    expect(onTurn?.text).toContain('watch-pr <owner/repo#n>')
    expect(onTurn?.instructionsKey).toBeTruthy()
    expect(onTurn?.instructionsKey).not.toBe(keyOff)
    onTurn?.given({ instructionsRecorded: true })

    connectors = NONE
    const backOffTurn = await turnContext.plan('sess-1', msg, onTurn?.instructionsKey)
    expect(backOffTurn?.text).toContain('[Orca rules update:')
    expect(backOffTurn?.text).not.toContain('Watch one yourself only when asked')
    expect(backOffTurn?.instructionsKey).toBe(keyOff)
  })
})
