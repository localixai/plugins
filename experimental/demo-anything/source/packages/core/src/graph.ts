/**
 * The ffmpeg filter graph that turns the raw frames into the film, as text: the pointer drawn
 * gliding over the frames with a ripple at each click, the camera's crop applied per frame with
 * sub-pixel precision (a per-frame `scale` then an exact `crop`, both from the frame's clock, so a
 * slow zoom never steps), dead time cut or sped up, the
 * result scaled into the film's frame, and the captions laid over in film time. Pure: the
 * adapter supplies the files and runs it.
 */
import type { Timeline } from '@demo/contracts'

import type { Camera } from './camera.ts'
import type { Frame } from './frame.ts'
import type { Ramp, RampStep } from './ramp.ts'
import { rampExpr } from './ramp.ts'
import type { Span } from './retime.ts'
import { filmTimeExpr, keepExpr } from './retime.ts'

/** A picture laid over the film: its file, its size in pixels and, for the pointer, its tip. */
export interface Sprite {
  readonly path: string
  readonly width: number
  readonly height: number
  readonly tipX: number
  readonly tipY: number
}

/**
 * A picture shown over the film from `at` to `end` (film ms): at the frame's bottom, over all of
 * it, or with its top-left corner at `corner` (film pixels) when the caption planner chose one.
 */
export interface Overlay {
  readonly path: string
  readonly at: number
  readonly end: number
  readonly place: 'bottom' | 'full'
  readonly corner?: { readonly x: number; readonly y: number }
}

export interface GraphInput {
  readonly timeline: Timeline
  readonly frame: Frame
  readonly camera: Camera
  readonly spans: readonly Span[]
  readonly fps: number
  /** The raw frames, as an ffconcat list of stills with their durations. */
  readonly frames: string
  readonly pointer: Sprite
  /** A ripple's frames (`%03d` in the path) and the size of one, centred on the click. */
  readonly ripple: { readonly pattern: string; readonly size: number }
  readonly overlays: readonly Overlay[]
  /**
   * The stage laid over the film when the recording does not fill it: a picture of the film's
   * size with a hole where the recording sits (`drawStage`). Absent, the margin is plain dark.
   */
  readonly stage?: string
}

export interface Graph {
  /** Every input's arguments, in order; input 0 is the frames. */
  readonly inputs: readonly (readonly string[])[]
  readonly graph: string
  /** The composed film, 4:4:4 BT.709: what `outputsGraph` takes. */
  readonly label: string
}

const sec = (ms: number): string => (ms / 1000).toFixed(4)

/** The pointer's path on one axis: from where it was to where each move took it, eased. */
export const pointerRamp = (timeline: Timeline, axis: 'x' | 'y'): Ramp => {
  const moves = timeline.events.flatMap((event) => ('from' in event ? [event] : []))
  const first = moves[0]
  const initial = first ? first.from[axis] : (axis === 'x' ? timeline.width : timeline.height) / 2
  let value = initial
  const steps: RampStep[] = moves.map((move) => {
    const step = { start: move.at, end: move.end, delta: move.to[axis] - value }
    value = move.to[axis]
    return step
  })
  return { initial, easing: 'cubic', steps }
}

const clicksOf = (timeline: Timeline): { at: number; x: number; y: number }[] =>
  timeline.events.flatMap((event) =>
    'point' in event ? [{ at: event.at, x: event.point.x, y: event.point.y }] : [],
  )

/**
 * The camera as two filters, both evaluated per frame: the whole recording scaled so the crop's
 * width becomes the film's, then the film-sized window cut out of it at the crop's corner. Cheaper
 * than a projective warp by an order of magnitude, and as sharp (one lanczos resample).
 */
const cameraFilter = (input: GraphInput): string => {
  const { camera, timeline, frame } = input
  const out = frame.content
  const width = `(${rampExpr(camera.width, 't', 1)})`
  const per = `${out.width}/${width}`
  const left = `((${rampExpr(camera.cx, 't', 1)})-${width}/2)*${per}`
  const top = `((${rampExpr(camera.cy, 't', 1)})-${width}*${timeline.height / timeline.width}/2)*${per}`
  const size = (side: number): string => `trunc(${side}*${timeline.width}/${width}+0.5)`
  return (
    `scale=w='${size(out.width)}':h='${size(out.height)}':eval=frame:flags=lanczos,` +
    `crop=${out.width}:${out.height}:x='${left}':y='${top}':exact=1`
  )
}

/**
 * Colours, said once: the film is composed in 4:4:4 BT.709 limited range, the space it is
 * delivered in. Chromium's JPEG frames (BT.601, full range) are converted on the way in; every
 * picture laid over (RGBA) is converted to the same space before it is laid, so no step falls
 * back to a default matrix and a white pointer stays the white the film shows.
 */
const TO_FILM = (from: string): string =>
  `scale=${from}out_range=tv:out_color_matrix=bt709,format=yuv444p`
const SPRITE = 'scale=out_range=tv:out_color_matrix=bt709,format=yuva444p'

/** Where each kind of overlay sits in the film's frame. */
const PLACES: { readonly [K in Overlay['place']]: string } = {
  bottom: 'x=(W-w)/2:y=H-h-H*0.045',
  full: 'x=0:y=0',
}

const overlayInputs = (
  input: Pick<GraphInput, 'fps' | 'overlays'>,
  first: number,
): { args: string[][]; chain: string[] } => {
  const args: string[][] = []
  const chain: string[] = []
  input.overlays.forEach((overlay, i) => {
    const length = Math.max(overlay.end - overlay.at, 200)
    args.push([
      '-loop',
      '1',
      '-framerate',
      String(input.fps),
      '-t',
      sec(length),
      '-i',
      overlay.path,
    ])
    const fade = Math.min(180, length / 3)
    const k = first + i
    const pos = overlay.corner
      ? `x=${overlay.corner.x}:y=${overlay.corner.y}`
      : PLACES[overlay.place]
    chain.push(
      `[${k}:v]format=rgba,fade=t=in:st=0:d=${sec(fade)}:alpha=1,${SPRITE},` +
        `fade=t=out:st=${sec(length - fade)}:d=${sec(fade)}:alpha=1,` +
        `setpts=PTS-STARTPTS+${sec(overlay.at)}/TB[o${i}]`,
      `[f${i}][o${i}]overlay=${pos}:eof_action=pass:format=yuv444[f${i + 1}]`,
    )
  })
  return { args, chain }
}

/** The whole graph: inputs in, the composed film (4:4:4, BT.709) out at `label`. */
export const buildGraph = (input: GraphInput): Graph => {
  const { timeline, frame, pointer, ripple, fps } = input
  const s = timeline.scale
  const clicks = clicksOf(timeline)
  const inputs: string[][] = [
    ['-f', 'concat', '-safe', '0', '-i', input.frames],
    ['-loop', '1', '-framerate', String(fps), '-i', pointer.path],
    ...clicks.map(() => ['-framerate', String(fps), '-i', ripple.pattern]),
  ]
  // Colours are converted once per captured frame, and dead time dropped before any overlay.
  const chain: string[] = [
    `[0:v]${TO_FILM('in_range=pc:in_color_matrix=bt601:')},fps=${fps},select='${keepExpr(input.spans)}'[b0]`,
  ]
  clicks.forEach((click, i) => {
    const r = ripple.size / 2
    chain.push(
      `[${2 + i}:v]format=rgba,${SPRITE},setpts=PTS-STARTPTS+${sec(click.at)}/TB[r${i}]`,
      `[b${i}][r${i}]overlay=x=${(click.x * s - r).toFixed(1)}:y=${(click.y * s - r).toFixed(1)}` +
        `:eof_action=pass:format=yuv444[b${i + 1}]`,
    )
  })
  const px = rampExpr(pointerRamp(timeline, 'x'), 't', s)
  const py = rampExpr(pointerRamp(timeline, 'y'), 't', s)
  chain.push(
    `[1:v]format=rgba,${SPRITE}[ptr]`,
    `[b${clicks.length}][ptr]overlay=x='${px}-${pointer.tipX}':y='${py}-${pointer.tipY}'` +
      `:shortest=1:format=yuv444[pointed]`,
    `[pointed]${cameraFilter(input)}[shot]`,
    `[shot]setpts='(${filmTimeExpr(input.spans)})/TB',fps=${fps},` +
      `pad=${frame.width}:${frame.height}:${frame.content.x}:${frame.content.y}:color=0x0a0a0b` +
      (input.stage ? '[padded]' : '[f0]'),
  )
  if (input.stage) {
    const k = inputs.length
    inputs.push(['-loop', '1', '-framerate', String(fps), '-i', input.stage])
    chain.push(
      `[${k}:v]format=rgba,${SPRITE}[stage]`,
      `[padded][stage]overlay=x=0:y=0:shortest=1:format=yuv444[f0]`,
    )
  }
  const overlays = overlayInputs(input, inputs.length)
  const last = input.overlays.length
  return {
    inputs: [...inputs, ...overlays.args],
    graph: [...chain, ...overlays.chain].join(';\n'),
    label: `[f${last}]`,
  }
}

/**
 * Overlays alone, over a film something else already shot and cut (a twin's camera film): the
 * same captions and title card, at the film's own size.
 */
export const buildOverlayGraph = (input: {
  readonly film: string
  readonly fps: number
  readonly overlays: readonly Overlay[]
}): Graph => {
  const overlays = overlayInputs(input, 1)
  const last = input.overlays.length
  return {
    inputs: [['-i', input.film], ...overlays.args],
    graph: [`[0:v]${TO_FILM('')},fps=${input.fps}[f0]`, ...overlays.chain].join(';\n'),
    label: `[f${last}]`,
  }
}
