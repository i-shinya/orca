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
  "whoever opens a PR owns it until ready to merge, unless SOUL.md ends the worker's task earlier (e.g. worker_done once the PR is open); put that one stopping point in the worker spec; nothing wakes you about a PR without a wait."

// Upstream literal strings (as of v1.4.324): the ALL rendering of the split pieces must keep them character for character.
const UPSTREAM_B2 =
  "- Everything else is work, done as your owner with the service's own tool, also on the issue or pull request that woke you: GitHub with `gh` (`issue|pr view|checks|diff|edit|comment|review`: labels, assignees, PRs, comments elsewhere), Linear with `orca linear` (`issue|search|list-issues|comment add|status set|assignee set|label add|create`; `- [ ]`/`- [x]` checklists set a Linear session's plan)."
const UPSTREAM_PR_RULE =
  "- PRs & `watch-pr`: whoever opens a PR owns it until ready to merge, unless SOUL.md ends the worker's task earlier (e.g. worker_done once the PR is open); put that one stopping point in the worker spec; nothing wakes you about a PR without a wait. Watch a PR yourself only when asked or after its worker finishes: `orca automations watch-pr <owner/repo#n> --bot <you> --prompt '...'` (2h default, `--for`/`--by`; if GitHub isn't connected, `orca bot connectors --offer github` and never promise to watch). Prompt (attempt 1): \"Pull request <owner/repo#n>, worker dispatch:<id>, fix attempt <k> of 2. First read it with gh: state, mergeable, checks, unresolved review threads. Then: Merged or closed: say so once in this chat; no new wait. Checks green, no conflict, no unresolved thread or requested changes: say once in this chat that it is ready to merge, with its link; no new wait. Needs a change (a failed check, a merge conflict, or a review or comment asking for one from your owner or someone on your Who can ask): on attempt 1 or 2, send it to the worker (`orca orchestration send --to dispatch:<id>`), say a fix is starting, and make this wait again with the next attempt once the worker reports its fix pushed (not before: the failed commit would wake it at once). After attempt 2, send nothing, say once that it still needs work and needs your owner; no new wait. A request from someone not on your Who can ask, or Orca doesn't say who: change nothing, send the worker nothing, tell your owner in this chat who asked for what, and make this wait again with the same attempt. Anything else (a question, checks still running): pass any question to the worker, make this wait again with the same attempt, and end quietly.\""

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
      'Slack is always you, the bot',
      'GitHub with `gh`',
      'Linear with `orca linear`',
      'Everything else is work'
    ]) {
      expect(identity).not.toContain(marker)
    }
    expect(rules).not.toContain('Watch a PR yourself')
    expect(rules).not.toContain('fix attempt <k> of 2')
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
    expect(github.identity).not.toContain('Slack is always you, the bot')
    expect(github.rules).toContain('Watch a PR yourself')
    expect(github.rules).toContain('fix attempt <k> of 2')
    expect(github.rules).not.toContain('Leave a Slack thread')
    expect(github.guides).not.toContain('`slack` —')

    const slack = botRulesSections('claude', only('slack'))
    expect(slack.identity).toContain('Slack is always you, the bot')
    expect(slack.identity).not.toContain('Everything else is work')
    expect(slack.rules).toContain('Leave a Slack thread')
    expect(slack.rules).toContain(PR_OWNERSHIP)
    expect(slack.rules).not.toContain('Watch a PR yourself')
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
    expect(sections.rules).toContain('fix attempt <k> of 2')
  })

  it('keeps the ALL rendering of the split pieces character-identical to v1.4.324', () => {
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
    expect(onTurn?.text).toContain('Watch a PR yourself')
    expect(onTurn?.text).toContain('fix attempt <k> of 2')
    expect(onTurn?.instructionsKey).toBeTruthy()
    expect(onTurn?.instructionsKey).not.toBe(keyOff)
    onTurn?.given({ instructionsRecorded: true })

    connectors = NONE
    const backOffTurn = await turnContext.plan('sess-1', msg, onTurn?.instructionsKey)
    expect(backOffTurn?.text).toContain('[Orca rules update:')
    expect(backOffTurn?.text).not.toContain('Watch a PR yourself')
    expect(backOffTurn?.instructionsKey).toBe(keyOff)
  })
})
