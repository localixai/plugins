/**
 * The phone pass with no model: the start page at 390×844 shows what only a phone shows (the
 * shop's banner wider than the screen), each finding once, with an id of its own.
 */
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { phonePass } from '../src/phone-pass.ts'
import type { Shop } from './support/shop.ts'
import { startShop } from './support/shop.ts'

let shop: Shop
let dir: string

beforeAll(async () => {
  shop = await startShop()
  dir = mkdtempSync(join(tmpdir(), 'ta-phone-'))
})

afterAll(() => {
  shop.stop()
  rmSync(dir, { recursive: true, force: true })
})

test('the start page at a phone width shows the overflow a laptop does not', async () => {
  const target = {
    driver: 'web',
    address: shop.url,
    viewport: { width: 1280, height: 800 },
  } as const
  const run = await phonePass(target, [], dir)
  const titles = run.bugs.map((bug) => bug.title)
  expect(titles.some((title) => title.includes('px wide on a 390 px screen'))).toBe(true)
  expect(titles).toContain('Control without an accessible name: textbox with no name')
  expect(new Set(run.bugs.map((bug) => bug.id)).size).toBe(run.bugs.length)
  expect([run.turns, run.costUsd]).toEqual([0, 0])
}, 60_000)
