/**
 * The iPhone desk: an app on an iPhone twin, a device of Xcode's iOS Simulator in the twin's own
 * device set. twin runs no agent there and the Simulator gives no accessibility tree, so the tester
 * works by the screen (`tap`, `swipe`, `type`, `press`); `run` passes its words to `simctl` with
 * the device filled in (`install App.app`, `launch com.x.y`, `openurl`, `spawn <udid> log show`),
 * and crashes come from the crash reports the Simulator leaves on this Mac, each once.
 */
import { readFile, readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

import type { Desk, Where } from '../desk/desk.ts'
import { StepError } from '../driver.ts'
import { crashLine } from '../desk/crash.ts'
import { run, which } from '../sys.ts'

/** The twin's device: its set's folder and its id, where twin keeps them. */
async function deviceOf(twin: string): Promise<{ set: string; udid: string }> {
  const home = process.env['TWIN_HOME'] ?? join(homedir(), '.localix-twin')
  const vm = join(home, 'twins', twin, 'vm')
  const udid = (await readFile(join(vm, 'udid'), 'utf8').catch(() => '')).trim()
  if (udid === '')
    throw new StepError(`${twin} is not an iPhone twin (twin keeps no device id for it)`)
  return { set: join(vm, 'devices'), udid }
}

/** Xcode's developer folder, as twin finds it: `$DEVELOPER_DIR`, else the newest Xcode. */
async function developerDir(): Promise<string | undefined> {
  if (process.env['DEVELOPER_DIR'] !== undefined) return process.env['DEVELOPER_DIR']
  const apps = (await readdir('/Applications').catch(() => [] as string[]))
    .filter((name) => /^Xcode.*\.app$/.test(name))
    .toSorted()
    .toReversed()
  for (const app of apps) {
    const dir = join('/Applications', app, 'Contents', 'Developer')
    if ((await readdir(dir).catch(() => undefined)) !== undefined) return dir
  }
  return undefined
}

const REPORTS = join(homedir(), 'Library', 'Logs', 'DiagnosticReports')

/**
 * Crash reports the Simulator wrote for this app since a time: an app that crashes on a simulated
 * device leaves an `.ips` file on this Mac whose header names its bundle id.
 */
async function crashesSince(since: number, app: string): Promise<string[]> {
  const names = await readdir(REPORTS).catch(() => [] as string[])
  const found: string[] = []
  for (const name of names.filter((file) => file.endsWith('.ips'))) {
    const file = join(REPORTS, name)
    if ((await stat(file)).mtimeMs < since) continue
    const text = await readFile(file, 'utf8')
    const head = text.split('\n', 1)[0] ?? ''
    if (head.includes(`"bundleID":"${app}"`)) found.push(crashLine(app, text, file))
  }
  return found
}

/** Splits a command's words, keeping quoted ones whole. */
function words(command: string): string[] {
  return [...command.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? '',
  )
}

/** The desk for an app on an iPhone twin; `app` is its bundle id. */
export async function iosDesk(where: Where): Promise<Desk> {
  const { set, udid } = await deviceOf(where.twin)
  const dir = await developerDir()
  if (which('xcrun') === undefined || dir === undefined)
    throw new StepError('an iPhone twin needs Xcode with its iOS platform installed')
  const env = { ...process.env, DEVELOPER_DIR: dir }
  const simctl = async (args: readonly string[]): Promise<string> => {
    const ran = await run(['xcrun', 'simctl', '--set', set, ...args], { env })
    if (ran.code !== 0) throw new StepError(ran.stderr.trim() || ran.stdout.trim() || 'failed')
    return ran.stdout + ran.stderr
  }
  let since = Date.now()
  return {
    async launch(app, prepare) {
      await simctl(['launch', '--terminate-running-process', udid, app])
      if (prepare !== undefined) await simctl(withDevice(words(prepare), udid))
    },
    run: (command) => simctl(withDevice(words(command), udid)),
    async problems(app) {
      const found = await crashesSince(since, app)
      since = Date.now()
      return found
    },
  }
}

/** simctl's words with the device after the subcommand (`launch` → `launch <udid>`). */
function withDevice(args: string[], udid: string): string[] {
  const [verb, ...rest] = args
  if (verb === undefined) throw new StepError('run needs simctl words, such as launch com.x.y')
  if (rest.includes(udid) || rest.includes('booted')) return args
  return [verb, udid, ...rest]
}
