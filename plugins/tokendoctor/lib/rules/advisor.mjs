// Whether a configured advisor runs: provider, feature flags, the tool switch, and the pairing of
// advisor and main model as advisor.md's table lists it (per version, not by family rank).
import { DOCS, effective, mainModel, olderThan, parseModel, provider, truthy } from './common.mjs'

// Variables that stop Claude Code fetching feature flags (env-vars.md#features-that-need-feature-flag-fetching).
// DISABLE_TELEMETRY and CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC count even when set to 0 or false.
export function flagFetchBlockers(env) {
  const set = (k) => env[k] !== undefined && env[k] !== ''
  return [
    truthy(env.CLAUDE_CODE_DISABLE_FEATURE_FLAGS) && 'CLAUDE_CODE_DISABLE_FEATURE_FLAGS',
    set('DISABLE_TELEMETRY') && 'DISABLE_TELEMETRY',
    set('CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC') && 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC',
    truthy(env.DO_NOT_TRACK) && 'DO_NOT_TRACK',
    truthy(env.DISABLE_GROWTHBOOK) && 'DISABLE_GROWTHBOOK',
  ].filter(Boolean)
}

const at = (family, min = 0, max = Infinity) => (m) => m.family === family && m.version >= min && m.version < max
const any = (...tests) => (m) => tests.some((t) => t(m))

// advisor.md#choose-an-advisor-model, lowest main model first. A Fable advisor suits every non-Fable
// main model; a Fable main model takes a Fable advisor of its own version or later.
const ROWS = [
  { main: any(at('haiku', 405, 505), at('sonnet', 406, 500)), ok: any(at('opus'), at('sonnet'), at('haiku', 505)) },
  { main: at('opus', 406, 407), ok: any(at('opus'), at('sonnet', 500), at('haiku', 505)) },
  { main: any(at('sonnet', 500, 505), at('haiku', 505)), ok: any(at('opus', 407), at('sonnet', 500), at('haiku', 505)) },
  { main: at('opus', 407, 500), ok: any(at('opus', 407), at('sonnet', 505)) },
  { main: at('sonnet', 505, 506), ok: any(at('opus', 500), at('sonnet', 505)) },
  { main: at('sonnet', 506), ok: any(at('opus', 500), at('sonnet', 506)) },
  { main: at('opus', 500), ok: at('opus', 500) },
]

const shown = (m) => `${m.family[0].toUpperCase()}${m.family.slice(1)} ${Math.floor(m.version / 100)}${m.version % 100 ? `.${m.version % 100}` : ''}`

/** Why the pairing is refused, or null when it is accepted or cannot be told from the names. */
export function pairingProblem(main, adv, version) {
  if (!main || !adv || main.version === null || adv.version === null) return null
  const needs = (v) => version && olderThan({ version }, v)
  if ((main.family === 'haiku' && main.version >= 505) || (adv.family === 'haiku' && adv.version >= 505)) {
    if (needs('2.1.293')) return 'Haiku 5.5 as the main model or the advisor needs Claude Code 2.1.293'
  }
  if (main.family === 'fable') return adv.family === 'fable' && adv.version >= main.version ? null : `${shown(adv)} is not an accepted advisor for ${shown(main)}`
  if (adv.family === 'fable') return null
  const row = ROWS.find((r) => r.main(main))
  if (!row) return `the advisor does not support ${shown(main)} as the main model`
  if (!row.ok(adv)) return `${shown(adv)} is not an accepted advisor for ${shown(main)}`
  if (at('opus', 407, 500)(main) && at('sonnet', 505)(adv) && needs('2.1.287')) return `Sonnet 5.5 advising ${shown(main)} needs Claude Code 2.1.287`
  return null
}

export const advisorRules = [
  {
    id: 'advisor-inactive',
    since: '2.1.260',
    run(s) {
      const advisor = effective(s, (sc) => s.settings[sc].advisorModel).value
      if (!advisor) return null
      const reasons = []
      const where = provider(s.env)
      if (where === 'bedrock' || where === 'mantle' || truthy(s.env.CLAUDE_CODE_USE_VERTEX) || truthy(s.env.CLAUDE_CODE_USE_FOUNDRY)) {
        reasons.push('the advisor is not available on Amazon Bedrock, Google Cloud’s Agent Platform or Microsoft Foundry')
      } else if (where !== 'anthropic') {
        // Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed): no flag fetch needed.
        if (olderThan(s, '2.1.300')) reasons.push('on this provider the advisor needs Claude Code 2.1.300')
      } else {
        const flagOff = flagFetchBlockers(s.env)
        if (flagOff.length) reasons.push(`${flagOff.join(', ')} turns off the feature-flag fetch the advisor needs`)
      }
      if (truthy(s.env.CLAUDE_CODE_DISABLE_ADVISOR_TOOL)) reasons.push('CLAUDE_CODE_DISABLE_ADVISOR_TOOL disables the tool outright')
      const main = mainModel(s)
      const pairing = pairingProblem(main && main !== 'default' ? parseModel(main === 'opusplan' ? 'opus' : main, s.env) : null, parseModel(advisor, s.env), s.version)
      if (pairing) reasons.push(`${pairing} (advisor ${advisor}, main model ${main})`)
      if (!reasons.length) return null
      return {
        severity: 'warn',
        title: 'The configured advisor will not run',
        detail:
          `${reasons.join('; ')}. Claude Code sends requests without an advisor in these cases, so the ` +
          'setting costs nothing and does nothing. Subagents check the pairing against their own model.',
        doc: `${DOCS.advisor}#choose-an-advisor-model`,
      }
    },
  },
]
