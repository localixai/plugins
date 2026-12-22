/**
 * @demo/core: everything demo-anything decides, with no I/O — the scenario's meaning, the human
 * timing of each action, the camera, the edit and the ffmpeg graph. The CLI records and runs.
 */
export { parseScenario, parseStep, parseTarget } from './parse.ts'
export { glideMs, graphemes, typingDelays } from './human.ts'
export type { Ramp } from './ramp.ts'
export { ease, rampAt, rampExpr } from './ramp.ts'
export type { Camera, CameraOptions } from './camera.ts'
export { CAMERA_DEFAULTS, autoShots, cameraAt, planCamera } from './camera.ts'
export type { Crop, FitRequest, View } from './fit.ts'
export { cropBox, cuts, fitCrop, lineAtoms } from './fit.ts'
export type { Span } from './retime.ts'
export { EDIT_DEFAULTS, filmTime, filmTimeExpr, keepExpr, planEdit } from './retime.ts'
export type { Frame } from './frame.ts'
export { frameOf, withBand } from './frame.ts'
export type { Graph, GraphInput, Overlay, Sprite } from './graph.ts'
export { buildGraph, buildOverlayGraph, pointerRamp } from './graph.ts'
export { LIFE_DEFAULTS, captionLife, captionsOf, chaptersText } from './marks.ts'
export type { Resolved, TakeBase } from './edit.ts'
export { autoEdit, parseEdit, resolveEdit } from './edit.ts'
export type { CaptionSprite, Place, Placed, Placement, PlaceRequest } from './place.ts'
export {
  EDGE,
  SAMPLE_MS,
  glanceAt,
  guarded,
  inFilm,
  pillOf,
  placeCaptions,
  recordingAt,
  samplesOf,
} from './place.ts'
export type { OutputsInput } from './outputs.ts'
export { OUTPUT_LABELS, PALETTEGEN, PALETTEUSE, outputsGraph } from './outputs.ts'
