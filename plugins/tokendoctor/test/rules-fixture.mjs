// The snapshot the rule tests start from, and two ways to ask about it. Not a test file itself.
import { runRules } from '../lib/rules.mjs'

/** A configuration that triggers no rule: each test changes one thing and expects one finding. */
export function clean(overrides = {}) {
  return {
    version: '2.1.310',
    project: '/p',
    settings: {
      user: { model: 'sonnet', autoCompactWindow: 300000, statusLine: { type: 'command' } },
      project: {},
      local: {},
    },
    env: { CLAUDE_CODE_SUBAGENT_MODEL: 'sonnet' },
    unreadable: [],
    agents: { user: [{ name: 'Explore', model: 'haiku' }], project: [] },
    instructionFiles: [{ path: 'CLAUDE.md', lines: 40, compactInstructions: true }],
    skills: { total: 3, autoLoaded: 3, names: [] },
    userSkillNames: [],
    projectSkillNames: [],
    enabledPlugins: 2,
    enabledPluginNames: [],
    languageMarkers: [],
    mcpServers: 1,
    heavyDirs: [],
    lockfiles: [],
    ...overrides,
  }
}

export const ids = (snapshot) => runRules(snapshot).map((f) => f.id)
export const only = (snapshot, id) => runRules(snapshot).find((f) => f.id === id)
