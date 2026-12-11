/**
 * The Linux desk: an app on a Linux twin's desktop, through twin's agent in the guest (`twin sh`).
 * The tree comes from AT-SPI, read by a small Python program put into the guest (`atspi.ts`);
 * an element with no action of its own is pressed on the screen at its centre. Without AT-SPI for
 * Python the tester works by the screen, and the session says how to add it.
 */
import { rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { Desk, Tree, Where } from '../desk/desk.ts'
import { dumpedTree, goneTree, type OnHandle } from '../desk/dumped.ts'
import { key, tap } from '../desk/screen.ts'
import { StepError } from '../driver.ts'
import { settle } from '../settle.ts'
import { run, sleep } from '../sys.ts'
import { ATSPI_PROGRAM } from './atspi.ts'

const PROGRAM = '/tmp/test-anything-atspi.py'
const LOG = '/tmp/test-anything-app.log'
/** The desktop session's bus and display, which `twin sh` does not carry. */
const SESSION =
  'export DBUS_SESSION_BUS_ADDRESS=${DBUS_SESSION_BUS_ADDRESS:-unix:path=/run/user/$(id -u)/bus} DISPLAY=${DISPLAY:-:0};'

const NO_ATSPI =
  'this Linux twin has no AT-SPI for Python, so there is no tree: work by the screen, or add it with run: sudo apt-get install -y gir1.2-atspi-2.0'

const quote = (text: string): string => `'${text.replaceAll("'", "'\\''")}'`

async function sh(twin: string, command: string, timeoutMs = 30_000): Promise<string> {
  const ran = await run(['twin', 'sh', twin, '--timeout', String(timeoutMs), '--', command])
  if (ran.code !== 0) throw new StepError(ran.stderr.trim() || ran.stdout.trim() || 'failed')
  return ran.stdout
}

/** The name AT-SPI knows the app by: its program's name, without a path or arguments. */
export function appName(app: string): string {
  const program = app.trim().split(/\s+/)[0] ?? app
  return (program.split('/').at(-1) ?? program).replace(/\.desktop$/, '')
}

async function putProgram(twin: string): Promise<boolean> {
  const local = join(tmpdir(), `test-anything-atspi-${process.pid}.py`)
  await writeFile(local, ATSPI_PROGRAM)
  const ran = await run(['twin', 'put', twin, local, PROGRAM])
  await rm(local, { force: true })
  if (ran.code !== 0) throw new StepError(`twin put: ${ran.stderr.trim()}`)
  const probe = await run([
    'twin',
    'sh',
    twin,
    '--',
    `python3 -c 'import gi; gi.require_version("Atspi", "2.0")'`,
  ])
  return probe.code === 0
}

async function dump(twin: string, app: string): Promise<Tree> {
  const out = await sh(twin, `${SESSION} python3 ${PROGRAM} dump ${quote(appName(app))}`)
  const at = out.lastIndexOf('\nREFS ')
  const tree = at < 0 ? out.trim() : out.slice(0, at).trimEnd()
  const refs = at < 0 ? {} : (JSON.parse(out.slice(at + 6)) as Record<string, number[]>)
  return {
    tree,
    refs: new Map(Object.entries(refs).map(([ref, path]) => [ref, JSON.stringify(path)])),
  }
}

function actions(twin: string, app: () => string): OnHandle {
  return async (handle, action, value) => {
    if (handle === undefined) {
      if (action === 'back') throw new StepError('back: a desktop app has no back; press a key')
      await key(twin, value ?? 'return')
      return
    }
    const args = [PROGRAM, 'act', quote(appName(app())), quote(handle), action, quote(value ?? '')]
    const said = await sh(twin, `${SESSION} python3 ${args.join(' ')}`)
    const pressed = /TAP (\d+) (\d+)/.exec(said)
    if (pressed) await tap(twin, `${pressed[1]},${pressed[2]}`, 'screen')
    if (action === 'press') await key(twin, value ?? 'return')
  }
}

/**
 * Waits for the app to show on the accessibility bus, then for its tree to hold still. An app that
 * has not registered yet reads as no tree, which must not pass for a settled one.
 */
async function appeared(twin: string, app: string): Promise<void> {
  const deadline = Date.now() + 20_000
  let last = ''
  for (;;) {
    const read = await dump(twin, app).then(
      (tree) => ({ tree: tree.tree, error: '' }),
      (error: unknown) => ({
        tree: '',
        error: error instanceof Error ? error.message : String(error),
      }),
    )
    if (read.tree !== '') break
    last = read.error
    if (Date.now() > deadline) throw new StepError(`${app} never showed on the desktop: ${last}`)
    await sleep(400)
  }
  await settle(async () => (await dump(twin, app)).tree, 700, 15_000)
}

/**
 * Stops every running copy of a program: one whose own name is it, and a script run by an
 * interpreter (`python3 /usr/local/bin/tiny-shop`), whose process is named for the interpreter.
 * The shell that runs this is never one: its first argument is `-c`.
 */
function stopCommand(name: string): string {
  const match = `[ "\${a##*/}" = ${quote(name)} ]`
  return (
    `for d in /proc/[0-9]*; do [ "\${d#/proc/}" = $$ ] && continue; ` +
    `set -- $(tr '\\0' ' ' < $d/cmdline 2>/dev/null); a=$1; ${match} && { kill \${d#/proc/}; continue; }; ` +
    `a=$2; case "$1" in */python*|*/perl|*/ruby|*/node|*/sh|*/bash|python*|node) ${match} && kill \${d#/proc/};; esac; done`
  )
}

/** Starts the app afresh on the desktop: a running copy is stopped first, so every test starts alike. */
function launchCommand(app: string): string {
  const name = appName(app)
  const start = app.endsWith('.desktop') ? `gtk-launch ${quote(name)}` : app
  return `${SESSION} ${stopCommand(name)}; sleep 0.3; cd ~; (QT_ACCESSIBILITY=1 GTK_A11Y=atspi nohup sh -c ${quote(start)} >${LOG} 2>&1 &)`
}

/** The desk for an app on a Linux twin; `app` is the command that starts it, or a `.desktop` name. */
export async function linuxDesk(where: Where): Promise<Desk> {
  const twin = where.twin
  const app = where.target.address
  const hasTree = await putProgram(twin)
  let gone = false
  return {
    async launch(name, prepare) {
      await sh(twin, launchCommand(name))
      if (hasTree) await appeared(twin, name)
      if (prepare !== undefined) await sh(twin, `${SESSION} ${prepare}`, 120_000)
    },
    ...(hasTree
      ? {
          tree: dumpedTree(
            (name) =>
              dump(twin, name).catch((error: unknown) => {
                if (error instanceof StepError && error.message.startsWith('no app named '))
                  return goneTree(name)
                throw error
              }),
            actions(twin, () => app),
          ),
        }
      : {}),
    ...(hasTree ? {} : { note: NO_ATSPI }),
    run: (command) => sh(twin, `${SESSION} ${command}`, 120_000),
    async problems(name) {
      if (gone) return []
      const alive = await run([
        'twin',
        'sh',
        twin,
        '--',
        `pgrep -x ${quote(appName(name))} >/dev/null`,
      ])
      if (alive.code === 0) return []
      gone = true
      const log = await sh(twin, `tail -n 5 ${LOG} 2>/dev/null || true`).catch(() => '')
      return [`the app quit: ${log.trim().replaceAll('\n', ' | ').slice(0, 300) || 'no output'}`]
    },
  }
}
