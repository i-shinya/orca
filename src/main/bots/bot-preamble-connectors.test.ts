// Fork patch 1: a bot's Tools and Rules carry only the connector sections its own record sets.
import { describe, expect, it } from 'vitest'
import { botRulesSections } from './bot-preamble'
import {
  ALL_BOT_PREAMBLE_CONNECTORS,
  botPreambleConnectors,
  type BotPreambleConnectors
} from './bot-preamble-connectors'

const NONE: BotPreambleConnectors = { slack: false, linear: false, github: false, google: false }
const only = (key: keyof BotPreambleConnectors): BotPreambleConnectors => ({
  ...NONE,
  [key]: true
})

const GITHUB_TOOLS = 'gh issue view'
const LINEAR_TOOLS = 'linear issue <ID>'
const SLACK_TOOLS = 'Slack somewhere other than where you were woken'
const SLACK_CARD_TOOLS = 'slack-cards'
const SLACK_LEAVE_TOOLS = '--leave-thread'
const GOOGLE_TOOLS = 'google-setup'
// Fork patch 2: the PR procedure lives in the bots reference; the Rules carry its trigger lines.
const PR_RULES = ['Whoever opens a pull request owns it', "'Pull requests' section"]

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
  })
})

describe('connector sections in Tools and Rules', () => {
  it('leaves every connector section out for a bot with none, and keeps the rest', () => {
    const { tools, rules } = botRulesSections('claude', NONE)
    for (const marker of [
      GITHUB_TOOLS,
      LINEAR_TOOLS,
      SLACK_TOOLS,
      SLACK_CARD_TOOLS,
      SLACK_LEAVE_TOOLS,
      GOOGLE_TOOLS
    ]) {
      expect(tools).not.toContain(marker)
    }
    for (const marker of PR_RULES) {
      expect(rules).not.toContain(marker)
    }
    // Connector-free sections stay, Composio included: it has no record field, so it is not gated.
    expect(tools).toContain('bot reply --text')
    expect(tools).toContain('reference composio')
    expect(tools).toContain('bot connectors')
    expect(rules).toContain('Keep MEMORY.md current')
  })

  it('keeps only the set connector’s sections', () => {
    const slack = botRulesSections('claude', only('slack'))
    expect(slack.tools).toContain(SLACK_TOOLS)
    expect(slack.tools).toContain(SLACK_CARD_TOOLS)
    expect(slack.tools).toContain(SLACK_LEAVE_TOOLS)
    expect(slack.tools).not.toContain(GITHUB_TOOLS)
    expect(slack.tools).not.toContain(LINEAR_TOOLS)
    expect(slack.tools).not.toContain(GOOGLE_TOOLS)
    for (const marker of PR_RULES) {
      expect(slack.rules).not.toContain(marker)
    }

    const github = botRulesSections('claude', only('github'))
    expect(github.tools).toContain(GITHUB_TOOLS)
    expect(github.tools).not.toContain(SLACK_TOOLS)
    for (const marker of PR_RULES) {
      expect(github.rules).toContain(marker)
    }
    // Only GitHub gates Rules, so a GitHub-only bot's Rules are the full Rules.
    expect(github.rules).toBe(botRulesSections('claude', ALL_BOT_PREAMBLE_CONNECTORS).rules)
  })

  it('renders every section when no connectors are passed, as before', () => {
    const sections = botRulesSections('claude')
    expect(sections).toBe(botRulesSections('claude', ALL_BOT_PREAMBLE_CONNECTORS))
    expect(sections.tools).toContain(GITHUB_TOOLS)
    expect(sections.tools).toContain(SLACK_TOOLS)
    for (const marker of PR_RULES) {
      expect(sections.rules).toContain(marker)
    }
  })
})
