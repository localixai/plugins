/**
 * Reads `demo.json` from disk and parses it, or says every problem at once. An address with no
 * scheme is a file beside the scenario.
 */
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import type { Scenario } from '@demo/contracts'
import { parseScenario } from '@demo/core'
import { readText } from './sys.ts'

export const readScenario = async (path: string): Promise<Scenario> => {
  const text = await readText(path)
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (error) {
    throw new Error(`${path}: not JSON (${(error as Error).message})`, { cause: error })
  }
  const parsed = parseScenario(raw)
  if (!parsed.ok) throw new Error(`${path}:\n  ${parsed.error.join('\n  ')}`)
  const { url } = parsed.value
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return parsed.value
  return { ...parsed.value, url: pathToFileURL(resolve(dirname(path), url)).href }
}
