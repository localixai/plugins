/**
 * test-anything's rules, sans I/O (LS-CORE-1): reading accessibility snapshots, choosing stable
 * locators, comparing checkpoints, the personas and their prompt, the report and its page.
 */
export { lineage, normalizeSnapshot, parseLine } from './snapshot.ts'
export { candidates, describe, isWeak, withPosition } from './locator.ts'
export type { Pointed } from './locator.ts'
export { compareAria, compareCheckpoint, pixelDifference } from './checkpoint.ts'
export type { Difference } from './checkpoint.ts'
export { PERSONAS, findPersona, personaPrompt } from './personas.ts'
export type { Persona } from './personas.ts'
export {
  DEFAULT_BARS,
  NO_MODEL,
  buildReport,
  mergeBugs,
  sameFinding,
  similarity,
} from './report.ts'
export { detectedBug, detectionKey, unnamedControls } from './detect.ts'
export type { Detection } from './detect.ts'
export type { MergeBars, MergedBug, Report, ReportHead } from './report.ts'
export { renderHtml } from './html.ts'
