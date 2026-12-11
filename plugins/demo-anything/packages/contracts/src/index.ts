/**
 * The shapes every workspace agrees on: a scenario (what to film), the timeline a recording
 * leaves behind (what happened, when and where), and the result type both report with.
 */
export type { Result } from './result.ts'
export { ok, err } from './result.ts'
export type { Scenario, Step, StepName, Target, Viewport, Output, Aspect } from './scenario.ts'
export { STEP_NAMES, ASPECTS, TARGET_KEYS } from './scenario.ts'
export type { Timeline, TimelineEvent, Box, Point, Mark, Layout, Glance } from './timeline.ts'
export type { CameraTaste, CaptionLife, CaptionPlace, CutTaste, Edit, ShotPlan } from './edit.ts'
export { CAPTION_PLACES } from './edit.ts'
