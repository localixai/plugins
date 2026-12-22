import assert from 'node:assert/strict'
import { test } from 'node:test'
import { usd } from '../lib/prices.mjs'
import { leftBy, replay, replayAll, RESERVE } from '../lib/replay.mjs'

const OPUS = 'claude-opus-5-5' // per million: $0.2 a cache read, $5 and $8 a 5-minute and a 1-hour write, $20 output
const HAIKU = 'claude-haiku-5-5' // $0.01 a cache read, and five times every price over 100K of prompt
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what ?? ''} ${a} vs ${b}`)

/** One request: `context` tokens, `fresh` of them written to the cache for an hour, the rest read from it. */
const ask = (context, { fresh = 0, out = 500, model = OPUS } = {}) => ({
  model,
  usage: { cache_read_input_tokens: context - fresh, cache_creation_input_tokens: fresh, cache_creation: { ephemeral_1h_input_tokens: fresh }, output_tokens: out },
})
const costOf = (r) => usd(r.usage, r.model).total

// A session that grows by 10K a request from 30K, 500 tokens out each.
const growing = (n, step = 10_000, start = 30_000, model = OPUS) =>
  Array.from({ length: n }, (_, i) => ask(start + i * step, { fresh: i ? step : start, model }))

test('a window the session never reaches changes nothing', () => {
  const r = replay(growing(50), 1_000_000, 40_000)
  assert.equal(r.compactions, 0)
  assert.equal(r.replayed, r.real)
  near(r.real, growing(50).reduce((n, x) => n + costOf(x), 0))
})

test('a smaller window compacts where the session passes it, and costs less over a long session', () => {
  const r = replay(growing(290, 3_000), 400_000, 40_000) // 30K to 897K
  // From 40K, 3K a request: past 367K every 110 requests or so.
  assert.equal(r.compactions, 2)
  assert.ok(r.peak <= 400_000 - RESERVE + 3_000)
  assert.ok(r.replayed < r.real * 0.75, `${r.replayed} vs ${r.real}`)
})

test('a compaction is not free: just past the point it costs more than it saves', () => {
  const s = growing(36) // to 380K: one compaction near the end
  const r = replay(s, 400_000, 40_000)
  assert.equal(r.compactions, 1)
  assert.ok(r.replayed > r.real)
})

test('a compaction costs a request that reads the context and writes a summary, then what is left written again', () => {
  // Past the point (367K) at the second request, which then carries 50K: 15K of it still in the cache.
  const r = replay([ask(360_000), ask(370_000, { fresh: 10_000 })], 400_000, 50_000)
  const summary = (370_000 * 0.2 + (21_000 / 3.5) * 20) / 1e6
  near(r.replayed, costOf(ask(360_000)) + summary + (15_000 * 0.2 + 35_000 * 8 + 500 * 20) / 1e6)
})

test('a real compaction compacts the replayed session too', () => {
  const s = [...growing(40), ...growing(10, 10_000, 35_000)]
  const r = replay(s, 1_000_000, 35_000)
  assert.equal(r.replayed, r.real)
})

test('a request that came back to a cold cache saves at the price it wrote its context for, not at a cache read', () => {
  // The second request compacts to 50K. The third grew by 10K: 60K of 380K, whether the cache is warm or gone.
  const start = [ask(360_000), ask(370_000, { fresh: 10_000 })]
  const third = (s) => replay([...start, s], 400_000, 50_000).replayed - replay(start, 400_000, 50_000).replayed
  near(third(ask(380_000, { fresh: 10_000 })), (50_000 * 0.2 + 10_000 * 8 + 500 * 20) / 1e6, 'warm')
  near(third(ask(380_000, { fresh: 380_000 })), (60_000 * 8 + 500 * 20) / 1e6, 'cold')
})

test('a prompt that is no longer long pays the short prompt’s prices', () => {
  // Haiku 5.5 charges five times as much for every token of a prompt over 100K, the output included.
  const start = [ask(120_000, { model: HAIKU }), ask(170_000, { fresh: 50_000, model: HAIKU })]
  const next = ask(172_000, { fresh: 2_000, model: HAIKU })
  const last = replay([...start, next], 200_000, 30_000).replayed - replay(start, 200_000, 30_000).replayed
  near(last, (30_000 * 0.01 + 2_000 * 0.2 + 500 * 0.5) / 1e6)
  near(costOf(next), (170_000 * 0.05 + 2_000 * 1 + 500 * 2.5) / 1e6)
})

test('a session resumed with a whole conversation is not compacted on every request', () => {
  const resumed = growing(150, 500, 380_000)
  const [, left] = leftBy([{ usage: growing(60), left: [50_000, 60_000, 40_000] }, { usage: resumed, left: [] }])
  assert.equal(left, 50_000)
  assert.equal(replay(resumed, 300_000, left).compactions, 1)
  // Whatever it is told a compaction leaves, the next one is half a window away at least.
  assert.ok(replay(resumed, 300_000, 388_000).compactions <= 2)
})

test('what a compaction leaves: the session’s own median, else the usual one here, else a usual first request and a summary', () => {
  const at = (context, left = []) => ({ usage: growing(3, 1000, context), left })
  assert.deepEqual(leftBy([at(30_000, [90_000, 110_000, 100_000]), at(30_000, [50_000]), at(30_000), at(400_000)]), [100_000, 50_000, 100_000, 100_000])
  assert.deepEqual(leftBy([at(30_000), at(40_000), at(400_000)]), [60_000, 60_000, 60_000])
  assert.deepEqual(leftBy([]), [])
})

test('the share saved is of all the cost, the subagents’ included, and 0 where nothing cost anything', () => {
  const usage = growing(290, 3_000)
  const [alone] = replayAll([{ usage, left: [40_000], agents: 0 }], [400_000])
  const [half] = replayAll([{ usage, left: [40_000], agents: alone.real }], [400_000])
  assert.ok(alone.saved > 0.25)
  near(half.saved, alone.saved / 2)
  assert.deepEqual([alone.sessions, alone.touched, alone.compactions], [1, 1, 2])
  assert.equal(replayAll([], [400_000])[0].saved, 0)
})

test('a model without a price costs nothing and saves nothing', () => {
  const r = replay(growing(90, 10_000, 30_000, 'some-other-model'), 400_000, 40_000)
  assert.deepEqual([r.real, r.replayed], [0, 0])
})

test('a request that wrote for 5 minutes and for an hour writes the replayed context in the same shares', () => {
  const mixed = { model: OPUS, usage: { cache_creation_input_tokens: 370_000, cache_creation: { ephemeral_5m_input_tokens: 277_500, ephemeral_1h_input_tokens: 92_500 }, output_tokens: 0 } }
  const r = replay([ask(360_000), mixed], 400_000, 50_000)
  const summary = (370_000 * 0.2 + (21_000 / 3.5) * 20) / 1e6
  near(r.replayed, costOf(ask(360_000)) + summary + (15_000 * 0.2 + 35_000 * (0.75 * 5 + 0.25 * 8)) / 1e6)
  // A request that wrote nothing: the 5-minute price.
  const none = replay([ask(360_000), ask(370_000)], 400_000, 50_000)
  near(none.replayed, costOf(ask(360_000)) + summary + (15_000 * 0.2 + 35_000 * 5 + 500 * 20) / 1e6)
})

test('a session whose first request carries no context replays as it was', () => {
  const r = replay([ask(0), ...growing(3)], 1_000_000, 40_000)
  assert.equal(r.compactions, 0)
  near(r.replayed, r.real)
  assert.equal(r.peak, 50_000)
})
