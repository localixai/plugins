/**
 * Which system a twin runs, asked of twin itself (`twin list --json`), so an agent names only the
 * twin and the app. A machine attached by its screen (Windows, or one twin did not make) says
 * nothing true about its system, so it is named in `open` (`os`).
 */
import { SYSTEMS, type SystemName } from '@test-anything/contracts'

import { run } from '../sys.ts'

interface Listed {
  readonly name?: string
  readonly os?: string
  readonly engine?: string
}

const isSystem = (value: string | undefined): value is SystemName =>
  SYSTEMS.some((system) => system === value)

/** The twin's system, or why it cannot be told. */
export async function systemOf(
  twin: string,
  named: SystemName | undefined,
): Promise<{ system: SystemName } | { error: string }> {
  const ran = await run(['twin', 'list', '--json']).catch(() => undefined)
  if (ran === undefined || ran.code !== 0)
    return {
      error:
        'twin is not installed or did not answer: an app on a twin needs twin (see the skill, "Apps on other systems")',
    }
  let listed: Listed[]
  try {
    listed = JSON.parse(ran.stdout) as Listed[]
  } catch {
    return { error: `twin list --json did not answer JSON: ${ran.stdout.slice(0, 120)}` }
  }
  const found = listed.find((entry) => entry.name === twin)
  if (found === undefined)
    return {
      error: `no twin named ${twin}: twin list shows ${listed.map((e) => e.name).join(', ') || 'none'}`,
    }
  if (named !== undefined) return { system: named }
  if (found.engine === 'attach')
    return {
      error: `${twin} is attached by its screen: say its system with os (windows, linux, macos)`,
    }
  if (isSystem(found.os)) return { system: found.os }
  return {
    error: `${twin} runs ${found.os ?? 'an unknown system'}, which test-anything does not drive`,
  }
}
