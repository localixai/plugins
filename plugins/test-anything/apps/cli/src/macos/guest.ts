/**
 * Talking to a macOS twin: programs run in the guest with `twin exec`, and `agent-desktop` there
 * reads and drives an app's accessibility tree. Its JSON tree is written as the same text the web
 * driver reads (`- role "name" [ref=eN]: value`), so locators and checkpoints work the same way.
 */
import type { Locator } from '@test-anything/contracts'

import { StepError } from '../driver.ts'
import { run } from '../sys.ts'

const AGENT = '/usr/local/bin/agent-desktop'

interface AxNode {
  readonly role?: string
  readonly name?: string | null
  readonly value?: string | null
  readonly ref_id?: string | null
  readonly children?: readonly AxNode[]
}

interface Reply {
  readonly ok: boolean
  readonly data?: { tree?: AxNode; match?: { ref_id?: string | null }; count?: number }
  readonly error?: { message?: string }
}

/** A program's output in the guest, or a `StepError` with what it said. */
export async function exec(
  twin: string,
  args: readonly string[],
  timeoutMs = 30_000,
): Promise<string> {
  const ran = await run(['twin', 'exec', twin, '--timeout', String(timeoutMs), '--', ...args])
  const out = ran.stdout
  const err = ran.stderr
  if (ran.code !== 0 && out.trim() === '') throw new StepError(err.trim() || `${args[0]} failed`)
  return out
}

/** One agent-desktop command; its `data`, or a `StepError` with its message. */
export async function agent(
  twin: string,
  args: readonly string[],
): Promise<NonNullable<Reply['data']>> {
  const out = await exec(twin, [AGENT, ...args])
  let reply: Reply
  try {
    reply = JSON.parse(out) as Reply
  } catch {
    throw new StepError(`agent-desktop ${args[0]}: ${out.slice(0, 200)}`)
  }
  if (!reply.ok)
    throw new StepError(`agent-desktop ${args[0]}: ${reply.error?.message ?? 'failed'}`)
  return reply.data ?? {}
}

/** Direction marks macOS puts around numbers; invisible, and different between runs of the app. */
const clean = (text: string): string => text.replace(/[‎‏⁦-⁩]/g, '').trim()

const UNNAMED_GROUPS = new Set(['group', 'none', 'unknown'])

/** One node as a line, or undefined for an unnamed group that only holds others. */
function line(node: AxNode, depth: number): { text: string; short?: string } | undefined {
  const name = node.name ? clean(node.name) : ''
  const value = node.value ? clean(node.value) : ''
  const short = node.ref_id ? node.ref_id.split(':').pop() : undefined
  if (UNNAMED_GROUPS.has(node.role ?? '') && name === '' && short === undefined) return undefined
  const label = name === '' ? '' : ` ${JSON.stringify(name)}`
  const ref = short === undefined ? '' : ` [ref=${short}]`
  const shown = value === '' || value === name ? '' : `: ${value}`
  const text = `${'  '.repeat(depth)}- ${node.role ?? 'unknown'}${label}${ref}${shown}`
  return short === undefined ? { text } : { text, short }
}

/** The tree as text, and each short ref (`e6`) with the full ref agent-desktop takes. */
function render(root: AxNode): { tree: string; refs: Map<string, string> } {
  const lines: string[] = []
  const refs = new Map<string, string>()
  const walk = (node: AxNode, depth: number): void => {
    const own = line(node, depth)
    if (own !== undefined) lines.push(own.text)
    if (own?.short !== undefined && node.ref_id) refs.set(own.short, node.ref_id)
    for (const child of node.children ?? []) walk(child, own === undefined ? depth : depth + 1)
  }
  walk(root, 0)
  return { tree: lines.join('\n'), refs }
}

/** The app's window as a tree. */
export async function snapshot(
  twin: string,
  app: string,
): Promise<{ tree: string; refs: Map<string, string> }> {
  const data = await agent(twin, ['snapshot', '--app', app, '--compact'])
  if (data.tree === undefined) throw new StepError(`${app} has no window to read`)
  return render(data.tree)
}

function query(app: string, locator: { role: string; name?: string }): string[] {
  return [
    'find',
    '--app',
    app,
    '--role',
    locator.role,
    ...(locator.name === undefined ? [] : ['--name', locator.name, '--exact']),
  ]
}

/** How many elements a locator matches now (the container, when scoped, must match once). */
export async function count(twin: string, app: string, locator: Locator): Promise<number> {
  const root =
    locator.within === undefined
      ? []
      : [
          '--root',
          await resolve(twin, app, { role: locator.within.role, name: locator.within.name }),
        ]
  const data = await agent(twin, [...query(app, locator), ...root, '--count'])
  return data.count ?? 0
}

/** The full ref of the element a locator names now. */
export async function resolve(twin: string, app: string, locator: Locator): Promise<string> {
  const root =
    locator.within === undefined
      ? []
      : [
          '--root',
          await resolve(twin, app, { role: locator.within.role, name: locator.within.name }),
        ]
  const pick = locator.nth === undefined ? ['--first'] : ['--nth', String(locator.nth)]
  const data = await agent(twin, [...query(app, locator), ...root, ...pick])
  const ref = data.match?.ref_id
  if (!ref) throw new StepError(`no element ${locator.role} ${locator.name ?? ''} to act on`)
  return ref
}
