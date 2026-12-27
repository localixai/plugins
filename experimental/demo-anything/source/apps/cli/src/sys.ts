/**
 * The few things the CLI asks of its runtime — files, child processes, a pause — in Node's own
 * APIs, so the built command runs on plain Node and the sources run on Bun alike.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { delimiter, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

export const sleep = (ms: number): Promise<void> => wait(ms)

export const readText = (path: string | URL): Promise<string> => readFile(path, 'utf8')

export const readJson = async <T>(path: string): Promise<T> => JSON.parse(await readText(path)) as T

export const write = (path: string, data: string | Uint8Array): Promise<void> =>
  writeFile(path, data)

export const exists = (path: string): boolean => existsSync(path)

export interface Exit {
  readonly code: number
  readonly out: string
  readonly err: string
}

/** Runs a program to its end, `input` on its standard input; never throws on a non-zero exit. */
export const spawnText = (
  command: string,
  args: readonly string[],
  input?: string,
): Promise<Exit> =>
  new Promise((resolve, reject) => {
    const stdin = input === undefined ? 'ignore' : 'pipe'
    const child = spawn(command, args, { stdio: [stdin, 'pipe', 'pipe'] })
    const out: Buffer[] = []
    const err: Buffer[] = []
    child.stdout?.on('data', (chunk: Buffer) => out.push(chunk))
    child.stderr?.on('data', (chunk: Buffer) => err.push(chunk))
    child.on('error', reject)
    child.on('close', (code) =>
      resolve({
        code: code ?? 1,
        out: Buffer.concat(out).toString('utf8'),
        err: Buffer.concat(err).toString('utf8'),
      }),
    )
    if (input !== undefined) child.stdin?.end(input)
  })

/** Whether a program is on PATH. */
export const which = (command: string): boolean =>
  (process.env['PATH'] ?? '')
    .split(delimiter)
    .some((dir) => dir !== '' && existsSync(join(dir, command)))

/** Runs a program to its end with its output on this process's standard error; the exit code. */
export const spawnShown = (command: string, args: readonly string[]): Promise<number> =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 2, 2] })
    child.on('error', reject)
    child.on('close', (code) => resolve(code ?? 1))
  })
