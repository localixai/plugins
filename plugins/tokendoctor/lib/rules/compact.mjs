// Rules about when and whether Claude Code compacts the conversation.
import { DOCS, SCOPES, WRITABLE, effective, mainParsed, nativeOneM, scopesWith, truthy } from './common.mjs'

const COMPACT_WINDOW = 400000
// modelSettings' autoCompactWindow takes "auto": the window tuned for the model, the same as unset.
const windowSet = (v) => v !== undefined && v !== null && v !== 'auto'

export const compactRules = [
  {
    id: 'compact-window-unset',
    since: '2.1.288',
    run(s) {
      const { settings, env } = s
      const perModel = SCOPES.some((sc) => Object.values(settings[sc].modelSettings ?? {}).some((m) => windowSet(m?.autoCompactWindow)))
      if (SCOPES.some((sc) => windowSet(settings[sc].autoCompactWindow)) || perModel) return null
      if (env.CLAUDE_CODE_AUTO_COMPACT_WINDOW) return null
      // Holds every native-1M model to a 200K window, which is smaller than the one suggested here.
      if (truthy(env.CLAUDE_CODE_DISABLE_1M_CONTEXT)) return null
      // Only a 1M window compacts late. Unset, the plan's default model is one of those.
      const main = mainParsed(s)
      if (main && !nativeOneM(main) && !main.oneM) return null
      return {
        severity: 'warn',
        title: 'No auto-compact window is set',
        detail:
          'Models with a native 1M window (Fable, Sonnet 5+, Haiku 5.5, Opus 4.7+), and 4.6 models run with ' +
          '`[1m]`, compact only near the end of that window (about 967K tokens on the native ones), so every ' +
          'request carries a very long history. A smaller ' +
          `window (${COMPACT_WINDOW.toLocaleString('en')} here, at least 100K) compacts earlier. ` +
          'Too small a window compacts often, which re-reads history and breaks the prompt cache.',
        doc: `${DOCS.model}#set-the-auto-compact-window`,
        fixes: [{ scope: 'user', ops: [{ op: 'set', key: 'autoCompactWindow', value: COMPACT_WINDOW }] }],
      }
    },
  },
  {
    id: 'compact-threshold-undocumented',
    run(s) {
      const scopes = scopesWith(s, 'autoCompactThreshold')
      if (!scopes.length) return null
      return {
        severity: 'error',
        title: '`autoCompactThreshold` is not a documented setting',
        detail:
          `Found in ${scopes.join(', ')} settings. The documented keys are \`autoCompactWindow\` ` +
          '(a token count) and the `CLAUDE_CODE_AUTO_COMPACT_WINDOW` variable, so this key is most ' +
          'likely ignored and compaction is not configured the way it looks.',
        doc: `${DOCS.model}#set-the-auto-compact-window`,
        fixes: scopes.filter((sc) => WRITABLE.includes(sc)).map((scope) => ({ scope, inPlace: true, ops: [{ op: 'unset', key: 'autoCompactThreshold' }] })),
      }
    },
  },
  {
    id: 'compact-env-bare-number',
    run(s) {
      const raw = s.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW
      if (raw === undefined || !/^\d+$/.test(String(raw))) return null
      if (Number(raw) >= 100000) return null
      return {
        severity: 'error',
        title: '`CLAUDE_CODE_AUTO_COMPACT_WINDOW` is below the 100,000 minimum',
        detail:
          `Set to ${raw}. In this variable a bare number is read as tokens (not thousands), and ` +
          'values outside 100,000 to 1,000,000 are clamped with a warning. Use 200000, or 200k on ' +
          'Claude Code 2.1.304 and later.',
        doc: `${DOCS.model}#set-the-auto-compact-window`,
      }
    },
  },
  {
    id: 'compact-window-small',
    since: '2.1.288',
    run(s) {
      const values = [
        ...SCOPES.map((sc) => s.settings[sc].autoCompactWindow),
        ...SCOPES.flatMap((sc) => Object.values(s.settings[sc].modelSettings ?? {}).map((m) => m?.autoCompactWindow)),
      ].filter((v) => typeof v === 'number')
      const small = values.filter((v) => v < 150000)
      if (!small.length) return null
      return {
        severity: 'warn',
        title: 'Auto-compact window is very small',
        detail:
          `Window of ${Math.min(...small).toLocaleString('en')} tokens. Compaction reads the whole conversation ` +
          'and breaks the prompt cache each time, so compacting often can cost more than it saves. ' +
          'Around 250K to 400K is a reasonable range; the minimum accepted is 100K.',
        doc: `${DOCS.model}#set-the-auto-compact-window`,
      }
    },
  },
  {
    id: 'auto-compact-off',
    run(s) {
      // DISABLE_COMPACT turns /compact off too (env-vars.md), and with it the slide, which runs only
      // where Claude Code compacts. DISABLE_AUTO_COMPACT leaves /compact working.
      const vars = ['DISABLE_AUTO_COMPACT', 'DISABLE_COMPACT'].filter((k) => truthy(s.env[k]))
      const setting = effective(s, (sc) => s.settings[sc].autoCompactEnabled)
      const scopes = setting.value === false ? SCOPES.filter((sc) => s.settings[sc].autoCompactEnabled === false) : []
      if (!vars.length && !scopes.length) return null
      const where = [...vars, ...scopes.map((sc) => `autoCompactEnabled: false in ${sc} settings`)]
      const none = vars.includes('DISABLE_COMPACT')
      const manual = none
        ? 'DISABLE_COMPACT also turns off /compact and the rewind menu’s summarize options, so nothing compacts at all.'
        : '/compact still works by hand.'
      return {
        severity: 'warn',
        title: none ? 'Compaction is off' : 'Auto-compaction is off',
        detail:
          `${where.join('; ')}. Without it, every request carries the whole history until the model ` +
          `window fills, and idle compaction is off too. ${manual}`,
        doc: `${DOCS.model}#set-the-auto-compact-window`,
        fixes: scopes.filter((sc) => WRITABLE.includes(sc)).map((scope) => ({ scope, inPlace: true, ops: [{ op: 'unset', key: 'autoCompactEnabled' }] })),
      }
    },
  },
  {
    id: 'idle-compaction-off',
    since: '2.1.290',
    run(s) {
      if (effective(s, (sc) => s.settings[sc].idleCompaction).value !== false) return null
      const scopes = SCOPES.filter((sc) => s.settings[sc].idleCompaction === false)
      return {
        severity: 'info',
        title: 'Idle compaction is off',
        detail:
          `\`idleCompaction: false\` in ${scopes.join(', ')} settings. Idle compaction compacts a long ` +
          'conversation (200K+ tokens by default) shortly before its one-hour prompt cache expires, ' +
          'so coming back after a break does not re-read the whole history uncached.',
        doc: `${DOCS.reference}#idlecompaction`,
        fixes: scopes.filter((sc) => WRITABLE.includes(sc)).map((scope) => ({ scope, inPlace: true, ops: [{ op: 'unset', key: 'idleCompaction' }] })),
      }
    },
  },
  {
    id: 'compact-pct-override',
    run(s) {
      const raw = s.env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE
      if (raw === undefined || raw === '') return null
      const pct = Number(raw)
      if (!Number.isInteger(pct) || pct < 1 || pct > 100) {
        return {
          severity: 'error',
          title: 'CLAUDE_AUTOCOMPACT_PCT_OVERRIDE is not a percentage',
          detail: `It is "${raw}"; Claude Code expects a whole number from 1 to 100 and ignores anything else.`,
          doc: DOCS.env,
        }
      }
      const set = s.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW ?? effective(s, (sc) => s.settings[sc].autoCompactWindow).value
      const window = Number(String(set ?? '').replace(/k$/i, '000').replace(/m$/i, '000000')) || null
      return {
        severity: pct < 50 ? 'warn' : 'info',
        title: `Auto-compaction triggers at ${pct}% of the window`,
        detail:
          `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=${pct}${window ? `: about ${Math.round((window * pct) / 100000)}K of the ${Math.round(window / 1000)}K window` : ''}. ` +
          'It can only lower the point (a value above the default is ignored), and it applies to subagents too. ' +
          'Setting `autoCompactWindow` to that size says the same thing in one place and shows the right point in the status line. ' +
          (pct < 50 ? 'Below half, compactions come often, and each one re-sends the conversation uncached.' : ''),
        doc: `${DOCS.model}#context-window-and-auto-compaction`,
      }
    },
  },
]
