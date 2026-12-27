#!/usr/bin/env node
// Films film.html for the README: assets/demo.gif, and the same as an mp4 where you say.
//
//   node examples/film/film.mjs /tmp/rethink.mp4
//   node examples/film/film.mjs --look /tmp/look 1.5 6 11     stills of these seconds, nothing filmed
//
// The figures and the verdicts are read from the collisions example's report. It needs Node 22, ffmpeg and Chrome
// (CHROME names another).

import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [RATE, TABS] = [30, 4]
const at = (path) => fileURLToPath(new URL(path, import.meta.url))
// The tries in words anybody understands, in the report's order.
const IDEAS = ['Skip work that nobody prints', 'Hint to the compiler', 'Keep positions together in memory', 'Compare only the neighbours', 'Search in wider circles']
const SAID = { wrong: 'wrong answers', unproven: 'no gain proven', worse: 'slower' }

function story() {
  const report = readFileSync(at('../engine/REPORT.md'), 'utf8')
  const [, gain, low, high] = /^\*\*([\d.]+)× .+?\*\* \(([\d.]+)× to ([\d.]+)×\)/m.exec(report)
  const rows = [...report.matchAll(/^\| \d+ \| \w+ \| ([\w ]+) \| ([\d.]*)×? \|/gm)].map(([, result, step]) => ({ result, step: Number(step) }))
  if (rows.length !== IDEAS.length) throw new Error(`the report has ${rows.length} tries, the film words for ${IDEAS.length}`)
  const best = Math.max(...rows.filter(({ result }) => result === 'kept').map(({ step }) => step))
  const tries = rows.map(({ result, step }, i) => {
    const kept = result === 'kept'
    if (!kept && !SAID[result]) throw new Error(`no words for the verdict "${result}"`)
    return { idea: IDEAS[i], kept, best: kept && step === best, verdict: kept ? `${step < 10 ? step.toFixed(1) : step}× faster` : SAID[result] }
  })
  return { goal: 'collisions, many times faster', gain, range: `${low}× to ${high}×`, tries }
}

const args = process.argv.slice(2)
const looking = args[0] === '--look'
const dir = mkdtempSync(join(tmpdir(), 'rethink-film-'))
const chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--hide-scrollbars', '--no-first-run', '--allow-file-access-from-files', '--remote-debugging-port=0', `--user-data-dir=${join(dir, 'profile')}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
try {
  const port = await listening(chrome)
  if (looking) {
    const shoot = await tab(port)
    mkdirSync(args[1], { recursive: true })
    for (const second of args.slice(2)) writeFileSync(join(args[1], `${second}.png`), await shoot(Number(second)))
  } else await film(port, args[0])
} finally {
  chrome.kill()
  if (chrome.exitCode === null && chrome.signalCode === null) await new Promise((done) => chrome.once('exit', done))
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
}

async function film(port, mp4) {
  const tabs = await Promise.all(Array.from({ length: TABS }, () => tab(port)))
  const count = Math.round((await tabs[0].seconds()) * RATE)
  let next = 0
  await Promise.all(tabs.map(async (shoot) => {
    while (next < count) {
      const i = next++
      writeFileSync(join(dir, `${String(i).padStart(4, '0')}.png`), await shoot(i / RATE))
    }
  }))
  const ffmpeg = (...rest) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(RATE), '-i', join(dir, '%04d.png'), ...rest])
  if (mp4) ffmpeg('-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', resolve(mp4))
  ffmpeg('-filter_complex', 'fps=20,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=48:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', at('../../assets/demo.gif'))
  console.log(`${count} frames, ${(count / RATE).toFixed(1)} s: assets/demo.gif${mp4 ? `, ${mp4}` : ''}`)
}

/** The port Chrome says it listens on. */
function listening(browser) {
  return new Promise((done, fail) => {
    let said = ''
    browser.stderr.on('data', (data) => {
      said += data
      const found = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(said)
      if (found) done(found[1])
    })
    browser.on('exit', () => fail(new Error(`Chrome ended: ${said}`)))
  })
}

/** A tab with the film open. What it returns takes the picture of a second. */
async function tab(port) {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((done, fail) => Object.assign(socket, { onopen: done, onerror: fail }))
  const waiting = new Map()
  let loaded
  const load = new Promise((done) => (loaded = done))
  socket.onmessage = ({ data }) => {
    const { id, method, result, error } = JSON.parse(data)
    if (method === 'Page.loadEventFired') loaded()
    if (!id) return
    const { done, fail } = waiting.get(id)
    waiting.delete(id)
    if (error) fail(new Error(error.message))
    else done(result)
  }
  let last = 0
  const send = (method, params = {}) => new Promise((done, fail) => {
    waiting.set(++last, { done, fail })
    socket.send(JSON.stringify({ id: last, method, params }))
  })
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1.5, mobile: false })
  await send('Page.navigate', { url: new URL('film.html', import.meta.url).href })
  await load
  await run(`globalThis.story = ${JSON.stringify(story())}`)
  // The canvas gives its own picture: asking the browser for one waits for the screen's next frame.
  const shoot = async (second) => Buffer.from((await run(`render(${second}); stage.toDataURL('image/png')`)).split(',')[1], 'base64')
  shoot.seconds = () => run('END')
  return shoot
}
