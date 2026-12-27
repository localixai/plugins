// The components a result page is put together from. It runs in the page's head: the agent's own scripts
// call `scene`, and what they and the <rt-…> elements need is set up once the page is read.
//
//   scene('id', { seconds: 8, height: 320, draw({ ctx, t, width, height, ink, part, mix, text }) { … } })
//
// `draw` paints the whole picture for one moment: t goes from 0 to 1. So a scene can be replayed, resized
// and shown standing still, at its end, to those who asked for less motion.
(() => {
  const root = document.documentElement
  const [, at] = /^#still(?:=([\d.]+))?$/.exec(location.hash) ?? []
  const still = location.hash.startsWith('#still') || matchMedia('(prefers-reduced-motion: reduce)').matches
  const rest = Math.min(1, Number(at ?? 1))
  const problems = []
  const scenes = []
  const redraws = new Set()
  root.classList.add('script')
  if (!still) root.classList.add('moves')
  addEventListener('error', (event) => {
    problems.push(event.message)
    root.classList.remove('moves') // whatever broke, the words stay readable
  })

  const WORDS = {
    before: 'before', now: 'now', this: 'this version', original: 'the original', replay: 'Play again', 'answers-differ': 'answers differ',
    first: 'opened', wrong: 'wrong answer', worse: 'worse', 'worse-on': 'worse on one', same: 'no gain', unclear: 'unproven', over: 'over a limit',
    broken: 'did not build', remembers: 'remembered', refused: 'not judged', flaky: 'not judged', 'best-wrong': 'not judged', fell: 'fell later',
  }
  const word = (key) => document.querySelector('rt-words')?.getAttribute(key) ?? WORDS[key] ?? key

  // A figure comes as English writes it; the page's language has its own signs.
  const parts = new Intl.NumberFormat(document.documentElement.lang || 'en').formatToParts(12345.6)
  const signs = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  const local = (text) => text.replace(/[.,]/g, (sign) => (sign === '.' ? signs.decimal : signs.group ?? ''))

  const clamp = (x) => Math.min(1, Math.max(0, x))
  const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2)
  const settle = (x) => 1 - (1 - x) ** 4
  const el = (tag, attributes = {}, ...children) => {
    const node = tag === 'svg' || tag.startsWith('svg:') ? document.createElementNS('http://www.w3.org/2000/svg', tag.replace('svg:', '')) : document.createElement(tag)
    for (const [name, value] of Object.entries(attributes)) if (value !== undefined && value !== false) node.setAttribute(name, value)
    node.append(...children)
    return node
  }

  /** Calls `begin` once, when enough of `node` is on the screen. */
  function whenSeen(node, begin, threshold = 0.3) {
    if (still) return begin()
    const watcher = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      watcher.disconnect()
      begin()
    }, { threshold })
    watcher.observe(node)
  }

  /**
   * Runs `frame` from 0 to 1 once `node` is seen; a hidden tab holds the time still. Returns the player:
   * `toggle` plays, holds, or plays again from the start; `seek` goes to a moment and stays there.
   */
  function player(node, seconds, frame, changed = () => {}) {
    let turn = 0
    let t = still ? rest : 0
    let playing = false
    const go = (moment, on) => {
      t = moment
      playing = on
      frame(t)
      changed(t, playing)
    }
    const run = () => {
      const mine = ++turn
      let last
      const step = (now) => {
        if (mine !== turn) return
        const next = clamp(t + Math.min(now - (last ?? now), 100) / 1000 / seconds)
        last = now
        go(next, next < 1)
        if (next < 1) requestAnimationFrame(step)
      }
      go(t === 1 ? 0 : t, true)
      requestAnimationFrame(step)
    }
    const seek = (moment) => {
      turn += 1
      go(moment, false)
    }
    go(t, false)
    if (!still) whenSeen(node, () => { if (turn === 0) run() })
    return { seek, toggle: () => (playing ? seek(t) : run()) }
  }

  const ICONS = { play: 'M5 3.2v9.6l8-4.8z', hold: 'M4.5 3h2.4v10H4.5zM9.1 3h2.4v10H9.1z' }

  /** The time under a scene: play or hold, and a rail to drag through it. */
  function rail(label) {
    const button = el('button', { type: 'button', 'aria-label': word('replay') })
    button.innerHTML = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path/></svg>'
    const input = el('input', { type: 'range', min: 0, max: 1, step: 0.001, 'aria-label': label ?? word('replay') })
    const show = (t, playing) => {
      input.value = t
      input.style.setProperty('--done', t)
      button.setAttribute('aria-pressed', playing)
      button.querySelector('path').setAttribute('d', ICONS[playing ? 'hold' : 'play'])
    }
    return { node: el('div', { class: 'rail' }, button, input), button, input, show }
  }

  /** A canvas in `host` that `draw` paints, as wide as its place and in the theme's colours. A height may follow from the width. */
  function stage(host, { seconds = 8, height: tall = 320, draw, label, time = true }) {
    const canvas = el('canvas', { role: 'img', 'aria-label': label })
    const box = el('div', { class: 'stage' }, canvas)
    host.prepend(box)
    let moment = 0
    let failed = false
    const paint = (t) => {
      moment = t
      const width = box.clientWidth
      if (failed || !width) return
      const height = typeof tall === 'function' ? tall(width) : tall
      const scale = Math.max(2, devicePixelRatio)
      canvas.style.height = `${height}px`
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
      const ctx = canvas.getContext('2d')
      ctx.scale(scale, scale)
      const style = getComputedStyle(root)
      const ink = Object.fromEntries(['page', 'text', 'second', 'third', 'line', 'dim', 'spark', 'ember'].map((name) => [name, style.getPropertyValue(`--${name}`).trim()]))
      const { fontFamily } = getComputedStyle(document.body)
      const text = (words, x, y, { size = 14, color = ink.second, align = 'left', weight = 400 } = {}) => {
        ctx.font = `${weight} ${size}px ${fontFamily}`
        ctx.fillStyle = color
        ctx.textAlign = align
        ctx.fillText(words, x, y)
      }
      // The i-th of n things sets out a little after the one before; together they take the whole stretch.
      const part = (from, to, i = 0, n = 1) => {
        const own = n > 1 ? (to - from) * 0.4 : to - from
        return ease(clamp((t - from - (n > 1 ? ((to - from - own) * i) / (n - 1) : 0)) / own))
      }
      const mix = (a, b, x) => a + (b - a) * x
      try {
        draw({ ctx, t, width, height, ink, part, mix, text })
      } catch (error) {
        failed = true
        problems.push(`the scene in #${host.id || host.localName}: ${error.message}`)
        box.remove()
      }
    }
    const bar = time ? rail(label) : undefined
    const { toggle, seek } = player(box, seconds, paint, bar?.show)
    if (bar) {
      bar.button.addEventListener('click', toggle)
      bar.input.addEventListener('input', () => seek(Number(bar.input.value)))
      box.append(bar.node)
    }
    redraws.add(() => paint(moment))
    new ResizeObserver(() => paint(moment)).observe(box)
  }

  globalThis.scene = (id, options) => scenes.push([id, options])

  /** Rows of bars; each has its name, what stands at the right, and `[class, part of the width, text]` a bar. */
  function bars(node, rows, close) {
    let at = 0
    node.append(el('div', { class: close ? 'bars close' : 'bars' }, ...rows.map(({ name, gain, lines }) => el('div', {},
      el('header', {}, el('span', {}, name), el('b', {}, local(gain))),
      ...lines.map(([kind, share, text]) => el('div', { class: `bar ${kind}` }, el('i', { style: `--part:${share};--at:${at++}` }), local(text)))))))
    whenSeen(node, () => node.classList.add('run'))
  }

  const SHADES = ['--text', '--second', '--third', '--dim']
  const WHEEL = 1.1 // the height of a digit on its wheel, as in page.css
  const SIZE = { width: 720, height: 220, edge: 8 }

  const components = {
    // Wheels of digits, as on a meter: the last one turns with the value, each other one as its
    // neighbour goes from nine to nought.
    'rt-gain': (node, { gain }) => {
      const digits = gain.text.replace(/\D/g, '').length
      const unit = 10 ** -(/\.(\d+)/.exec(gain.text)?.[1].length ?? 0)
      let place = 10 ** digits * unit
      const wheels = []
      const figure = [...gain.text].map((sign) => {
        if (!/\d/.test(sign)) return local(sign)
        place /= 10
        const reel = el('span', { class: 'reel' }, ...[...'01234567890'].map((digit) => el('span', {}, digit)))
        wheels.push({ reel, steps: Math.round(place / unit), place })
        return el('span', { class: 'wheel' }, reel)
      })
      node.append(el('b', { role: 'img', 'aria-label': local(gain.text) }, ...figure), el('small', {}, local(`${gain.low} – ${gain.high}`)))
      const end = Math.round(Number.parseFloat(gain.text) / unit)
      const start = Math.min(end, Math.round(1 / unit))
      player(node, 2.4, (t) => {
        const value = start + (end - start) * settle(t)
        const whole = Math.floor(value + 1e-9)
        for (const { reel, steps, place } of wheels) {
          const turning = whole % steps === steps - 1 ? Math.max(0, value - whole) : 0
          reel.style.translate = `0 ${(-(Math.floor(whole / steps) % 10) - turning) * WHEEL}em`
          reel.parentNode.style.opacity = place > 1 && whole + turning < steps ? 0 : 1
        }
      })
    },

    // In the time, or the space, of one original: how many of the new version.
    'rt-race': (node, { gain }) => stage(node, {
      seconds: 5, height: 116, time: false, label: `${word('before')}: 1, ${word('now')}: ${local(gain.text)}`,
      draw({ ctx, t, width, ink, text }) {
        const row = (y, name, count, color, one) => {
          text(name, 0, y, { color: ink.third })
          text(count, width, y, { color, align: 'right', weight: 600 })
          ctx.fillStyle = color
          const gap = one > 6 ? 2 : one > 3 ? 1 : 0
          if (gap === 0) return ctx.fillRect(0, y + 12, width * t, 20)
          for (let x = 0; x < width * t - 0.01; x += one) ctx.fillRect(x, y + 12, Math.min(one - gap, width * t - x), 20)
        }
        row(14, word('before'), String(Math.floor(t + 1e-9)), ink.third, width)
        row(82, word('now'), t === 1 ? local(gain.text).replace('×', '') : String(Math.floor(t * gain.gain)), ink.text, width / gain.gain)
      },
    }),

    'rt-scenarios': (node, { scenarios, unit }) => bars(node, scenarios.map(({ name, text, before, now }) => {
      const most = Math.max(before.value, now.value)
      return { name: unit ? `${word(name)}, ${word(unit)}` : word(name), gain: text, lines: [['', before.value / most, `${word('before')} ${before.text}`], ['now', now.value / most, `${word('now')} ${now.text}`]] }
    })),

    'rt-rivals': (node, { gain, rivals }) => {
      const field = [{ name: word('this'), kind: 'now', ...gain }, { name: word('original'), kind: '', gain: 1, text: '1×' }, ...rivals.map((rival) => ({ ...rival, kind: '', name: rival.right ? rival.name : `${rival.name} (${word('answers-differ')})` }))].sort((a, b) => b.gain - a.gain)
      bars(node, field.map(({ name, kind, gain: times, text }) => ({ name, gain: text, lines: [[kind, times / field[0].gain, '']] })), true)
    },

    // What else changed: how many times the original's time or memory it takes now.
    'rt-costs': (node, { costs }) => bars(node, costs.map(({ measure, gain: ratio, text }) => {
      const most = Math.max(1, ratio)
      return { name: word(measure), gain: text, lines: [['', 1 / most, word('before')], ['now', ratio / most, word('now')]] }
    })),

    // The lengths are logarithms: factors that multiply to the whole lie side by side.
    'rt-levels': (node, { levels }) => {
      const shade = (index) => `--shade:var(${SHADES[index % SHADES.length]})`
      node.append(
        el('div', { class: 'stack', 'aria-hidden': 'true' }, ...levels.map(({ gain }, index) => el('i', { style: `${shade(index)};--part:${Math.log(gain).toFixed(4)};--at:${index * 3}` }))),
        el('div', { class: 'legend' }, ...levels.map(({ level, text }, index) => el('span', {}, el('i', { style: shade(index) }), `${word(level)} ${local(text)}`))),
      )
      whenSeen(node, () => node.classList.add('run'))
    },

    // Every try from left to right; the line is the champion, on a logarithmic scale.
    'rt-climb': (node, { tries }) => {
      const { width, height, edge } = SIZE
      const top = Math.max(Math.log(1.01), ...tries.map(({ gain }) => Math.log(gain ?? 1)))
      const x = (index) => edge + ((width - 2 * edge) * index) / tries.length
      const y = (gain) => height - edge - ((height - 2 * edge) * Math.max(0, Math.log(gain))) / top
      let best = 1
      let way = `M${x(0)} ${y(1)}`
      const dots = tries.map((entry, index) => {
        if (entry.leads) best = entry.gain
        way += `H${x(index + 1)}V${y(best)}`
        const dot = el('svg:circle', { cx: x(index + 1), cy: y(entry.kept ? entry.gain : best), r: entry.kept ? 4.5 : 3.5, class: entry.kept && 'kept', 'data-try': entry.n, style: `--at:${(index + 1) / tries.length}` })
        dot.append(el('svg:title', {}, `${entry.n}. ${said(node, entry)}`))
        return dot
      })
      const chart = el('svg', { class: 'climb', viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `${tries.length}: 1× – ${best.toPrecision(3)}×` })
      chart.append(el('svg:line', { x1: 0, x2: width, y1: y(1), y2: y(1) }), el('svg:path', { d: way, pathLength: 1 }), ...dots)
      node.replaceChildren(chart)
      whenSeen(node, () => node.classList.add('run'))
    },

    'rt-tries': (node, { tries }) => {
      const rows = tries.map((entry) => {
        const outcome = entry.kept && entry.verdict !== 'first' ? local(entry.step) : word(entry.kept || entry.verdict !== 'better' ? entry.verdict : 'fell')
        return el('li', { class: entry.kept && 'kept', 'data-try': entry.n }, el('span', {}, String(entry.n)), el('span', {}, said(node, entry)), el('span', {}, outcome))
      })
      node.replaceChildren(el('ol', { class: 'tries' }, ...rows))
    },
  }

  /** A try in the page's words, `<p n="4">…</p>` inside the component, or else in the search's. */
  const said = (node, { n, idea }) => node.querySelector(`p[n="${n}"]`)?.textContent.trim() ?? idea

  // A try pointed at in the list is found in the climb, and the other way round.
  addEventListener('pointerover', ({ target }) => {
    const n = target.closest?.('[data-try]')?.dataset.try
    for (const node of document.querySelectorAll('[data-try]')) node.classList.toggle('lit', node.dataset.try === n)
  })

  addEventListener('DOMContentLoaded', () => {
    const data = JSON.parse(document.getElementById('rethink-data').textContent)
    for (const node of document.querySelectorAll('.plain')) node.remove()
    for (const [name, build] of Object.entries(components)) for (const node of document.querySelectorAll(name)) build(node, data)
    for (const [id, options] of scenes) {
      const host = document.getElementById(id)
      if (host) stage(host, { label: host.querySelector('figcaption')?.textContent.trim(), ...options })
      else problems.push(`scene('${id}'): no element has that id`)
    }
    let batch = 0
    for (const node of document.querySelectorAll('main > *')) {
      whenSeen(node, () => {
        node.style.setProperty('--wait', `${batch++ * 100}ms`)
        node.classList.add('in')
        setTimeout(() => { batch = 0 }, 50)
      }, 0)
    }
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => redraws.forEach((redraw) => redraw()))
  })
  // What the one who made the page asks after a look at it: scripts/rethink.mjs page … --look.
  addEventListener('load', () => {
    if (root.scrollWidth > innerWidth) problems.push(`something is wider than the page at ${innerWidth} pixels`)
    root.dataset.height = Math.ceil(document.querySelector('main').getBoundingClientRect().height)
    root.dataset.problems = JSON.stringify(problems)
  })
})()
