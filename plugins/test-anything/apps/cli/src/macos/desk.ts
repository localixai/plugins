/**
 * The macOS desk: programs run in the guest with `twin exec`, and `agent-desktop` there reads and
 * drives an app's accessibility tree. Its JSON tree is written as the same text the web driver
 * reads (`- role "name" [ref=eN]: value`), so locators and checkpoints work the same way. The twin
 * is prepared beforehand: agent-desktop installed at `/usr/local/bin`, its grants given.
 */
import type { Locator } from '@test-anything/contracts'

import type { Desk, DeskAction, Where } from '../desk/desk.ts'
import { StepError } from '../driver.ts'
import { crashLine } from '../desk/crash.ts'
import { goneTree } from '../desk/dumped.ts'
import { settle } from '../settle.ts'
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
async function exec(twin: string, args: readonly string[], timeoutMs = 30_000): Promise<string> {
  const ran = await run(['twin', 'exec', twin, '--timeout', String(timeoutMs), '--', ...args])
  const out = ran.stdout
  const err = ran.stderr
  if (ran.code !== 0 && out.trim() === '') throw new StepError(err.trim() || `${args[0]} failed`)
  return out
}

/** One agent-desktop command; its `data`, or a `StepError` with its message. */
async function agent(twin: string, args: readonly string[]): Promise<NonNullable<Reply['data']>> {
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
async function snapshot(
  twin: string,
  app: string,
): Promise<{ tree: string; refs: Map<string, string> }> {
  const data = await agent(twin, ['snapshot', '--app', app, '--compact'])
  if (data.tree === undefined) throw new StepError(`${app} has no window to read`)
  return render(data.tree)
}

/** find searches inside the app's window, so a locator `within` the window itself is that search. */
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
async function count(twin: string, app: string, locator: Locator): Promise<number> {
  const root =
    locator.within === undefined || locator.within.role === 'window'
      ? []
      : [
          '--root',
          await resolve(twin, app, { role: locator.within.role, name: locator.within.name }),
        ]
  const data = await agent(twin, [...query(app, locator), ...root, '--count'])
  return data.count ?? 0
}

/** The full ref of the element a locator names now. */
async function resolve(twin: string, app: string, locator: Locator): Promise<string> {
  const root =
    locator.within === undefined || locator.within.role === 'window'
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

type Perform = (
  twin: string,
  app: string,
  locator: Locator | undefined,
  value?: string,
) => Promise<void>

function need(locator: Locator | undefined, action: string): Locator {
  if (locator === undefined) throw new StepError(`${action} needs an element`)
  return locator
}

const on =
  (verb: string, rest: (value: string | undefined) => string[] = () => []): Perform =>
  async (twin, app, locator, value) => {
    await agent(twin, [verb, await resolve(twin, app, need(locator, verb)), ...rest(value)])
  }

const PERFORM: Record<DeskAction, Perform> = {
  back: () =>
    Promise.reject(new StepError('back: a desktop app has no history; press a key instead')),
  click: on('click'),
  // A SwiftUI field takes text only through its focus, which agent-desktop uses when headed.
  fill: async (twin, app, locator, value) => {
    await on('clear', () => ['--headed'])(twin, app, locator)
    await on('type', () => [value ?? '', '--headed'])(twin, app, locator)
  },
  select: on('select', (value) => [value ?? '']),
  check: (twin, app, locator, value) =>
    on(value === 'false' ? 'uncheck' : 'check')(twin, app, locator),
  press: async (twin, app, _locator, value) => {
    await agent(twin, ['press', value ?? 'return', '--app', app])
  },
}

const REPORTS = '$HOME/Library/Logs/DiagnosticReports'

/**
 * The guest's crash reports for an app (by its bundle id) written after `since` (seconds), each as
 * a finding's line. A report written as the app dies can lag a second behind.
 */
async function crashesSince(twin: string, bundle: string, since: number): Promise<string[]> {
  const listed = await exec(twin, [
    '/bin/sh',
    '-c',
    `for f in ${REPORTS}/*.ips; do [ -f "$f" ] && stat -f '%m %N' "$f"; done; true`,
  ])
  const found: string[] = []
  for (const entry of listed.split('\n')) {
    const [mtime, ...rest] = entry.trim().split(' ')
    const file = rest.join(' ')
    if (file === '' || Number(mtime) < since) continue
    const text = await exec(twin, ['/bin/cat', file])
    if ((text.split('\n', 1)[0] ?? '').includes(`"bundleID":"${bundle}"`))
      found.push(crashLine(bundle, text, file))
  }
  return found
}

/**
 * Quits the app if it runs, so every session starts it afresh as on the other systems: asked to
 * quit first, stopped after five seconds. What it saved on disk stays; `fresh` starts from a clean
 * twin.
 */
async function quit(twin: string, app: string): Promise<void> {
  const name = app.replaceAll('"', String.raw`\"`)
  await exec(twin, [
    '/bin/sh',
    '-c',
    `osascript -e 'tell application "${name}" to if it is running then quit' >/dev/null 2>&1; ` +
      `for i in 1 2 3 4 5 6 7 8 9 10; do [ "$(osascript -e 'application "${name}" is running')" = true ] || exit 0; sleep 0.5; done; ` +
      `pkill -9 -f "/${name}.app/Contents/MacOS/"; true`,
  ])
}

/** Whether the app with this bundle id runs in the guest now. */
async function running(twin: string, bundle: string): Promise<boolean> {
  const said = await exec(twin, [
    '/usr/bin/osascript',
    '-e',
    `application id "${bundle}" is running`,
  ])
  return said.trim() === 'true'
}

/** The desk for an app in a macOS twin. */
export async function macosDesk(where: Where): Promise<Desk> {
  const twin = where.twin
  const since = Number((await exec(twin, ['/bin/date', '+%s'])).trim())
  const seen = new Set<string>()
  let bundle = ''
  let alive = false
  return {
    async launch(app, prepare) {
      await quit(twin, app)
      // A crash leaves a "quit unexpectedly" dialog in front of the next session's app, and they
      // pile up; the crash is found from its report, so the twin is told to show none.
      await exec(twin, [
        '/usr/bin/defaults',
        'write',
        'com.apple.CrashReporter',
        'DialogType',
        '-string',
        'none',
      ])
      await exec(twin, ['/usr/bin/open', '-a', app])
      bundle = (
        await exec(twin, ['/usr/bin/osascript', '-e', `id of app "${app}"`]).catch(() => '')
      ).trim()
      await settle(
        async () => (await snapshot(twin, app).catch(() => ({ tree: '' }))).tree,
        500,
        15_000,
      )
      alive = bundle !== ''
      if (prepare !== undefined) await exec(twin, ['/bin/sh', '-c', prepare])
    },
    async problems(app) {
      if (bundle === '') return []
      const found = await crashesSince(twin, bundle, since)
      if (alive && !(await running(twin, bundle))) {
        alive = false
        found.push(`crash: ${app} stopped running with no step that closes it`)
      }
      const fresh = found.filter((crash) => !seen.has(crash))
      for (const crash of fresh) seen.add(crash)
      return fresh
    },
    tree: {
      snapshot: (app) =>
        snapshot(twin, app).catch((error: unknown) => {
          if (error instanceof Error && /No running application/.test(error.message))
            return goneTree(app)
          throw error
        }),
      count: (app, locator) => count(twin, app, locator),
      act: (app, action, locator, value) => PERFORM[action](twin, app, locator, value),
    },
    run: (command) => exec(twin, ['/bin/sh', '-c', command], 120_000),
  }
}
