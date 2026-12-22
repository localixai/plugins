/**
 * An Android device of the lab's twin (`twin`, engine `emulator`) as the matrix uses it: the twin
 * started through `twin up` when it was stopped and stopped again when the matrix is done, adb
 * found in the Android SDK, the device told apart from other emulators by a marker only the twin's
 * own shell can write, Chrome started on it with its DevTools socket forwarded to a local port,
 * the app's localhost made reachable with `adb reverse`, and the screen size and density set for a
 * device preset and put back as found. Nothing here boots an emulator itself.
 */
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'

import { run, sleep, which } from '../sys.ts'

export interface Tools {
  readonly twin: string
  readonly adb: string
}

export interface Twin {
  readonly name: string
  /** Whether it is up now: one this lane did not start is left running. */
  readonly running: boolean
}

/** The states in which a twin is up. */
const UP: ReadonlySet<string> = new Set(['running'])

const SDK_PLACES = (env: NodeJS.ProcessEnv): string[] => [
  env['ANDROID_HOME'] ?? '',
  env['ANDROID_SDK_ROOT'] ?? '',
  join(homedir(), 'Library', 'Android', 'sdk'),
  join(homedir(), 'Android', 'Sdk'),
]

/** `twin` and `adb`: on the PATH, or where the twin and the Android SDK keep them. */
export function findTools(env: NodeJS.ProcessEnv = process.env): Partial<Tools> {
  const twin = which('twin') ?? [join(homedir(), '.local', 'bin', 'twin')].find(existsSync)
  const adb =
    which('adb') ??
    SDK_PLACES(env)
      .filter((dir) => dir !== '')
      .map((dir) => join(dir, 'platform-tools', 'adb'))
      .find(existsSync)
  return { ...(twin === undefined ? {} : { twin }), ...(adb === undefined ? {} : { adb }) }
}

/** The Android twins of this Mac, with their state. */
export async function androidTwins(twin: string): Promise<Twin[]> {
  const listed = await run([twin, 'list', '--json'], { timeoutMs: 20_000 })
  if (listed.code !== 0) return []
  const all = JSON.parse(listed.stdout) as { name: string; os: string; state: string }[]
  return all
    .filter((item) => item.os === 'android')
    .map(({ name, state }) => ({ name, running: UP.has(state) }))
}

async function freePort(from: number): Promise<number> {
  for (let port = from; port < from + 100; port += 1) {
    const free = await new Promise<boolean>((done) => {
      const server = createServer()
      server.once('error', () => done(false))
      server.listen(port, '127.0.0.1', () => server.close(() => done(true)))
    })
    if (free) return port
  }
  throw new Error('no free local port for the DevTools forward')
}

/** The size and density a device reports, as `wm` says them. */
function override(said: string, key: string): string | undefined {
  return new RegExp(`Override ${key}: (\\S+)`).exec(said)?.[1]
}

export class AndroidHost {
  private readonly forwards: string[] = []
  private readonly reverses: string[] = []
  private before: { size: string | undefined; density: string | undefined } | undefined

  private constructor(
    private readonly tools: Tools,
    readonly twin: string,
    private readonly serial: string,
    private readonly started: boolean,
  ) {}

  private adb(args: readonly string[]): ReturnType<typeof run> {
    return run([this.tools.adb, '-s', this.serial, ...args], { timeoutMs: 30_000 })
  }

  /**
   * Starts the twin when it is stopped and finds its device. A twin that was running stays running
   * afterwards; one this started is stopped by `release`.
   */
  static async open(tools: Tools, twin: Twin): Promise<AndroidHost> {
    const started = !twin.running
    if (started) {
      const up = await run([tools.twin, 'up', twin.name, '--wait'], { timeoutMs: 240_000 })
      if (up.code !== 0)
        throw new Error(`twin up ${twin.name} failed: ${up.stderr.trim() || up.stdout.trim()}`)
    }
    try {
      return new AndroidHost(
        tools,
        twin.name,
        await AndroidHost.serialOf(tools, twin.name),
        started,
      )
    } catch (error) {
      if (started) await run([tools.twin, 'down', twin.name], { timeoutMs: 60_000 })
      throw error
    }
  }

  /** The adb serial of the twin's device: the emulator that reads a marker the twin's shell wrote. */
  private static async serialOf(tools: Tools, name: string): Promise<string> {
    const marker = `ta-${Date.now()}`
    const wrote = await run(
      [tools.twin, 'sh', name, '--', `settings put global ta_marker ${marker}`],
      {
        timeoutMs: 30_000,
      },
    )
    if (wrote.code !== 0)
      throw new Error(`cannot run a command in the twin ${name}: ${wrote.stderr.trim()}`)
    const listed = await run([tools.adb, 'devices'], { timeoutMs: 20_000 })
    const serials = [...listed.stdout.matchAll(/^(emulator-\d+)\s+device$/gm)].map(
      (match) => match[1] ?? '',
    )
    for (const serial of serials) {
      const read = await run([tools.adb, '-s', serial, 'shell', 'settings get global ta_marker'], {
        timeoutMs: 20_000,
      })
      if (read.stdout.trim() === marker) {
        await run([tools.twin, 'sh', name, '--', 'settings delete global ta_marker'], {
          timeoutMs: 20_000,
        })
        return serial
      }
    }
    throw new Error(
      `adb does not see the twin ${name}'s device (adb devices: ${serials.join(', ') || 'none'})`,
    )
  }

  /** Makes `localhost:port` on the device reach the same port of this Mac. */
  async reach(port: string): Promise<void> {
    await this.adb(['reverse', `tcp:${port}`, `tcp:${port}`])
    this.reverses.push(port)
  }

  /** Sets the screen to a preset's size and density; what it was is kept for `release`. */
  async screen(size: { width: number; height: number; density: number }): Promise<void> {
    if (this.before === undefined) {
      const said = (await this.adb(['shell', 'wm size; wm density'])).stdout
      this.before = { size: override(said, 'size'), density: override(said, 'density') }
    }
    await this.adb(['shell', `wm size ${size.width}x${size.height}; wm density ${size.density}`])
    await sleep(2000)
  }

  /** Starts Chrome and forwards its DevTools socket to a local port; the endpoint to connect to. */
  async chrome(): Promise<string> {
    await this.adb([
      'shell',
      'am start -a android.intent.action.VIEW -d about:blank com.android.chrome',
    ])
    for (let tries = 0; tries < 30; tries += 1) {
      const socket = await this.adb(['shell', 'cat /proc/net/unix'])
      if (socket.stdout.includes('@chrome_devtools_remote')) break
      if (tries === 29)
        throw new Error(
          "Chrome's DevTools socket (chrome_devtools_remote) never appeared on the device",
        )
      await sleep(1000)
    }
    const port = String(await freePort(4198))
    await this.adb(['forward', `tcp:${port}`, 'localabstract:chrome_devtools_remote'])
    this.forwards.push(port)
    return `http://127.0.0.1:${port}`
  }

  /** Puts the device as it was found: screen, forwards, and the twin stopped if this started it. */
  async release(): Promise<void> {
    if (this.before !== undefined) {
      const { size, density } = this.before
      await this.adb(['shell', size === undefined ? 'wm size reset' : `wm size ${size}`])
      await this.adb([
        'shell',
        density === undefined ? 'wm density reset' : `wm density ${density}`,
      ])
    }
    for (const port of this.forwards) await this.adb(['forward', '--remove', `tcp:${port}`])
    for (const port of this.reverses) await this.adb(['reverse', '--remove', `tcp:${port}`])
    if (this.started) await run([this.tools.twin, 'down', this.twin], { timeoutMs: 60_000 })
  }
}
