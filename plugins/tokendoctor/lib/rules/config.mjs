// Rules about the settings files themselves: whether they parse, whether Claude Code knows their keys,
// and the hooks, status line and plugin options in them.
import { blockedNote } from '../guard.mjs'
import { ownOptions } from '../own-options.mjs'
import { DOCS, SCOPES, WRITABLE, compareVersions, effective, truthy } from './common.mjs'

const TOOL_EVENTS = ['PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest']
// A matcher of "*", "" or none runs the group on every occurrence of the event (hooks.md, matcher patterns).
const matchesAll = (h) => h?.matcher === undefined || h.matcher === '' || h.matcher === '*'

export const configRules = [
  {
    id: 'settings-unreadable',
    run(s) {
      if (!s.unreadable.length) return null
      return {
        severity: 'error',
        title: 'A settings file is not valid JSON',
        detail:
          `${s.unreadable.join(', ')} exists but does not parse, so none of its settings were audited ` +
          '(and Claude Code reports a Settings Error for it at startup). Settings files are strict ' +
          'JSON: no comments, no trailing commas. `claude doctor` lists what Claude Code rejected.',
        doc: `${DOCS.settings}#fix-a-broken-settings-file`,
      }
    },
  },
  {
    id: 'every-tool-hooks',
    run(s) {
      const perScope = SCOPES.map((scope) => {
        const hooks = s.settings[scope].hooks ?? {}
        return { scope, n: TOOL_EVENTS.reduce((m, e) => m + (hooks[e] ?? []).filter(matchesAll).length, 0) }
      }).filter((x) => x.n)
      if (!perScope.length) return null
      const count = perScope.reduce((n, x) => n + x.n, 0)
      return {
        severity: 'info',
        title: 'Hooks run on every tool call',
        detail:
          `${count} tool-event hook group(s) match every tool (matcher "*", "" or none) and start a process ` +
          'for each tool call. This costs latency rather than tokens. Narrow the matcher if the hook only ' +
          'cares about some tools. Dropping them is safe only if nothing depends on the events: a tool that ' +
          'shows agent status from these hooks (a terminal manager, a dashboard) will stop updating. ' +
          'The fix removes those groups from the tool events in that scope, after a dry run; undo puts them back.',
        doc: 'https://code.claude.com/docs/en/hooks.md#matcher-patterns',
        fixes: perScope.filter(({ scope }) => WRITABLE.includes(scope)).map(({ scope }) => ({ scope, inPlace: true, ops: [{ op: 'dropHooks', matcher: '*' }] })),
      }
    },
  },
  {
    id: 'agent-teams-enabled',
    run(s) {
      if (!truthy(s.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS)) return null
      return {
        severity: 'info',
        title: 'Agent teams are enabled',
        detail:
          'Each teammate runs its own context window, and the docs put teams at roughly 7x the tokens ' +
          'of a standard session when teammates run in plan mode. Keep teams small, use Sonnet for ' +
          'teammates, and shut them down when their work is done.',
        doc: `${DOCS.costs}#agent-team-token-costs`,
      }
    },
  },
  // The four below read the current docs (lib/docs.mjs); without them they say nothing. Managed
  // settings are left out: the person cannot change them.
  {
    id: 'settings-key-undocumented',
    run(s) {
      if (!s.docs) return null
      // Keys with a rule of their own, and the schema pointer editors use.
      const known = new Set(['$schema', 'autoCompactThreshold'])
      const found = WRITABLE.flatMap((sc) => Object.keys(s.settings[sc]).filter((k) => !known.has(k) && !s.docs.settings.has(k)).map((k) => `${k} (${sc})`))
      if (!found.length) return null
      return {
        severity: 'warn',
        title: `${found.length} settings key(s) are not in Claude Code's documentation`,
        detail:
          `${found.join(', ')}. Claude Code ignores a key it does not know, so a misspelled or removed key ` +
          'silently does nothing. Check the spelling against the settings reference, read today.',
        doc: DOCS.reference,
      }
    },
  },
  {
    id: 'env-undocumented',
    run(s) {
      if (!s.docs) return null
      // Variables of Claude Code's own families: anything else may well be for a tool or an MCP server.
      const ours = /^(CLAUDE_|ANTHROPIC_|DISABLE_|ENABLE_|MAX_|BASH_|MCP_|FORCE_)/
      const found = WRITABLE.flatMap((sc) => Object.keys(s.settings[sc].env ?? {}).filter((k) => ours.test(k) && !s.docs.env.has(k)).map((k) => `${k} (${sc})`))
      if (!found.length) return null
      return {
        severity: 'info',
        title: `${found.length} environment variable(s) look like Claude Code's but are not documented`,
        detail:
          `${found.join(', ')}, set under \`env\`. Claude Code reads only the variables it knows: a misspelled or ` +
          'retired one does nothing. Ignore this for a variable meant for another program.',
        doc: DOCS.env,
      }
    },
  },
  {
    id: 'setting-retired',
    run(s) {
      const { settings, env } = s.docs?.retired ?? {}
      if (!settings) return null
      const found = WRITABLE.flatMap((scope) => [
        ...Object.keys(s.settings[scope]).filter((k) => settings.has(k)).map((k) => ({ scope, key: k, name: k, says: settings.get(k) })),
        ...Object.keys(s.settings[scope].env ?? {}).filter((k) => env.has(k)).map((k) => ({ scope, key: `env.${k}`, name: k, says: env.get(k) })),
      ])
      if (!found.length) return null
      // One that already does nothing can go without a second thought; one that still works is the person's call.
      const dead = found.filter((f) => /^removed|no effect|no-op/i.test(f.says))
      return {
        severity: dead.length || found.some((f) => /turns off/i.test(f.says)) ? 'warn' : 'info',
        title: `${found.length} setting(s) are deprecated or removed, by Claude Code's own docs`,
        detail: `${found.map((f) => `${f.name} (${f.scope}): “${f.says}”`).join(' ')} Quoted from the docs as read today.`,
        doc: DOCS.reference,
        fixes: dead.length ? dead.map((f) => ({ scope: f.scope, inPlace: true, ops: [{ op: 'unset', key: f.key }] })) : undefined,
      }
    },
  },
  {
    id: 'setting-needs-newer-version',
    run(s) {
      if (!s.docs || !s.version) return null
      const newer = (v) => v && compareVersions(v, s.version) > 0
      const found = [
        ...WRITABLE.flatMap((sc) => Object.keys(s.settings[sc]).filter((k) => newer(s.docs.settings.get(k))).map((k) => `${k} (needs ${s.docs.settings.get(k)})`)),
        ...WRITABLE.flatMap((sc) => Object.keys(s.settings[sc].env ?? {}).filter((k) => newer(s.docs.env.get(k))).map((k) => `${k} (needs ${s.docs.env.get(k)})`)),
      ]
      if (!found.length) return null
      return {
        severity: 'warn',
        title: `${found.length} setting(s) need a newer Claude Code than ${s.version}`,
        detail: `${[...new Set(found)].join(', ')}. An older release ignores them. Update Claude Code (\`claude update\`).`,
        doc: 'https://code.claude.com/docs/en/setup.md#update-claude-code',
      }
    },
  },
  {
    id: 'slide-blocked-by-guard',
    run(s) {
      const on = SCOPES.some((sc) => ownOptions(s.settings[sc]).slide === true)
      if (!on || !s.guard) return null
      const note = blockedNote(s.guard)
      if (!note) return null
      return {
        severity: 'warn',
        title: 'The slide is on but cannot run here',
        detail: note,
        doc: 'https://code.claude.com/docs/en/plugins/mods/admin.md#know-which-hooks-of-a-users-mod-dont-run',
      }
    },
  },
  {
    id: 'no-statusline',
    run(s) {
      if (effective(s, (sc) => s.settings[sc].statusLine).value) return null
      return {
        severity: 'info',
        title: 'No status line',
        detail:
          'A status line can show context fill and prompt-cache state (`context_window` and ' +
          '`prompt_cache` fields), which is the easiest way to see when to /clear or compact. The ' +
          'fix installs a small script that shows, on one quiet line, the model, folder and branch, ' +
          'the tokens in context against the point where Claude Code compacts, how long the prompt ' +
          'cache stays warm, the 5-hour and weekly limits with "→ 100% in" when at the recent pace ' +
          'they run out before the reset, and the session cost. It needs jq and is a plain file you can edit. ' +
          'Another way to see the same thing: the token-weather mod in anthropics/claude-code-playground ' +
          '(claude-code/mods/token-weather) draws a context forecast in the band above the prompt. It ' +
          'needs Claude Code 2.1.287 or later, is shared as-is and is not an official product; ' +
          'install it from a clone with `claude plugin marketplace add ./` in the mods folder.',
        doc: 'https://code.claude.com/docs/en/statusline.md',
        fixes: [
          { scope: 'user', script: 'statusline.sh' },
          {
            scope: 'user',
            ops: [
              {
                op: 'set',
                key: 'statusLine',
                value: { type: 'command', command: `${s.configDir ?? '~/.claude'}/tokendoctor-statusline.sh`, refreshInterval: 30 },
              },
            ],
          },
        ],
      }
    },
  },
]
