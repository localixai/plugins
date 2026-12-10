/**
 * `node ${CLAUDE_PLUGIN_ROOT}/dist/launch.js <command> …`: the plugin's command. A
 * `demo-anything` on PATH (installed from npm) runs first. Otherwise the CLI built into the plugin
 * runs on this Node, with Playwright from the data folder: fetched with npm on first start, with
 * its Chromium, saying so on standard error. ffmpeg is the one thing it needs on PATH.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import type { Runtime } from './runtime.ts'
import { PLAYWRIGHT, runtimeOf } from './runtime.ts'

const here = dirname(fileURLToPath(import.meta.url))
const CLI = join(here, '..', 'apps', 'cli', 'dist', 'demo.js')
const WINDOWS = process.platform === 'win32'

const say = (text: string): void => {
  process.stderr.write(`demo-anything: ${text}\n`)
}

/** The first `name` on PATH, if any. */
const onPath = (name: string): string | undefined =>
  (process.env['PATH'] ?? '')
    .split(delimiter)
    .filter(Boolean)
    .flatMap((dir) => (WINDOWS ? [`${name}.cmd`, `${name}.exe`] : [name]).map((n) => join(dir, n)))
    .find((path) => existsSync(path))

const installedVersion = (runtime: Runtime): string | undefined => {
  const manifest = join(runtime.modules, 'playwright', 'package.json')
  if (!existsSync(manifest)) return undefined
  return (JSON.parse(readFileSync(manifest, 'utf8')) as { version?: string }).version
}

const run = (command: string, args: readonly string[], env: NodeJS.ProcessEnv): number =>
  spawnSync(command, args, { stdio: ['ignore', 2, 2], env, shell: WINDOWS }).status ?? 1

/** Playwright at the pinned version and its Chromium in the data folder, fetched when missing. */
const ensurePlaywright = (runtime: Runtime, env: NodeJS.ProcessEnv): void => {
  if (installedVersion(runtime) === PLAYWRIGHT) return
  const started = performance.now()
  say(`first start: fetching Playwright ${PLAYWRIGHT} and Chromium into ${runtime.data} (once)`)
  mkdirSync(runtime.data, { recursive: true })
  const manifest = { name: 'demo-anything-runtime', private: true }
  writeFileSync(join(runtime.data, 'package.json'), `${JSON.stringify(manifest)}\n`)
  const npm = ['install', '--prefix', runtime.data, '--save-exact', '--no-audit', '--no-fund']
  if (run('npm', [...npm, '--loglevel=error', `playwright@${PLAYWRIGHT}`], env) !== 0)
    throw new Error(`npm could not install playwright@${PLAYWRIGHT} into ${runtime.data}`)
  const cli = join(runtime.modules, 'playwright', 'cli.js')
  if (run(process.execPath, [cli, 'install', '--only-shell', 'chromium'], env) !== 0)
    throw new Error('Playwright could not fetch Chromium')
  say(`ready in ${((performance.now() - started) / 1000).toFixed(1)} s`)
}

const main = async (args: readonly string[]): Promise<number> => {
  const own = onPath('demo-anything')
  if (own && process.env['DEMO_ANYTHING_BUNDLED'] !== '1') return exec(own, args, process.env)
  const runtime = runtimeOf(process.env)
  const env = {
    ...process.env,
    NODE_PATH: [runtime.modules, process.env['NODE_PATH']].filter(Boolean).join(delimiter),
    PLAYWRIGHT_BROWSERS_PATH: runtime.browsers,
  }
  ensurePlaywright(runtime, env)
  const hook = pathToFileURL(join(here, 'register.js')).href
  return exec(process.execPath, ['--import', hook, CLI, ...args], env)
}

/** Runs the command with this process's input and output; resolves to its exit code. */
const exec = (command: string, args: readonly string[], env: NodeJS.ProcessEnv): Promise<number> =>
  new Promise((done, fail) => {
    const child = spawn(command, args, { stdio: 'inherit', env, shell: WINDOWS })
    child.on('error', fail)
    child.on('close', (code) => done(code ?? 1))
  })

try {
  process.exitCode = await main(process.argv.slice(2))
} catch (error) {
  say((error as Error).message)
  process.exitCode = 1
}
