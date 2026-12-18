import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const CHAT_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['chat', 'rename'],
    summary: 'Rename a chat tab',
    rootHelp: { section: 'Chats' },
    usage: 'orca chat rename [--session <id>] --name <text> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'session', 'name'],
    notes: [
      '--session takes the chat session id `orca agent launch` prints, the `orca_session_id:` ID `orca agent list` prints, or a copied chat tab ID. Run inside a chat, it defaults to that chat; with --environment it is required.',
      'The name shows in the tab, the sidebar, Session History and on paired phones, the same as renaming the tab by hand.'
    ],
    examples: [
      'orca chat rename --name "Migrate auth to OAuth"',
      'orca chat rename --session <sessionId> --name "Release notes" --json'
    ]
  },
  {
    path: ['chat', 'delete'],
    summary: 'Delete a chat for good',
    usage: 'orca chat delete [--session <id>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'session'],
    notes: [
      '--session takes the chat session id `orca agent launch` prints. Run inside a chat on this host, it defaults to that chat; on a paired host (--environment) it is required.',
      'The chat, its records and its tabs are deleted on the host; the agent transcript stays. Only the owner deletes chats, except an agent whose own chat lives in a bot home, which may delete a chat that lives in any bot home.'
    ],
    examples: ['orca chat delete', 'orca chat delete --session <sessionId> --json']
  }
]
