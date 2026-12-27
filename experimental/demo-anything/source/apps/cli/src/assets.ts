/**
 * The pictures laid over a film, drawn by Chromium so they look like the web they sit on: the
 * pointer, the ripple a click leaves (one PNG per frame), each caption as a pill set in Inter,
 * the title card, and the stage the recording sits on when it does not fill the film. All with
 * transparency, at the pixel size they are used at.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import type { Browser } from 'playwright'

import type { Sprite } from '@demo/core'
import { readFile } from 'node:fs/promises'
import { write } from './sys.ts'

/** Inter, inlined: a page made by `setContent` may not load a `file://` font. */
const FONT = `data:font/woff2;base64,${(await readFile(new URL('../assets/inter.woff2', import.meta.url))).toString('base64')}`

/** The pointer: a macOS-like arrow, white with a dark edge and a soft shadow, 22 px tall. */
const ARROW = `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="26" viewBox="-2 -2 22 26">
<filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="1" stdDeviation="1.1" flood-opacity=".45"/></filter>
<path filter="url(#s)" d="M0 0 L0 17.5 L4.4 13.4 L7.4 20.2 L10.4 18.9 L7.5 12.3 L13.3 12.3 Z" fill="#fff" stroke="#111" stroke-width="1.25" stroke-linejoin="round"/></svg>`

const shoot = async (
  browser: Browser,
  html: string,
  size: { width: number; height: number; scale: number },
  out: string,
): Promise<{ width: number; height: number }> => {
  const page = await browser.newPage({
    viewport: { width: Math.ceil(size.width), height: Math.ceil(size.height) },
    deviceScaleFactor: size.scale,
  })
  await page.setContent(`<!doctype html><html><head><style>
    @font-face { font-family: Inter; src: url(${FONT}) format('woff2'); font-weight: 100 900; }
    html, body { margin: 0; background: transparent; }
  </style></head><body>${html}</body></html>`)
  await page.evaluate(() => document.fonts.ready)
  const box = await page.locator('#it').boundingBox()
  if (!box) throw new Error('nothing drawn')
  await page.locator('#it').screenshot({ path: out, omitBackground: true })
  await page.close()
  return { width: Math.round(box.width * size.scale), height: Math.round(box.height * size.scale) }
}

export const drawPointer = async (
  browser: Browser,
  scale: number,
  dir: string,
): Promise<Sprite> => {
  const path = join(dir, 'pointer.png')
  const size = await shoot(
    browser,
    `<div id="it" style="display:inline-block;line-height:0">${ARROW}</div>`,
    { width: 40, height: 40, scale },
    path,
  )
  return { path, ...size, tipX: 2 * scale, tipY: 2 * scale }
}

/** A click's ripple: a ring that grows and fades over 0.45 s, as PNG frames at `fps`. */
export const drawRipple = async (
  browser: Browser,
  scale: number,
  fps: number,
  dir: string,
): Promise<{ pattern: string; size: number }> => {
  const css = 72
  const size = css * scale
  const frames = Math.round(0.45 * fps)
  const rippleDir = join(dir, 'ripple')
  mkdirSync(rippleDir, { recursive: true })
  const page = await browser.newPage()
  const urls = await page.evaluate(
    (spec) => {
      const { size: side, frames: count, scale: k } = spec
      const canvas = document.createElement('canvas')
      canvas.width = side
      canvas.height = side
      const g = canvas.getContext('2d')
      if (!g) return []
      return Array.from({ length: count }, (_, i) => {
        const u = i / (count - 1)
        const grow = 1 - (1 - u) ** 3
        g.clearRect(0, 0, side, side)
        g.beginPath()
        g.arc(side / 2, side / 2, (7 + 26 * grow) * k, 0, Math.PI * 2)
        g.fillStyle = `rgba(255,255,255,${0.16 * (1 - u)})`
        g.fill()
        g.lineWidth = 2.2 * k
        g.strokeStyle = `rgba(255,255,255,${0.85 * (1 - u) ** 1.5})`
        g.stroke()
        return canvas.toDataURL('image/png')
      })
    },
    { size, frames, scale },
  )
  await page.close()
  await Promise.all(
    urls.map((url, i) =>
      write(
        join(rippleDir, `${String(i).padStart(3, '0')}.png`),
        Buffer.from(url.split(',')[1] ?? '', 'base64'),
      ),
    ),
  )
  return { pattern: join(rippleDir, '%03d.png'), size }
}

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"]/g, (ch) => `&#${ch.codePointAt(0)};`)

/** Each mark's look: a caption is a quiet pill; a chapter title is larger and set apart. */
const LOOKS = {
  caption: (unit: number) =>
    `font:500 ${unit}px/1.3 Inter;color:#f4f4f5;background:rgba(18,18,20,.88);` +
    `padding:${unit * 0.5}px ${unit * 0.85}px;border-radius:${unit * 0.6}px;` +
    `box-shadow:0 ${unit * 0.15}px ${unit * 0.8}px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.08)`,
  chapter: (unit: number) =>
    `font:650 ${unit * 1.2}px/1.25 Inter;letter-spacing:-.01em;color:#fff;background:rgba(18,18,20,.92);` +
    `padding:${unit * 0.55}px ${unit}px;border-radius:${unit * 0.6}px;` +
    `box-shadow:0 ${unit * 0.15}px ${unit * 0.8}px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,255,255,.12)`,
} as const

export const drawCaption = async (
  browser: Browser,
  mark: { kind: keyof typeof LOOKS; text: string },
  film: { width: number; height: number },
  out: string,
): Promise<{ width: number; height: number; inset: number }> => {
  const unit = Math.round(Math.min(film.width, film.height) * 0.034)
  const max = Math.round(film.width * 0.84)
  const pill = `<div style="max-width:${max}px;text-align:center;${LOOKS[mark.kind](unit)}">${escapeHtml(mark.text)}</div>`
  const html = `<div id="it" style="display:inline-block;padding:${unit}px">${pill}</div>`
  const size = await shoot(
    browser,
    html,
    { width: film.width, height: film.height / 2, scale: 1 },
    out,
  )
  // The sprite keeps `unit` of clear room around the pill for its shadow.
  return { ...size, inset: unit }
}

/** The title card: the film's whole frame, dark, the title in the middle. */
export const drawTitle = (
  browser: Browser,
  title: string,
  film: { width: number; height: number },
  out: string,
): Promise<{ width: number; height: number }> => {
  const unit = Math.round(Math.min(film.width, film.height) * 0.06)
  const html = `<div id="it" style="width:${film.width}px;height:${film.height}px;display:flex;align-items:center;justify-content:center;background:radial-gradient(120% 90% at 50% 40%,#1b1c20 0%,#0a0a0b 70%)">
    <div style="font:650 ${unit}px/1.15 Inter;letter-spacing:-.02em;color:#fafafa;text-align:center;max-width:80%">${escapeHtml(title)}</div></div>`
  return shoot(browser, html, { width: film.width, height: film.height, scale: 1 }, out)
}

/**
 * The stage: the film's ground around a recording smaller than the film, laid over it. A soft
 * dark gradient with a window-shaped hole: the recording shows through with rounded corners, a
 * hairline edge and a shadow, so the margin reads as a frame rather than a black void.
 */
export const drawStage = (
  browser: Browser,
  frame: {
    width: number
    height: number
    content: { width: number; height: number; x: number; y: number }
  },
  out: string,
): Promise<{ width: number; height: number }> => {
  const { width, height, content: c } = frame
  const r = Math.round(Math.min(c.width, c.height) * 0.022)
  const blur = Math.round(Math.min(width, height) * 0.03)
  const hole = `<rect x="${c.x}" y="${c.y}" width="${c.width}" height="${c.height}" rx="${r}"/>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
<defs>
<radialGradient id="g" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="#18191c"/><stop offset="1" stop-color="#0c0c0d"/></radialGradient>
<mask id="m"><rect width="${width}" height="${height}" fill="#fff"/><g fill="#000">${hole}</g></mask>
<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${blur}"/></filter>
</defs>
<g mask="url(#m)">
<rect width="${width}" height="${height}" fill="url(#g)"/>
<g filter="url(#b)" opacity=".7" transform="translate(0 ${Math.round(blur * 0.5)})" fill="#000">${hole}</g>
</g>
<g fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="1.5">${hole}</g>
</svg>`
  const html = `<div id="it" style="width:${width}px;height:${height}px;line-height:0">${svg}</div>`
  return shoot(browser, html, { width, height, scale: 1 }, out)
}
