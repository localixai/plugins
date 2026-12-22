/**
 * test-anything's rules, sans I/O (LS-CORE-1): reading accessibility snapshots, choosing stable
 * locators, comparing checkpoints, the report and its page.
 */
export { lineage, normalizeSnapshot, parseLine } from './snapshot.ts'
export { candidates, describe, isWeak, withPosition } from './locator.ts'
export type { Pointed } from './locator.ts'
export { compareAria, compareCheckpoint, pixelDifference } from './checkpoint.ts'
export type { Difference } from './checkpoint.ts'
export { DEFAULT_BARS, buildReport, mergeBugs, sameFinding, similarity } from './report.ts'
export { detectedBug, detectionKey, unnamedControls } from './detect.ts'
export type { Detection } from './detect.ts'
export type { MergeBars, MergedBug, Report, ReportHead } from './report.ts'
export { renderHtml } from './html.ts'
export { CORE_DEVICES, DEVICE_GROUPS, PRESETS, resolveDevices, screenOf } from './devices.ts'
export type { DeviceGroup, Preset } from './devices.ts'
export { MIN_TARGET, geometryDetections } from './geometry.ts'
export type { GeometryFacts, GeometryOptions } from './geometry.ts'
export { renderSheet } from './sheet.ts'
export type { Sheet, SheetCell } from './sheet.ts'
export { pointsOf } from './point.ts'
export { findRefs } from './find.ts'
export { androidTree } from './android.ts'
export type { AndroidHandle } from './android.ts'
