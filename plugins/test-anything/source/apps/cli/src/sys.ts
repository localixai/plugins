/**
 * The process's few needs from the system, on Node's own APIs so the built command runs on plain
 * Node 20 and the sources on Bun alike: run a program and collect its output, read and write
 * files, wait, and find a program on the PATH.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { delimiter, dirname, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

export interface Ran {
  readonly code: number
  readonly stdout: string
  readonly stderr: string
}

export interface RunOptions {
  readonly cwd?: string
  readonly env?: NodeJS.ProcessEnv
  /** Ends the program with SIGTERM after this long. */
  readonly timeoutMs?: number
}

/**
 * Runs a program whose progress a person should see: its output goes to this process's stderr,
 * never stdout, which may be an MCP channel. Resolves to its exit code.
 */
export function runShown(argv: readonly string[]): Promise<number> {
  const [program = '', ...args] = argv
  return new Promise((done, fail) => {
    const child = spawn(program, args, { stdio: ['ignore', 2, 2] })
    child.on('error', fail)
    child.on('close', (code) => done(code ?? 1))
  })
}

/** Runs a program to its end; never throws for a failing exit, only for one that cannot start. */
export function run(argv: readonly string[], options: RunOptions = {}): Promise<Ran> {
  const [program = '', ...args] = argv
  return new Promise((done, fail) => {
    const child = spawn(program, args, {
      cwd: options.cwd,
      env: options.env ?? process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const out: Buffer[] = []
    const err: Buffer[] = []
    child.stdout.on('data', (chunk: Buffer) => out.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => err.push(chunk))
    const timer =
      options.timeoutMs === undefined
        ? undefined
        : setTimeout(() => child.kill('SIGTERM'), options.timeoutMs)
    child.on('error', (error) => {
      clearTimeout(timer)
      fail(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      done({
        code: code ?? 1,
        stdout: Buffer.concat(out).toString(),
        stderr: Buffer.concat(err).toString(),
      })
    })
  })
}

export const sleep = (ms: number): Promise<void> => wait(ms)

export async function readJson<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(file, 'utf8')) as T
}

export async function readBase64(file: string): Promise<string> {
  return (await readFile(file)).toString('base64')
}

export async function readBytes(file: string): Promise<Buffer> {
  return readFile(file)
}

/** Writes a file, making its folder first. */
export async function writeText(file: string, text: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, text)
}

/** The program's path on the PATH, or undefined. */
export function which(program: string): string | undefined {
  for (const dir of (process.env['PATH'] ?? '').split(delimiter)) {
    const path = join(dir, program)
    if (dir !== '' && existsSync(path)) return path
  }
  return undefined
}
