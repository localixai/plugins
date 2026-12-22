/**
 * Waiting by condition, never by a still screen: a cursor or a spinner keeps pixels moving, but
 * the accessibility tree stops changing when the app is done. `settle` reads until a value holds
 * still for `quietMs`; `retry` reads until a check passes. Both give up at a cap and say so.
 */

import { sleep } from './sys.ts'

const SAMPLE_MS = 250

/** The value once it has not changed for `quietMs`, or the last one read at `capMs`. */
export async function settle(
  read: () => Promise<string>,
  quietMs = 1000,
  capMs = 6000,
): Promise<string> {
  const start = Date.now()
  let last = await read()
  let since = Date.now()
  while (Date.now() - start < capMs) {
    await sleep(SAMPLE_MS)
    const now = await read()
    if (now !== last) {
      last = now
      since = Date.now()
    } else if (Date.now() - since >= quietMs) return last
  }
  return last
}

/** Reads until `check` passes; returns the last failure's message when the time runs out. */
export async function retry(
  check: () => Promise<{ ok: boolean; message: string }>,
  timeoutMs: number,
): Promise<{ ok: boolean; message: string }> {
  const start = Date.now()
  let result = await check()
  while (!result.ok && Date.now() - start < timeoutMs) {
    await sleep(SAMPLE_MS)
    result = await check()
  }
  return result
}
