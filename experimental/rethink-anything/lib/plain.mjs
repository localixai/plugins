// The page where no script runs: a viewer inside an editor, a mail, a strict browser. Each component
// carries its figures as plain HTML, which its script takes away before it draws the living version.

// Its motion is CSS alone: the wheels turn, the bars grow, the parts come in.
const escaped = (text) => String(text).replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`)
const plain = (html) => `<div class="plain">${html}</div>`

const bar = ([kind, share, text]) => `<div class="bar ${kind}"><i style="--part:${share}"></i>${escaped(text)}</div>`
const bars = (rows, close = '') => `<div class="bars${close}">${rows.map(({ name, gain, lines }) => `<div><header><span>${escaped(name)}</span><b>${gain}</b></header>${lines.map(bar).join('')}</div>`).join('')}</div>`

const PLAIN = {
  'rt-gain': ({ gain }) => `<b role="img" aria-label="${gain.text}">${gain.text.replace(/\d/g, (digit) => `<span class="wheel"><span class="reel" style="--digit:${digit}">${[...'0123456789'].map((one) => `<span>${one}</span>`).join('')}</span></span>`)}</b><small>${gain.low} – ${gain.high}</small>`,
  'rt-race': ({ gain }, word) => bars([{ name: '', gain: gain.text, lines: [['', 1, `${word('before')} 1`], ['now', 1 / gain.gain, word('now')]] }]),
  'rt-scenarios': ({ scenarios, unit }, word) => bars(scenarios.map(({ name, text, before, now }) => {
    const most = Math.max(before.value, now.value)
    return { name: unit ? `${word(name)}, ${word(unit)}` : word(name), gain: text, lines: [['', before.value / most, `${word('before')} ${before.text}`], ['now', now.value / most, `${word('now')} ${now.text}`]] }
  })),
  'rt-rivals': ({ gain, rivals }, word) => {
    const field = [{ name: word('this'), kind: 'now', ...gain }, { name: word('original'), kind: '', gain: 1, text: '1×' }, ...rivals.map((rival) => ({ ...rival, kind: '' }))].sort((a, b) => b.gain - a.gain)
    return bars(field.map(({ name, kind, gain: times, text }) => ({ name, gain: text, lines: [[kind, times / field[0].gain, '']] })), ' close')
  },
  'rt-costs': ({ costs }, word) => bars(costs.map(({ measure, gain, text }) => ({ name: word(measure), gain: text, lines: [['', 1 / Math.max(1, gain), word('before')], ['now', gain / Math.max(1, gain), word('now')]] }))),
  'rt-levels': ({ levels }, word) => `<div class="legend">${levels.map(({ level, text }) => `<span>${escaped(word(level))} ${text}</span>`).join('')}</div>`,
  'rt-climb': ({ tries }, word) => list(tries, word),
  'rt-tries': ({ tries }, word, inside) => list(tries, word, inside),
}

const list = (tries, word, inside = '') => `<ol class="tries">${tries.map(({ n, idea, kept, step, verdict }) => {
  const said = new RegExp(`<p n="${n}">([\\s\\S]*?)</p>`).exec(inside)?.[1] ?? escaped(idea)
  return `<li${kept ? ' class="kept"' : ''}><span>${n}</span><span>${said}</span><span>${escaped(kept && step ? step : word(verdict))}</span></li>`
}).join('')}</ol>`

const DEFAULTS = { this: 'this version', original: 'the original', wrong: 'wrong answer', same: 'no gain', unclear: 'unproven', over: 'over a limit', still: 'This drawing moves by a script, which does not run here: open the file in a browser.' }

/** `body` with the plain version of every component and scene inside it. */
export function withPlain(body, data) {
  const own = /<rt-words\b[^>]*>/i.exec(body)?.[0] ?? ''
  const word = (key) => new RegExp(`\\s${key.replace(/[^\w-]/g, '\\$&')}="([^"]*)"`, 'i').exec(own)?.[1] ?? DEFAULTS[key] ?? key.replaceAll('-', ' ')
  const drawn = [...body.matchAll(/\bscene\(\s*['"]([\w-]+)['"]/g)].map(([, id]) => id)
  const climbs = !/<rt-tries\b/i.test(body)
  return body
    .replace(/(<(rt-[\w-]+)\b[^>]*>)([\s\S]*?)(?=<\/\2>)/gi, (all, open, name, inside) => (PLAIN[name] && (name !== 'rt-climb' || climbs) ? `${open}${plain(PLAIN[name](data, word, inside))}${inside}` : all))
    .replace(/<figure\b[^>]*\bid="([\w-]+)"[^>]*>/gi, (open, id) => (drawn.includes(id) ? `${open}${plain(`<small>${escaped(word('still'))}</small>`)}` : open))
}
