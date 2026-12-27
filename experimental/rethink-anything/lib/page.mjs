// The page a person sees at the end. The agent writes what goes inside <main>: its words, its order, a
// drawing of its idea. Here that is checked, joined with the components and the judge's figures into
// one file that asks the network for nothing, looked at if wanted, and opened.

import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Script } from 'node:vm'
import { figures } from './figures.mjs'
import { withPlain } from './plain.mjs'

const kit = (name) => readFileSync(fileURLToPath(new URL(`../templates/page/${name}`, import.meta.url)), 'utf8')

/** Each component, and why this search has nothing for it to show, if it has not. */
const NEEDS = {
  'rt-words': () => undefined,
  'rt-gain': ({ gain }) => !gain && 'no version was proven better',
  'rt-race': ({ gain, less }) => (!gain ? 'no version was proven better' : (!less || gain.gain <= 1) && 'it is for a score where less is better, and a gain above 1×'),
  'rt-scenarios': ({ scenarios }) => scenarios.length === 0 && 'no version was proven better',
  'rt-levels': ({ levels }) => levels.length === 0 && 'no level brought a gain',
  'rt-rivals': ({ rivals }) => rivals.length === 0 && 'no rival ran in the last race',
  'rt-costs': ({ costs }) => costs.length === 0 && 'nothing but the score was measured',
  'rt-climb': ({ tries }) => tries.length === 0 && 'nothing was tried',
  'rt-tries': ({ tries }) => tries.length === 0 && 'nothing was tried',
}

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi

/** What keeps `body` from being this search's page, in words for the agent. */
export function faults(body, data) {
  const found = []
  const markup = body.replace(/<!--[\s\S]*?-->/g, '').replace(SCRIPT, (_, attributes, code) => {
    if (/\bsrc\b/.test(attributes)) found.push('a script is loaded from elsewhere: write it into the page')
    try {
      new Script(code)
    } catch (error) {
      found.push(`a script does not parse: ${error.message}`)
    }
    return ''
  }).replace(/<style\b[\s\S]*?<\/style>/gi, (style) => {
    if (/@import|url\(\s*['"]?(?!data:|#)/i.test(style)) found.push('a style loads something: the page has to stand alone')
    return ''
  })
  if (/<(!doctype|html|head|body|main)\b/i.test(markup)) found.push('write only what goes inside <main>; the rest of the document is made for you')
  if ((markup.match(/<h1\b/gi) ?? []).length !== 1) found.push('the page needs one <h1>')
  if (/<(link|iframe|object|embed)\b/i.test(markup) || /\s(src|srcset)\s*=\s*["']?(?!data:)/i.test(markup)) found.push('something is loaded from elsewhere: the page has to stand alone')
  for (const [, name, rest] of markup.matchAll(/<(rt-[\w-]*)\b([^>]*)>/gi)) {
    const need = Object.hasOwn(NEEDS, name) ? NEEDS[name](data) : `there is no such component; there are ${Object.keys(NEEDS).join(', ')}`
    if (need) found.push(`<${name}>: ${need}`)
    if (rest.endsWith('/')) found.push(`<${name}/> would swallow what follows: close it as <${name}></${name}>`)
  }
  const measured = measuredIn(data)
  for (const claim of new Set(markup.replace(/<[^>]*>/g, ' ').match(/\d+(?:[.,]\d+)?×(?!\s*\d)/g))) {
    if (!measured.some((gain) => rounds(gain, claim))) found.push(`${claim} is no figure of the judge's: take one from the report, or write a number that is not a gain in words`)
  }
  return [...new Set(found)]
}

const measuredIn = ({ gain, scenarios, rivals, costs, tries, levels }) => [
  ...(gain ? [gain.text, gain.low, gain.high] : []),
  ...[...scenarios, ...rivals, ...costs, ...levels].map(({ text }) => text),
  ...tries.flatMap(({ step, gain: total }) => [step, total]),
].filter((figure) => figure !== undefined).map((figure) => Number.parseFloat(figure))

/** Whether `claim`, as `27×` or `27,3×`, is `gain` rounded to the digits it gives. */
function rounds(gain, claim) {
  const number = claim.slice(0, -1).replace(',', '.')
  const digits = number.split('.')[1]?.length ?? 0
  return Math.abs(gain - Number(number)) <= 0.5 * 10 ** -digits + 1e-9
}

const escaped = (text) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`)
// Nothing from outside: a page made from somebody's code must not be able to send it anywhere.
const POLICY = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:"

function compose(body, data) {
  const lang = /<rt-words\b[^>]*\blang="([\w-]+)"/i.exec(body)?.[1] ?? 'en'
  const title = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(body)[1].replace(/<[^>]*>/g, '').trim()
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<title>${title || escaped(data.goal)}</title>
<style>
${kit('page.css')}</style>
<script type="application/json" id="rethink-data">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>
<script>
${kit('page.js')}</script>
</head>
<body>
<main>
${withPlain(body.trim(), data)}
</main>
</body>
</html>
`
}

/** Makes the page of a finished search from the agent's `body` and returns its path. */
export function makePage(search, body) {
  const data = figures(search)
  const found = faults(body, data)
  if (found.length) throw new Error(`the page is not made yet:\n${found.map((fault) => `- ${fault}`).join('\n')}`)
  writeFileSync(search.paths.page, compose(body, data))
  return search.paths.page
}

const LAPTOP = 1000
// Chrome without a window makes no page narrower than this, so a phone's page is drawn in a frame inside it.
const NARROWEST = 500
const PHONE = 390
const BROWSERS = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'google-chrome', 'chromium', 'chromium-browser']

/** Where the picture of the page on a phone lies, beside the one on a laptop. */
export const phoneOf = (picture) => picture.replace(/\.png$/, '-phone.png')

/**
 * Draws the page as it stands at `moment` of its animations (1 is their end), on a laptop and on a phone. Returns
 * what went wrong on the page, or null when there is no Chrome here to look with.
 */
export function look(page, picture, moment = 1) {
  const chrome = BROWSERS.find((name) => name && spawnSync(name, ['--version'], { stdio: 'ignore', timeout: 10000 }).status === 0)
  if (!chrome) return null
  const profile = mkdtempSync(join(tmpdir(), 'rethink-look-'))
  const address = `${pathToFileURL(page)}#still=${moment}`
  const run = (width, height, address, ...flags) => execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${profile}`, `--window-size=${width},${height}`, ...flags, address], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000, maxBuffer: 1 << 26 })
  try {
    const seen = [LAPTOP, NARROWEST].map((width) => /<html[^>]*>/.exec(run(width, 900, address, '--dump-dom'))[0])
    const [tall, taller] = seen.map((tag) => Math.min(8000, Number(/data-height="(\d+)"/.exec(tag)?.[1] ?? 2000)))
    const frame = join(profile, 'phone.html')
    const height = Math.round(taller * 1.2) // narrower still, so longer
    writeFileSync(frame, `<body style="margin:0;background:#777"><iframe src="${address}" style="display:block;margin:auto;border:0;width:${PHONE}px;height:${height}px"></iframe>`)
    run(LAPTOP, tall, address, '--force-device-scale-factor=1.5', `--screenshot=${picture}`)
    run(NARROWEST, height, String(pathToFileURL(frame)), '--force-device-scale-factor=1.5', `--screenshot=${phoneOf(picture)}`)
    return [...new Set(seen.flatMap((tag) => JSON.parse((/data-problems="([^"]*)"/.exec(tag)?.[1] ?? '["the page did not finish loading"]').replaceAll('&quot;', '"').replaceAll('&amp;', '&'))))]
  } finally {
    rmSync(profile, { recursive: true, force: true })
  }
}

/** Opens the page in the person's browser; false when there is none to open it in. */
export function show(page) {
  const [command, ...args] = (process.env.RETHINK_ANYTHING_OPEN ?? (process.platform === 'darwin' ? 'open' : 'xdg-open')).split(' ')
  return spawnSync(command, [...args, page], { stdio: 'ignore', timeout: 15000 }).status === 0
}
