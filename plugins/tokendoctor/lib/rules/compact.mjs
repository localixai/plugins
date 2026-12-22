// Rules about when and whether Claude Code compacts the conversation.
import { DOCS, SCOPES, WRITABLE, effective, mainParsed, nativeOneM, parseModel, scopesWith, truthy } from './common.mjs'

// What `auto`, the window Claude Code uses where none is set, is on a model with a native 1M window
// since 2.1.334: it compacts near 367K. Before that it was the whole window, near 967K
// (model-config.md#compaction-near-400k-on-a-1m-model).
const AUTO_WINDOW = 400_000
const AUTO_SINCE = '2.1.334'
// modelSettings' autoCompactWindow takes "auto": the window tuned for the model, the same as unset.
const windowSet = (v) => v !== undefined && v !== null && v !== 'auto'
const short = (n) => (n >= 1_000_000 ? `${n / 1_000_000}M` : `${Math.round(n / 1000)}K`)
/** A window from the environment: 400000, 400k or 1M; NaN for anything else. */
const envWindow = (v) => {
  const m = /^(\d+(?:\.\d+)?)([km])?$/i.exec(String(v ?? '').trim())
  return m ? Number(m[1]) * (m[2] ? (m[2].toLowerCase() === 'k' ? 1_000 : 1_000_000) : 1) : NaN
}

/**
 * Every window the settings files name: { scope, key, model (null for every model), window }. A model
 * id with a dot in it (a cloud provider's) gets no key: a dotted key could not address it.
 */
function windows(s) {
  return SCOPES.flatMap((scope) => {
    const own = s.settings[scope]
    const all = typeof own.autoCompactWindow === 'number' ? [{ scope, key: 'autoCompactWindow', model: null, window: own.autoCompactWindow }] : []
    const each = Object.entries(own.modelSettings ?? {})
      .filter(([, m]) => typeof m?.autoCompactWindow === 'number')
      .map(([model, m]) => ({ scope, key: model.includes('.') ? null : `modelSettings.${model}.autoCompactWindow`, model, window: m.autoCompactWindow }))
    return [...all, ...each]
  })
}
const unsetFixes = (found) => found.filter((w) => w.key && WRITABLE.includes(w.scope)).map((w) => ({ scope: w.scope, inPlace: true, ops: [{ op: 'unset', key: w.key }] }))

export const compactRules = [
  {
    id: 'compact-window-unset',
    since: '2.1.288',
    until: AUTO_SINCE,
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
        title: 'This Claude Code compacts only near the end of a 1M window',
        detail:
          `Claude Code ${AUTO_SINCE} and later compacts near 400K tokens by itself on the models with a native 1M window ` +
          `(Fable, Sonnet 5+, Haiku 5.5, Opus 4.7+); yours is ${s.version} and waits until about 967K, so every request ` +
          'late in a session carries a very long history. Update it (`claude update`), or set the same window here.',
        doc: `${DOCS.model}#default-auto-compact-thresholds`,
        fixes: [{ scope: 'user', ops: [{ op: 'set', key: 'autoCompactWindow', value: AUTO_WINDOW }] }],
      }
    },
  },
  {
    id: 'compact-window-large',
    since: AUTO_SINCE,
    run(s) {
      if (truthy(s.env.CLAUDE_CODE_DISABLE_1M_CONTEXT)) return null
      const fromEnv = envWindow(s.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW)
      // The variable stands over every setting, so while it is set the files decide nothing.
      const big = Number.isNaN(fromEnv) ? windows(s).filter((w) => w.window > AUTO_WINDOW && (w.model === null || nativeOneM(parseModel(w.model)))) : []
      if (!(fromEnv > AUTO_WINDOW) && !big.length) return null
      const where = big.length
        ? big.map((w) => `${short(w.window)} ${w.model ? `for ${w.model}` : 'for every model'} (${w.scope} settings)`).join(', ')
        : `${short(fromEnv)} for every model (CLAUDE_CODE_AUTO_COMPACT_WINDOW)`
      const largest = Math.max(...big.map((w) => w.window), Number.isNaN(fromEnv) ? 0 : fromEnv)
      const inEnv = big.length ? [] : WRITABLE.filter((sc) => s.settings[sc].env?.CLAUDE_CODE_AUTO_COMPACT_WINDOW !== undefined)
      return {
        severity: 'warn',
        title: `The auto-compact window is set to ${short(largest)}, above Claude Code’s own 400K`,
        detail:
          `${where}. Left alone, Claude Code picks the window Anthropic tunes for each model: 400K on the ones with a native ` +
          `1M window, where it compacts near 367K. At ${short(largest)} it waits until about ${short(Math.min(largest, 1_000_000) - 33_000)}, and every request until ` +
          'then sends that much more history. `tokendoctor-replay` shows what that cost in your own sessions. A choice worth ' +
          'keeping only where long conversations need it: the one-time “Autocompact now defaults to 400k” prompt saves 1M when ' +
          'you answer Keep.',
        doc: `${DOCS.model}#compaction-near-400k-on-a-1m-model`,
        fixes: big.length ? unsetFixes(big) : inEnv.map((scope) => ({ scope, inPlace: true, ops: [{ op: 'unset', key: 'env.CLAUDE_CODE_AUTO_COMPACT_WINDOW' }] })),
      }
    },
  },
  {
    id: 'compact-window-default',
    since: AUTO_SINCE,
    run(s) {
      // What tokendoctor itself used to write, before Claude Code made it the default.
      const same = windows(s).filter((w) => w.model === null && w.window === AUTO_WINDOW)
      if (!same.length) return null
      return {
        severity: 'info',
        title: '`autoCompactWindow: 400000` is what Claude Code does by itself now',
        detail:
          `Set in ${same.map((w) => w.scope).join(', ')} settings, for every model. Since ${AUTO_SINCE} it is the default on the models with a ` +
          'native 1M window, so the setting changes nothing today, and it would hold every later model to 400K when Anthropic ' +
          'tunes another window for it. Earlier versions of tokendoctor wrote it.',
        doc: `${DOCS.model}#compaction-near-400k-on-a-1m-model`,
        fixes: unsetFixes(same),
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
      const small = windows(s).map((w) => w.window).filter((v) => v < 150000)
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
      const window = envWindow(s.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW ?? effective(s, (sc) => s.settings[sc].autoCompactWindow).value) || null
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
