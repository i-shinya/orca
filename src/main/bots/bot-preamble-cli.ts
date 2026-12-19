// The Orca CLI's display form in a bot's preamble, and the bounded memory search it prescribes.
import { ORCA_CLI_SHELL_LAUNCHER } from '../../shared/cli/orca-cli-display-command'

// Windows shells don't expand the launcher's form.
export const BOT_ORCA_CLI = process.platform === 'win32' ? 'orca' : ORCA_CLI_SHELL_LAUNCHER

// Bounded to the notes: a checkout left under memory/ made a recursive grep crawl for an hour.
// Windows resolves `find` to find.exe, so grep prunes there instead.
export const BOT_MEMORY_SEARCH =
  process.platform === 'win32'
    ? "grep -riE --include='*.md' --exclude-dir=.git --exclude-dir=node_modules 'word1|word2' memory/"
    : "find memory -maxdepth 2 -name '*.md' -exec grep -iHE 'word1|word2' {} +"

export const BOT_CLI_ALIAS =
  process.platform === 'win32'
    ? ''
    : `Run Orca CLI commands as \`${BOT_ORCA_CLI}\` (written \`orca\` below).`
