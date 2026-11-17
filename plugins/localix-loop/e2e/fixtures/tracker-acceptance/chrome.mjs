// A page in headless Chrome, driven over the DevTools protocol with Node's own WebSocket: just
// enough to load a URL and evaluate JavaScript in it. CHROME overrides the browser's path.

import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

export async function openPage() {
  const profile = mkdtempSync(join(tmpdir(), 'notes-chrome-'))
  const browser = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' })
  const portFile = join(profile, 'DevToolsActivePort')
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100)
  if (!existsSync(portFile)) throw new Error('Chrome did not start')
  const port = readFileSync(portFile, 'utf8').split('\n')[0]
  let target
  for (let i = 0; i < 50 && !target; i++) {
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json().catch(() => [])
    target = targets.find((t) => t.type === 'page')
    if (!target) await sleep(100)
  }
  if (!target) throw new Error('Chrome has no page')

  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((done, fail) => {
    socket.onopen = done
    socket.onerror = () => fail(new Error('DevTools did not connect'))
  })
  let next = 0
  const waiting = new Map()
  const events = []
  socket.onmessage = (message) => {
    const data = JSON.parse(message.data)
    if (data.id && waiting.has(data.id)) {
      waiting.get(data.id)(data)
      waiting.delete(data.id)
    } else if (data.method) events.push(data.method)
  }
  const send = (method, params = {}) =>
    new Promise((done) => {
      const id = ++next
      waiting.set(id, done)
      socket.send(JSON.stringify({ id, method, params }))
    })
  await send('Page.enable')

  return {
    async go(url) {
      events.length = 0
      await send('Page.navigate', { url })
      for (let i = 0; i < 100 && !events.includes('Page.loadEventFired'); i++) await sleep(100)
      await sleep(300)
    },
    async eval(expression) {
      const answer = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
      if (answer.result?.exceptionDetails) throw new Error(answer.result.exceptionDetails.exception?.description ?? 'the page threw')
      return answer.result?.result?.value
    },
    close() {
      socket.close()
      browser.kill('SIGKILL')
      setTimeout(() => rmSync(profile, { recursive: true, force: true }), 500)
    },
  }
}
