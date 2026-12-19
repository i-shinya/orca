// The Orca CLI's display form in a bot's preamble, and the bounded memory search it prescribes.
// BOT_ORCA_CLI itself lives with the session-place resolution in bot-orca-cli-command (upstream).
export { BOT_ORCA_CLI } from './turns/bot-orca-cli-command'

import { BOT_ORCA_CLI } from './turns/bot-orca-cli-command'

// Bounded to the notes: a checkout left under memory/ made a recursive grep crawl for an hour.
// Windows resolves `find` to find.exe, so grep prunes there instead.
export const BOT_MEMORY_SEARCH =
  process.platform === 'win32'
    ? "grep -riE --include='*.md' --exclude-dir=.git --exclude-dir=node_modules 'word1|word2' memory/"
    : "find memory -maxdepth 2 -name '*.md' -exec grep -iHE 'word1|word2' {} +"

export const botCliAlias = (cli: string): string =>
  cli === 'orca' ? '' : `Run Orca CLI commands as \`${cli}\` (written \`orca\` below).`

export const BOT_CLI_ALIAS = botCliAlias(BOT_ORCA_CLI)
