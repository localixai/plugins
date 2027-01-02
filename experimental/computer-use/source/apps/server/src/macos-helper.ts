/**
 * The macOS strategy as this server reaches it: the helper app beside the bundle, which has the leaves the system gives. It is started
 * by LaunchServices and never as a child of this process, or macOS would take the leaves for those of the terminal the client was
 * started from. It is talked to by a socket in a folder only this user can open, and starts at the first call.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { connect } from 'node:net'
import type { Socket } from 'node:net'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { FromServer } from '@computer-use/macos'
import { helperSaid } from '@computer-use/macos'
import type { ToolOutput } from '@computer-use/tool'
import { HELPER } from '@computer-use/tool'

import { lines } from './lines.ts'
import type { Strategy } from './strategy.ts'

const APP = join(dirname(fileURLToPath(import.meta.url)), `${HELPER}.app`)
/** What the helper beside this bundle is built from, put in as the bundle is. By it the two find each other: a helper of another version
 *  of the plugin may still serve another client. */
declare const HELPER_ID: string
const socketOf = (): string =>
  join(homedir(), 'Library', 'Application Support', HELPER, `${HELPER_ID}.sock`)

/** So long the helper may take to start, and so long between two looks for its socket. */
const STARTS_MS = 15_000
const LOOKS_MS = 100

const rest = (ms: number) => new Promise((done) => setTimeout(done, ms))

const joined = (path: string): Promise<Socket | null> =>
  new Promise((resolve) => {
    const socket = connect(path)
    socket.once('connect', () => resolve(socket))
    socket.once('error', () => resolve(null))
  })

/** Has LaunchServices open the helper, behind everything. It fails with what the system says. */
const launched = (): Promise<void> =>
  new Promise((resolve, reject) => {
    if (!existsSync(APP)) return reject(new Error(`there is no ${APP}: install the plugin anew`))
    const open = spawn('/usr/bin/open', ['-n', '-g', APP], { stdio: ['ignore', 'ignore', 'pipe'] })
    let why = ''
    open.stderr.on('data', (part: Buffer) => (why += part.toString()))
    open.once('error', reject)
    open.once('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`${HELPER} did not start: ${why.trim()}`)),
    )
  })

async function reached(path: string): Promise<Socket> {
  const there = await joined(path)
  if (there !== null) return there
  await launched()
  for (const end = Date.now() + STARTS_MS; Date.now() < end; await rest(LOOKS_MS)) {
    const socket = await joined(path)
    if (socket !== null) return socket
  }
  throw new Error(`${HELPER} was started and did not answer: call again`)
}

const failed = (text: string): ToolOutput => ({ text, isError: true })
const GONE = `${HELPER} has ended: what was done before stands. Call again, and it starts anew; what the programs before had named is gone`

export function macHelper(): Strategy {
  const waiting = new Map<number, (output: ToolOutput) => void>()
  let line: Promise<Socket> | null = null
  let calls = 0
  const begin = async (): Promise<Socket> => {
    const socket = await reached(socketOf())
    socket.setEncoding('utf8')
    socket.on(
      'data',
      lines((each) => {
        const said = helperSaid(each)
        if (said !== null) waiting.get(said.id)?.(said.output)
      }),
    )
    socket.on('error', () => undefined)
    socket.once('close', () => {
      line = null
      for (const end of waiting.values()) end(failed(GONE))
    })
    return socket
  }
  /** One line for all calls; one that could not be had is tried for again by the next. */
  const held = (): Promise<Socket> =>
    (line ??= begin().catch((error: unknown) => {
      line = null
      throw error
    }))
  return {
    call: async (input, given) => {
      const socket = await held()
      const id = (calls += 1)
      const say = (what: FromServer) => void socket.write(`${JSON.stringify(what)}\n`)
      const gives = () => say({ kind: 'cancel', id })
      try {
        return await new Promise<ToolOutput>((resolve) => {
          waiting.set(id, resolve)
          say({ kind: 'call', id, input })
          if (given.aborted) gives()
          else given.addEventListener('abort', gives, { once: true })
        })
      } finally {
        waiting.delete(id)
        given.removeEventListener('abort', gives)
      }
    },
    ends: () => void line?.then((socket) => socket.end()).catch(() => undefined),
  }
}
