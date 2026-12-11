/**
 * Starts the buggy-shop fixture on a free port for a test, optionally as a regression variant, and
 * finds refs in a snapshot by role and name, the way a tester reads them.
 */
import { join } from 'node:path'

import { parseLine } from '@test-anything/core'

const SCRIPT = join(import.meta.dir, '..', '..', '..', '..', 'scripts', 'serve-fixture.ts')

export interface Shop {
  readonly url: string
  stop(): void
}

export function startShop(variant = 'none'): Promise<Shop> {
  return startFixture('buggy-shop', variant)
}

/** Any fixture app of `fixtures/` on a free port. */
export async function startFixture(name: string, variant = 'none'): Promise<Shop> {
  const child = Bun.spawn(['bun', SCRIPT, name, '--port', '0', '--variant', variant], {
    stdout: 'pipe',
    stderr: 'inherit',
  })
  const reader = child.stdout.getReader()
  const { value } = await reader.read()
  const url = /(http:\/\/\S+)/.exec(new TextDecoder().decode(value))?.[1]
  if (url === undefined) throw new Error('the fixture did not start')
  return { url, stop: () => child.kill() }
}

/** The refs of elements with this role (and name), in document order. */
export function refsOf(tree: string, role: string, name?: string): string[] {
  return tree
    .split('\n')
    .map(parseLine)
    .filter((node) => node?.role === role && (name === undefined || node.name === name))
    .map((node) => node?.ref ?? '')
}
