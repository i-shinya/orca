// The per-bot unanswered-question reminder switch: off leaves every other turn note untouched,
// and the person-turn count pauses while off, then resumes where it stopped.
import { expect, it, onTestFinished } from 'vitest'
import { OWNER_ACTS_FOR } from '../../shared/bots/access/bot-acts-for'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { botMessageBody } from './runs/bot-run-message-body'
import { createBotTurnAudience } from './turns/bot-turn-audience'
import { createBotTurnContext } from './turns/bot-turn-context'
import { createBotTurnNotes } from './turns/bot-turn-notes'
import { HELD_BOT_RULES, TAKEN } from './turns/bot-turn-rules.test-fixture'
import { BOT_WORK_CHOICE_DEFAULTS } from '#shared/bots/settings/bot-work-choices'
import { botWorkChoiceTexts } from '#shared/bots/settings/bot-work-choice-texts'
import { BOT_ORCA_CLI } from './turns/bot-orca-cli-command'

const BOT_UNANSWERED_QUESTION_NOTE =
  botWorkChoiceTexts(BOT_WORK_CHOICE_DEFAULTS).questions.unanswered(BOT_ORCA_CLI)

const SESSION = 'home'
const BOT = 'scout'
const reply = botMessageBody('ship it')

function makeTurnContext() {
  const db = new OrchestrationDb(':memory:')
  onTestFinished(() => db.close())
  db.botConversationActsFor.recordBotConversationActsFor(SESSION, {
    actsFor: [...OWNER_ACTS_FOR]
  })
  let reminder: boolean | undefined
  const notes = createBotTurnNotes({
    audience: createBotTurnAudience({
      parts: {
        orchestration: {
          getOrchestrationDb: () => db,
          getExistingOrchestrationDb: () => db
        },
        commands: {
          automations: {
            listRuns: () => [],
            show: () => {
              throw new Error('none')
            }
          }
        }
      },
      lookAround: { botOfLook: () => null, botOfTidyUp: () => null }
    }),
    agent: () => 'claude',
    recentChats: async () => null,
    activeWork: async () => ({
      text: '',
      key: 'needs-you-1',
      needsYou: [{ number: 7, key: 'event-1', chatId: SESSION, line: '#7 "Which release?"' }]
    }),
    choices: () => BOT_WORK_CHOICE_DEFAULTS,
    bot: () => ({ shares: [], unansweredQuestionReminder: reminder }),
    routeIdleItems: () => (chatId) => chatId
  })
  const context = createBotTurnContext(
    { readText: async () => null, replaceText: async () => false, writeText: async () => false },
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    notes.turnNote
  )
  context.launched(SESSION, BOT, BOT, { soul: null, memory: null }, true, HELD_BOT_RULES, false)
  context.linkedSkillsLaunched(SESSION, 'Updated project skills', false)
  return {
    context,
    setReminder: (value: boolean | undefined) => {
      reminder = value
    }
  }
}

type Route = 'plan' | 'launchUpdate'

async function runSequence(
  route: Route,
  values: readonly (boolean | undefined)[]
): Promise<string[]> {
  const { context, setReminder } = makeTurnContext()
  const texts: string[] = []
  for (const value of values) {
    setReminder(value)
    const result = await context[route]?.(SESSION, reply)
    texts.push(result?.text ?? '')
    result?.given(TAKEN)
  }
  return texts
}

/** The unset text with the reminder note and its `\n\n` separator removed. */
const withoutReminder = (text: string): string =>
  text
    .split('\n\n')
    .filter((part) => part !== BOT_UNANSWERED_QUESTION_NOTE)
    .join('\n\n')

it.each([
  { route: 'plan', label: 'unset', value: undefined },
  { route: 'plan', label: 'true', value: true },
  { route: 'plan', label: 'false', value: false },
  { route: 'launchUpdate', label: 'unset', value: undefined },
  { route: 'launchUpdate', label: 'true', value: true },
  { route: 'launchUpdate', label: 'false', value: false }
] as const)(
  '$route $label: only the fifth turn gets the reminder, and off changes nothing else',
  async ({ route, value }) => {
    const texts = await runSequence(route, Array<boolean | undefined>(6).fill(value))
    texts.forEach((text, index) => {
      const occurrences = text.split(BOT_UNANSWERED_QUESTION_NOTE).length - 1
      expect(occurrences).toBe(value === false ? 0 : index === 4 ? 1 : 0)
    })
    if (value === false) {
      const unsetTexts = await runSequence(route, Array(6).fill(undefined))
      texts.forEach((text, index) => {
        expect(text).toBe(withoutReminder(unsetTexts[index] ?? ''))
      })
      expect(texts[0]).toContain('your items in Needs you from this chat')
    }
  }
)

it('takes effect mid-chat as turns are planned, and the count pauses while off', async () => {
  const { context, setReminder } = makeTurnContext()
  const one = async (value: boolean | undefined): Promise<string> => {
    setReminder(value)
    const result = await context.plan(SESSION, reply)
    const text = result?.text ?? ''
    result?.given(TAKEN)
    return text
  }
  for (let i = 0; i < 4; i += 1) {
    expect(await one(undefined)).not.toContain(BOT_UNANSWERED_QUESTION_NOTE)
  }
  for (let i = 0; i < 2; i += 1) {
    expect(await one(false)).not.toContain(BOT_UNANSWERED_QUESTION_NOTE)
  }
  expect(await one(true)).toContain(BOT_UNANSWERED_QUESTION_NOTE)
  expect(await one(true)).not.toContain(BOT_UNANSWERED_QUESTION_NOTE)
})
