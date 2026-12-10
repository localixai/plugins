/**
 * The web driver end to end with no model: a path recorded by refs replays green, twice the same,
 * and fails at the exact step against a regression (a changed price, a renamed button).
 */
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { Flow, Step, Target } from '@test-anything/contracts'
import { describe as say, isWeak } from '@test-anything/core'

import { replay } from '../src/replay.ts'
import { openSession } from '../src/session.ts'
import type { Shop } from './support/shop.ts'
import { refsOf, startShop } from './support/shop.ts'

let shop: Shop
const dir = mkdtempSync(join(tmpdir(), 'ta-web-'))
const file = join(dir, 'path.flow.json')

async function record(target: Target): Promise<Step[]> {
  const session = await openSession(target, {})
  const steps: Step[] = [await session.act({ action: 'open', value: target.address })]
  const pick = async (role: string, name: string, at = 0): Promise<string> =>
    refsOf((await session.observe()).tree, role, name)[at] ?? ''
  steps.push(await session.act({ action: 'click', ref: await pick('button', 'Add to cart', 0) }))
  steps.push(await session.act({ action: 'click', ref: await pick('button', 'Add to cart', 0) }))
  steps.push(await session.act({ action: 'click', ref: await pick('link', 'Cart (2)') }))
  steps.push(await session.act({ action: 'click', ref: await pick('button', 'Checkout') }))
  steps.push(
    await session.act({ action: 'fill', ref: await pick('textbox', 'Email'), value: 'abc' }),
  )
  await session.close()
  return steps
}

beforeAll(async () => {
  shop = await startShop()
  const target: Target = {
    driver: 'web',
    address: shop.url,
    viewport: { width: 1280, height: 800 },
  }
  const flow: Flow = {
    format: 'test-anything/flow@1',
    name: 'path',
    persona: 'test',
    target,
    steps: await record(target),
  }
  await Bun.write(file, JSON.stringify(flow))
}, 60_000)

afterAll(() => shop.stop())

test('a repeated name is scoped by its named container, not by position', async () => {
  const flow = (await Bun.file(file).json()) as Flow
  const add = flow.steps[1]?.locator
  expect(add && say(add)).toBe('button "Add to cart" in article "Coffee mug"')
  expect(flow.steps.every((step) => step.locator === undefined || !isWeak(step.locator))).toBe(true)
  expect(flow.steps[3]?.checkpoint.aria).toContain('$24.00')
  expect(flow.steps[3]?.checkpoint.aria).toContain('Total: $12.00')
})

type Results = Awaited<ReturnType<typeof replay>>

/** A replay's result without its timings, which differ run to run. */
const timeless = (list: Results): unknown[] =>
  list.map((result) => ({
    ...result,
    ms: 0,
    detected: result.detected.map((bug) => ({ ...bug, evidence: { ...bug.evidence, atMs: 0 } })),
  }))

test('the flow replays green, the same twice', async () => {
  const options = {
    files: [file],
    update: false,
    screenshots: false,
    out: join(dir, 'r'),
    timeoutMs: 5000,
  }
  const first = await replay(options)
  const second = await replay(options)
  expect(first[0]?.passed).toBe(true)
  expect(timeless(second)).toEqual(timeless(first))
  expect(first[0]?.detected.map((bug) => bug.title)).toEqual([
    'Control without an accessible name: textbox with no name',
    'Link to a page that does not exist: 404 GET /shipping.html',
  ])
}, 60_000)

test('a changed price fails at the first step that shows it', async () => {
  const regressed = await startShop('price')
  const [result] = await replay({
    files: [file],
    base: regressed.url,
    update: false,
    screenshots: false,
    out: join(dir, 'p'),
    timeoutMs: 2000,
  })
  regressed.stop()
  expect(result?.failure?.step).toBe(1)
  expect(result?.failure?.message).toContain('$13.00')
}, 60_000)

test('a renamed button fails at the click that needs it', async () => {
  const regressed = await startShop('rename')
  const [result] = await replay({
    files: [file],
    base: regressed.url,
    update: false,
    screenshots: false,
    out: join(dir, 'n'),
    timeoutMs: 2000,
  })
  regressed.stop()
  expect(result?.failure?.step).toBe(4)
}, 60_000)
