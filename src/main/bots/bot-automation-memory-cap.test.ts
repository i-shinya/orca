import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  getAppEnvironment,
  setAppEnvironment,
  type AppEnvironment
} from '../../shared/app-lifecycle/app-environment'
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import type { StructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-host'
import { setStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { initDataPath } from '../persistence/loading-store/user-data-path'
import { botHomeFolder, localBotHomeFilesystem } from './workspaces/bot-home'
import { BOT_MEMORY_AUTOMATION_LINE_CAP } from './bot-memory-delivery'
import { createBotMemoryRecord } from './soul-memory/bot-memory-record'
import { botSessionPreamble, buildBotPreamble } from './turns/bot-preamble'
import { botSessionInstructions } from './chats/bot-session-instructions'
import { botStructuredSessionWiring } from './chats/bot-structured-session-wiring'
import type { BotTurnContext } from './turns/bot-turn-context'
import { NO_BOT_CHAT_JOURNAL } from './turns/bot-turn-rows'
import { BOT_WORK_CHOICE_DEFAULTS } from '#shared/bots/settings/bot-work-choices'
import { makeTestBot } from './core/bot.test-fixture'

const MEMORY = Array.from({ length: 60 }, (_, i) => `- fact ${i + 1}`).join('\n')
const OMITTED_NOTE = '(20 more lines in MEMORY.md not loaded)'

const expectLight = (instructions: string | null) => {
  expect(instructions).toContain('- fact 40')
  expect(instructions).not.toContain('- fact 41')
  expect(instructions).toContain(OMITTED_NOTE)
}
const expectFull = (instructions: string | null) => {
  expect(instructions).toContain('- fact 60')
  expect(instructions).not.toContain(OMITTED_NOTE)
}

describe('automation memory cap in the preamble build', () => {
  it('caps MEMORY.md only when a cap is passed; the default rendering is unchanged', () => {
    const input = { name: 'Scout', agent: 'claude' as const, soul: '# Soul', memory: MEMORY }
    expectFull(buildBotPreamble(input))
    expectLight(buildBotPreamble({ ...input, memoryCap: BOT_MEMORY_AUTOMATION_LINE_CAP }))
  })

  it('records the full files as launched while the delivered preamble is capped', async () => {
    const bot = {
      id: 'b1',
      name: 'Scout',
      agent: 'claude' as const,
      folderWorkspaceId: 'home',
      choices: BOT_WORK_CHOICE_DEFAULTS
    }
    const fs = {
      readText: async (path: string) => (path.endsWith('MEMORY.md') ? MEMORY : '# Soul')
    }
    const record = {
      sessionId: 's1',
      provider: 'claude',
      instructionsKey: undefined,
      forkedFrom: undefined,
      location: { workspaceId: folderWorkspaceKey('home') },
      providerHandleChain: [],
      instructionsEachStart: false
    }
    const launched: Parameters<BotTurnContext['launched']>[] = []
    const context = {
      launched: (...args: Parameters<BotTurnContext['launched']>) => launched.push(args),
      linkedSkillsLaunched: () => {}
    }
    const capped = await botSessionInstructions(
      context,
      [bot],
      { ...record, memoryCap: BOT_MEMORY_AUTOMATION_LINE_CAP },
      '/bots/scout',
      null,
      fs
    )
    expectLight(capped)
    // The delivery record keeps the file as it is, so change detection is untouched.
    expect(launched[0]?.[3].memory).toBe(MEMORY)

    const plain = await botSessionInstructions(context, [bot], record, '/bots/scout', null, fs)
    expectFull(plain)
    expect(plain).toBe(
      await botSessionPreamble(
        [bot],
        {
          sessionId: 's1',
          workspaceId: folderWorkspaceKey('home'),
          launchDirectory: '/bots/scout',
          provider: 'claude'
        },
        fs
      )
    )
  })
})

describe('automation memory cap in the session wiring', () => {
  let root: string
  let previousEnv: AppEnvironment
  const disposers: (() => void)[] = []

  beforeEach(async () => {
    previousEnv = getAppEnvironment()
    root = await mkdtemp(join(tmpdir(), 'orca-bot-automation-memory-cap-'))
    const userData = join(root, 'userData')
    await mkdir(userData, { recursive: true })
    setAppEnvironment({ ...previousEnv, getPath: () => userData, getAppPath: () => userData })
    initDataPath()
  })

  afterEach(async () => {
    setStructuredAgentSessionHost(null)
    while (disposers.length > 0) {
      disposers.pop()?.()
    }
    setAppEnvironment(previousEnv)
    initDataPath()
    await rm(root, { recursive: true, force: true })
  })

  async function setupSession(opts: { look?: boolean; tidyUp?: boolean } = {}) {
    const bot = makeTestBot({ id: 'bot-1', folder: 'bot-1', agent: 'claude' })
    const home = botHomeFolder(bot)
    await mkdir(home, { recursive: true })
    await writeFile(join(home, 'SOUL.md'), '# Bot\n')
    await writeFile(join(home, 'MEMORY.md'), MEMORY)
    const wiring = botStructuredSessionWiring({
      store: () => ({ getBots: () => [bot], getRepos: () => [], getSettings: () => ({}) }),
      bots: {
        endFirstRun: async () => {},
        homeCleared: async () => {},
        memory: createBotMemoryRecord(localBotHomeFilesystem),
        setHome: async () => bot
      },
      chats: NO_BOT_CHAT_JOURNAL,
      work: { turnNote: async () => null, handedOver: () => {}, turnEnded: () => {} },
      lookAround: {
        botOfLook: (sid) => (opts.look && sid === 's1' ? bot.id : null),
        botOfTidyUp: (sid) => (opts.tidyUp && sid === 's1' ? bot.id : null),
        lookTurnIsQuiet: () => false
      },
      turnReplied: () => {},
      platform: process.platform
    })
    disposers.push(() => wiring.turnContext.dispose?.())
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: instructions wiring reads only these fields.
    const record = {
      sessionId: 's1',
      provider: 'claude',
      location: {
        kind: 'local',
        workspaceId: folderWorkspaceKey(bot.folderWorkspaceId),
        wslDistro: null
      },
      providerHandleChain: [],
      instructionsKey: null
    } as unknown as AgentSessionRecord
    await wiring.prepareSessionLaunch(record, home)
    return wiring.resolveSessionInstructions(record, home, null, false)
  }

  function installFirstPrompt(first: AgentJournalRenderItem | null | Error) {
    const reads = {
      promptItem: async () => {
        if (first instanceof Error) {
          throw first
        }
        return first
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only journalReads is read.
    const host = { journalReads: async () => reads } as unknown as StructuredAgentSessionHost
    setStructuredAgentSessionHost(host)
  }

  const prompt = (body: Record<string, unknown>) =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only body is read.
    ({ body: { kind: 'message', ...body } }) as unknown as AgentJournalRenderItem

  it('loads the index for a built-in look-around session', async () => {
    expectLight(await setupSession({ look: true }))
  })

  it('loads the index for a built-in tidy-up session', async () => {
    expectLight(await setupSession({ tidyUp: true }))
  })

  it('loads the index for a session an automation run started', async () => {
    installFirstPrompt(
      prompt({ origin: 'automation-run', automationRun: { automation: { id: 'a1' } } })
    )
    expectLight(await setupSession())
  })

  it('loads MEMORY.md whole for a wait run, which targets an existing chat', async () => {
    installFirstPrompt(
      prompt({
        origin: 'automation-run',
        automationRun: { automation: { id: 'a1' }, wait: { itemId: 'i1' } }
      })
    )
    expectFull(await setupSession())
  })

  it('loads MEMORY.md whole for an ordinary chat, with no host installed', async () => {
    expectFull(await setupSession())
  })

  it('loads MEMORY.md whole when the first prompt is an ordinary message', async () => {
    installFirstPrompt(prompt({ origin: 'composer' }))
    expectFull(await setupSession())
  })

  it('loads MEMORY.md whole when the journal cannot be read', async () => {
    installFirstPrompt(new Error('journal unavailable'))
    expectFull(await setupSession())
  })
})
