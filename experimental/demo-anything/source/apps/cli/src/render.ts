/**
 * A take into a film. A web take (`frames/`, `frames.txt`, `timeline.json`, `take.json`) gets
 * the whole edit: the pointer, the camera and the cuts planned from its timeline. A twin take
 * (`twin.json`) is already filmed through twin's own camera and gets the captions and the title.
 * Either way a film can be cut again with other settings without filming again.
 */
import { join } from 'node:path'

import type { Browser } from 'playwright'

import type { CaptionLife, Edit, Mark } from '@demo/contracts'
import type { CaptionSprite, Overlay, Span } from '@demo/core'
import {
  LIFE_DEFAULTS,
  buildGraph,
  buildOverlayGraph,
  captionsOf,
  chaptersText,
  filmTime,
  frameOf,
  planCamera,
  placeCaptions,
  planEdit,
  resolveEdit,
} from '@demo/core'

import { drawCaption, drawPointer, drawRipple, drawStage, drawTitle } from './assets.ts'
import { launch } from './browser.ts'
import type { Report } from './deliver.ts'
import { deliver } from './deliver.ts'
import { probe } from './ffmpeg.ts'
import type { Take } from './edit.ts'
import { readBase } from './edit.ts'
import { exists, readJson } from './sys.ts'

export type { Report } from './deliver.ts'

/** A twin take: the camera film twin made, and the marks timed on it. */
export interface TwinTake extends Take {
  readonly video: string
  readonly duration: number
  readonly marks: readonly Mark[]
}

interface Shown {
  readonly take: Take
  readonly marks: readonly Mark[]
  readonly spans: readonly Span[]
  readonly duration: number
  readonly life: CaptionLife
}

/** Each caption drawn at the film's size, with its film times and its sprite's measures. */
const drawCaptions = async (
  browser: Browser,
  dir: string,
  shown: Shown,
  film: { width: number; height: number },
): Promise<(CaptionSprite & { path: string })[]> => {
  const sprites: (CaptionSprite & { path: string })[] = []
  for (const [i, mark] of captionsOf(
    shown.marks,
    shown.spans,
    shown.duration,
    shown.life,
  ).entries()) {
    const path = join(dir, 'overlays', `caption-${i}.png`)
    const size = await drawCaption(browser, mark, film, path)
    sprites.push({ path, at: mark.at, end: mark.end, ...size })
  }
  return sprites
}

const drawTitleCard = async (
  browser: Browser,
  dir: string,
  shown: Shown,
  film: { width: number; height: number },
): Promise<Overlay[]> => {
  if (!shown.take.title) return []
  const path = join(dir, 'overlays', 'title.png')
  await drawTitle(browser, shown.take.title, film, path)
  return [{ path, at: 0, end: filmTime(shown.spans, shown.take.titleMs), place: 'full' }]
}

const renderWeb = async (dir: string, started: number, edit: Edit): Promise<Report> => {
  const base = await readBase(dir)
  const { timeline } = base
  const plan = resolveEdit(edit, base)
  const take: Take = {
    output: plan.output,
    titleMs: plan.titleMs,
    ...(plan.title ? { title: plan.title } : {}),
  }
  const spans = planEdit(timeline, plan.cuts)
  const camera = planCamera(timeline, plan.camera, plan.shots)
  const browser = await launch()
  try {
    const shown = { take, marks: plan.marks, spans, duration: timeline.duration, life: plan.life }
    const drawing = performance.now()
    const film = frameOf(timeline, take.output)
    const captions = await drawCaptions(browser, dir, shown, film)
    const request = { timeline, camera, frame: film, spans, captions, places: plan.places }
    const { frame, placed } = placeCaptions(request)
    const overlays: Overlay[] = captions.map((caption, i) => ({
      path: caption.path,
      at: caption.at,
      end: caption.end,
      place: 'bottom',
      ...(placed[i] ? { corner: { x: placed[i].x, y: placed[i].y } } : {}),
    }))
    const framed = frame.content.width < frame.width || frame.content.height < frame.height
    const stage = join(dir, 'overlays', 'stage.png')
    if (framed) await drawStage(browser, frame, stage)
    const graph = buildGraph({
      timeline,
      frame,
      ...(framed ? { stage } : {}),
      camera,
      spans,
      fps: take.output.fps,
      frames: join(dir, 'frames.txt'),
      pointer: await drawPointer(browser, timeline.scale, join(dir, 'overlays')),
      ripple: await drawRipple(browser, timeline.scale, take.output.fps, join(dir, 'overlays')),
      overlays: [...overlays, ...(await drawTitleCard(browser, dir, shown, film))],
    })
    return deliver({
      dir,
      graph,
      chapters: chaptersText(plan.marks, spans, timeline.duration),
      output: take.output,
      seconds: filmTime(spans, timeline.duration) / 1000,
      started,
      stages: { overlays: Math.round(performance.now() - drawing) },
      captions: placed.map((place) => place.place),
    })
  } finally {
    await browser.close()
  }
}

const renderTwin = async (dir: string, started: number): Promise<Report> => {
  const take = await readJson<TwinTake>(join(dir, 'twin.json'))
  const size = await probe(take.video)
  const browser = await launch()
  try {
    const shown = {
      take,
      marks: take.marks,
      spans: [],
      duration: take.duration,
      life: LIFE_DEFAULTS,
    }
    const drawing = performance.now()
    const captions = await drawCaptions(browser, dir, shown, size)
    const overlays: Overlay[] = [
      ...captions.map((c): Overlay => ({ path: c.path, at: c.at, end: c.end, place: 'bottom' })),
      ...(await drawTitleCard(browser, dir, shown, size)),
    ]
    const graph = buildOverlayGraph({ film: take.video, fps: take.output.fps, overlays })
    return deliver({
      dir,
      graph,
      chapters: chaptersText(take.marks, [], take.duration),
      output: take.output,
      seconds: take.duration / 1000,
      started,
      stages: { overlays: Math.round(performance.now() - drawing) },
    })
  } finally {
    await browser.close()
  }
}

/** Cuts a take into its film: by its own edit, with `edit`'s parts laid over it (web takes). */
export const render = async (dir: string, edit: Edit = {}): Promise<Report> => {
  const started = performance.now()
  const twin = exists(join(dir, 'twin.json'))
  return twin ? renderTwin(dir, started) : renderWeb(dir, started, edit)
}
