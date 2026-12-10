/**
 * The engine's launcher, run by the MCP server for each tool: the CLI built into the plugin runs
 * on this Node, with Playwright from the plugin's data folder. On first start Playwright's two
 * packages are downloaded straight from the npm registry and refused unless their SHA-256 matches
 * the pinned one, then Playwright fetches its Chromium; both say so on standard error. ffmpeg is
 * the one thing it needs on PATH.
 */
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import type { Runtime } from './runtime.ts'
import { PACKAGES, PLAYWRIGHT, runtimeOf } from './runtime.ts'

const here = dirname(fileURLToPath(import.meta.url))
const CLI = join(here, '..', 'apps', 'cli', 'dist', 'demo.js')
const WINDOWS = process.platform === 'win32'

const say = (text: string): void => {
  process.stderr.write(`demo-anything: ${text}\n`)
}

const installedVersion = (runtime: Runtime): string | undefined => {
  const manifest = join(runtime.modules, 'playwright', 'package.json')
  if (!existsSync(manifest)) return undefined
  return (JSON.parse(readFileSync(manifest, 'utf8')) as { version?: string }).version
}

const run = (command: string, args: readonly string[], env: NodeJS.ProcessEnv): number =>
  spawnSync(command, args, { stdio: ['ignore', 2, 2], env, shell: WINDOWS }).status ?? 1

/** One package's tarball from the registry, checked, unpacked into `modules/<name>`. */
const fetchPackage = async (modules: string, name: string, sum: string): Promise<void> => {
  const url = `https://registry.npmjs.org/${name}/-/${name}-${PLAYWRIGHT}.tgz`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`could not download ${name} ${PLAYWRIGHT}: ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (createHash('sha256').update(bytes).digest('hex') !== sum)
    throw new Error(`${name} ${PLAYWRIGHT} does not match its pinned checksum; refusing it`)
  const target = join(modules, name)
  mkdirSync(target, { recursive: true })
  const tgz = join(modules, `${name}.tgz`)
  writeFileSync(tgz, bytes)
  const unpacked = run('tar', ['-xzf', tgz, '-C', target, '--strip-components', '1'], process.env)
  rmSync(tgz, { force: true })
  if (unpacked !== 0) throw new Error(`could not unpack ${name}`)
}

/** Playwright at the pinned version and its Chromium in the data folder, fetched when missing. */
const ensurePlaywright = async (runtime: Runtime, env: NodeJS.ProcessEnv): Promise<void> => {
  if (installedVersion(runtime) === PLAYWRIGHT) return
  const started = performance.now()
  say(`first start: fetching Playwright ${PLAYWRIGHT} and Chromium into ${runtime.data} (once)`)
  // Unpacked beside the final folder and moved in whole, so a stopped start leaves nothing half.
  const partial = `${runtime.modules}.${process.pid}`
  rmSync(partial, { recursive: true, force: true })
  for (const [name, sum] of Object.entries(PACKAGES)) await fetchPackage(partial, name, sum)
  rmSync(runtime.modules, { recursive: true, force: true })
  renameSync(partial, runtime.modules)
  writeFileSync(
    join(runtime.data, 'runtime.mjs'),
    '// Playwright resolves from beside this file.\n',
  )
  const cli = join(runtime.modules, 'playwright', 'cli.js')
  if (run(process.execPath, [cli, 'install', '--only-shell', 'chromium'], env) !== 0)
    throw new Error('Playwright could not fetch Chromium')
  say(`ready in ${((performance.now() - started) / 1000).toFixed(1)} s`)
}

const main = async (args: readonly string[]): Promise<number> => {
  const runtime = runtimeOf(process.env)
  const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: runtime.browsers }
  await ensurePlaywright(runtime, env)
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
