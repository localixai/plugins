// Pure audit rules. Each rule reads a snapshot (see collect.mjs) and returns a finding or null.
// Nothing here touches the disk, so every rule is unit-testable on a fixture snapshot. The rules
// live by area in lib/rules/; this file runs them.
//
// A finding: { id, severity: 'error'|'warn'|'info', title, detail, doc, fixes?: Fix[] }
// A Fix is one of:
//   { scope, inPlace?, ops: [{ op: 'set'|'unset'|'add'|'dropHooks', key, value|values|matcher }] }
//   { scope, template }                                                 copy templates/agents/<template>.md
//   { scope, script }                                                   copy templates/<script>, executable
// `inPlace` marks a fix about a value found in that scope: it cannot be moved to another one.

import { advisorRules } from './rules/advisor.mjs'
import { cacheRules } from './rules/cache.mjs'
import { compareVersions } from './rules/common.mjs'
import { compactRules } from './rules/compact.mjs'
import { configRules } from './rules/config.mjs'
import { contextRules } from './rules/context.mjs'
import { modelRules } from './rules/models.mjs'
import { promptRules } from './rules/prompts.mjs'

export { compareVersions, mainModel, modelFamily, parseModel } from './rules/common.mjs'
export { pairingProblem } from './rules/advisor.mjs'

const RULES = [...compactRules, ...modelRules, ...advisorRules, ...cacheRules, ...contextRules, ...promptRules, ...configRules]

const EMPTY = { user: {}, project: {}, local: {}, managed: {} }

export function runRules(snapshot) {
  // A snapshot without managed settings (an older caller, a test) reads as having none.
  const s = { ...snapshot, settings: { ...EMPTY, ...snapshot.settings } }
  const findings = []
  for (const rule of RULES) {
    // `since` and `until` bound the releases a rule is about. An unknown version reads as the current one.
    if (rule.since && s.version && compareVersions(s.version, rule.since) < 0) continue
    if (rule.until && (!s.version || compareVersions(s.version, rule.until) >= 0)) continue
    const f = rule.run(s)
    if (f) findings.push({ id: rule.id, ...f })
  }
  const order = { error: 0, warn: 1, info: 2 }
  return findings.sort((a, b) => order[a.severity] - order[b.severity])
}

export const ruleIds = RULES.map((r) => r.id)
