// Fork patch 2: the preamble's trigger lines point at sections of the bots
// reference, so the bundled guide must actually serve those sections.
import { expect, it } from 'vitest'
import { workflowWaitRecipe } from '../../shared/automation-workflow-wait-recipe'
import { BUNDLED_SKILL_GUIDES } from './bundled-skill-guides'

it('serves the bots reference sections the preamble points to', () => {
  const guide = BUNDLED_SKILL_GUIDES.find((entry) => entry.name === 'orca-cli')
  const bots = guide?.references.find((entry) => entry.name === 'bots')
  expect(bots).toBeDefined()
  for (const heading of ['## Waits', '## Needs you, in full', '## Pull requests']) {
    expect(bots!.markdown).toContain(heading)
  }
  expect(bots!.markdown).toContain(workflowWaitRecipe('ORCA'))
})
