/** The question before a risky press: who may answer it, and how soon. */
import { afterEach, expect, setSystemTime, test } from 'bun:test'

import { askHands, dropHandsAsk, handsAskNow } from '../src/person.ts'

afterEach(() => {
  dropHandsAsk('s1')
  setSystemTime()
})

test('a press meant for what stood there before does not let the agent act', async () => {
  setSystemTime(1_000)
  const allowed = askHands('s1', 'Press “Submit” in Safari?', 'Press')
  setSystemTime(1_100)
  handsAskNow('s1')?.allow()
  expect(handsAskNow('s1')?.words).toBe('Press “Submit” in Safari?')
  setSystemTime(1_600)
  handsAskNow('s1')?.allow()
  expect(await allowed).toBe(true)
  expect(handsAskNow('s1')).toBeNull()
})

test('no is heard at once', async () => {
  const allowed = askHands('s1', 'Press “Delete” in Mail?', 'Press')
  handsAskNow('s1')?.refuse()
  expect(await allowed).toBe(false)
})

test('a new question answers the one before it no', async () => {
  const first = askHands('s1', 'Press “Send” in Mail?', 'Press')
  void askHands('s1', 'Press “Delete” in Mail?', 'Press')
  expect(await first).toBe(false)
  expect(handsAskNow('s1')?.words).toBe('Press “Delete” in Mail?')
})

test('a person who is away is waited for: the same question asked again is the one that stands', async () => {
  setSystemTime(1_000)
  const words = 'Press “Send” in Mail?'
  expect(await askHands('s1', words, 'Press', 0)).toBeNull()
  const stands = handsAskNow('s1')
  setSystemTime(2_000)
  const again = askHands('s1', words, 'Press')
  expect(handsAskNow('s1')).toBe(stands)
  stands?.allow()
  expect(await again).toBe(true)
})

test('what was said between two calls is heard by the next, and by none of a later turn', async () => {
  const words = 'Press “Send” in Mail?'
  setSystemTime(1_000)
  await askHands('s1', words, 'Press', 0)
  setSystemTime(2_000)
  handsAskNow('s1')?.allow()
  expect(await askHands('s1', words, 'Press')).toBe(true)
  await askHands('s1', words, 'Press', 0)
  setSystemTime(3_000)
  handsAskNow('s1')?.allow()
  dropHandsAsk('s1')
  expect(await askHands('s1', words, 'Press', 0)).toBeNull()
})
