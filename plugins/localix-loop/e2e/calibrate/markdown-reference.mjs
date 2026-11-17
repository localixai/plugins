// A reference implementation of the markdown task's dialect (e2e/fixtures/markdown/SPEC.md). Never
// copied into the fixture: it proves the visible and hidden cases agree with each other and with
// the spec, since every case must pass here.

const PUNCT = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'

const esc = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const isWord = (ch) => ch !== undefined && /[A-Za-z0-9]/.test(ch)
const isSpace = (ch) => ch === undefined || /\s/.test(ch)

function runAt(s, i) {
  let j = i
  while (s[j] === s[i]) j++
  return j - i
}

/** The first closing run of `ch` at or after `from`: preceded by non-space, of an allowed length. */
function closer(s, from, ch, lengthOk) {
  for (let j = from; j < s.length; j++) {
    if (s[j] === '\\') {
      j++
      continue
    }
    if (s[j] === '`') {
      const k = runAt(s, j)
      const end = s.indexOf('`'.repeat(k), j + k)
      if (end >= 0) j = end + k - 1
      continue
    }
    if (s[j] !== ch) continue
    const len = runAt(s, j)
    const after = s[j + len]
    if (lengthOk(len) && !isSpace(s[j - 1]) && !(ch === '_' && isWord(after))) return j
    j += len - 1
  }
  return -1
}

function link(s, i) {
  let j = i + 1
  let depth = 0
  for (; j < s.length; j++) {
    if (s[j] === '\\') {
      j++
      continue
    }
    if (s[j] === '[') depth++
    if (s[j] === ']') {
      if (depth === 0) break
      depth--
    }
  }
  if (j >= s.length || s[j + 1] !== '(') return null
  const m = /^\(([^\s()]*)(?:\s+"([^"]*)")?\)/.exec(s.slice(j + 1))
  if (!m) return null
  return { text: s.slice(i + 1, j), url: m[1], title: m[2], end: j + 1 + m[0].length }
}

export function inline(s) {
  let out = ''
  let i = 0
  while (i < s.length) {
    const c = s[i]
    if (c === '\\' && s[i + 1] === '\n') {
      out += '<br>\n'
      i += 2
      continue
    }
    if (c === '\\' && PUNCT.includes(s[i + 1] ?? '\u0000')) {
      out += esc(s[i + 1])
      i += 2
      continue
    }
    if (c === ' ') {
      const m = /^ +\n/.exec(s.slice(i))
      if (m) {
        out += m[0].length >= 3 ? '<br>\n' : '\n'
        i += m[0].length
        continue
      }
    }
    if (c === '`') {
      const k = runAt(s, i)
      let end = -1
      for (let j = i + k; j < s.length; j++) {
        if (s[j] === '`') {
          const len = runAt(s, j)
          if (len === k) {
            end = j
            break
          }
          j += len - 1
        }
      }
      if (end >= 0) {
        let code = s.slice(i + k, end).replace(/\n/g, ' ')
        if (code.length >= 2 && code.startsWith(' ') && code.endsWith(' ') && code.trim() !== '') code = code.slice(1, -1)
        out += `<code>${esc(code)}</code>`
        i = end + k
      } else {
        out += '`'.repeat(k)
        i += k
      }
      continue
    }
    if (c === '!' && s[i + 1] === '[') {
      const found = link(s, i + 1)
      if (found) {
        out += `<img src="${esc(found.url)}" alt="${esc(found.text)}"${found.title !== undefined ? ` title="${esc(found.title)}"` : ''}>`
        i = found.end
        continue
      }
    }
    if (c === '[') {
      const found = link(s, i)
      if (found) {
        out += `<a href="${esc(found.url)}"${found.title !== undefined ? ` title="${esc(found.title)}"` : ''}>${inline(found.text)}</a>`
        i = found.end
        continue
      }
    }
    if (c === '<') {
      const m = /^<(https?:\/\/[^\s<>]+)>/.exec(s.slice(i))
      if (m) {
        out += `<a href="${esc(m[1])}">${esc(m[1])}</a>`
        i += m[0].length
        continue
      }
    }
    if (c === '*' || c === '_') {
      const len = runAt(s, i)
      const opens = !isSpace(s[i + len]) && !(c === '_' && isWord(s[i - 1]))
      if (opens) {
        if (len >= 3) {
          const j = closer(s, i + 3, c, (n) => n >= 3)
          if (j > i + 3) {
            out += `<em><strong>${inline(s.slice(i + 3, j))}</strong></em>`
            i = j + 3
            continue
          }
        }
        if (len >= 2) {
          const j = closer(s, i + 2, c, (n) => n >= 2)
          if (j > i + 2) {
            out += `<strong>${inline(s.slice(i + 2, j))}</strong>`
            i = j + 2
            continue
          }
        }
        const j = closer(s, i + 1, c, (n) => n === 1 || n >= 3)
        if (j > i + 1) {
          out += `<em>${inline(s.slice(i + 1, j))}</em>`
          i = j + 1
          continue
        }
      }
      out += c.repeat(len)
      i += len
      continue
    }
    out += esc(c)
    i++
  }
  return out
}

const FENCE = /^```\s*([A-Za-z0-9_+-]*)\s*$/
const HEADING = /^(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/
const RULE = /^([-*_])(?: *\1){2,} *$/
const BULLET = /^([-*]) +(.*)$/
const ORDERED = /^(\d{1,9})\. +(.*)$/

function startsBlock(line) {
  return FENCE.test(line) || HEADING.test(line) || RULE.test(line) || line.startsWith('>') || BULLET.test(line) || ORDERED.test(line)
}

/** Blocks of `lines`, as { type, html } so a list item can unwrap its paragraphs. */
function parse(lines) {
  const out = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (line.trim() === '') {
      i++
      continue
    }
    let m = FENCE.exec(line)
    if (m) {
      const body = []
      i++
      while (i < lines.length && !/^```\s*$/.test(lines[i])) body.push(lines[i++])
      i++
      const cls = m[1] ? ` class="language-${esc(m[1])}"` : ''
      out.push({ type: 'code', html: `<pre><code${cls}>${esc(body.map((l) => `${l}\n`).join(''))}</code></pre>` })
      continue
    }
    m = HEADING.exec(line)
    if (m) {
      const text = (m[2] ?? '').replace(/(^|[ \t]+)#+$/, '').trim()
      out.push({ type: 'heading', html: `<h${m[1].length}>${inline(text)}</h${m[1].length}>` })
      i++
      continue
    }
    if (RULE.test(line)) {
      out.push({ type: 'rule', html: '<hr>' })
      i++
      continue
    }
    if (line.startsWith('>')) {
      const inner = []
      while (i < lines.length && lines[i].startsWith('>')) inner.push(lines[i++].replace(/^> ?/, ''))
      out.push({ type: 'quote', html: `<blockquote>\n${render(parse(inner))}\n</blockquote>` })
      continue
    }
    const bullet = BULLET.exec(line)
    const ordered = ORDERED.exec(line)
    if (bullet || ordered) {
      const same = (l) => (bullet ? BULLET.exec(l)?.[1] === bullet[1] : ORDERED.test(l))
      const items = []
      while (i < lines.length && same(lines[i])) {
        const first = (bullet ? BULLET : ORDERED).exec(lines[i])[2]
        const body = [first]
        i++
        while (i < lines.length && lines[i].startsWith('  ') && lines[i].trim() !== '') body.push(lines[i++].slice(2))
        const blocks = parse(body)
        const parts = blocks.map((block) => (block.type === 'paragraph' ? block.inner : block.html))
        items.push(`<li>${parts.join('\n')}${parts.length > 1 ? '\n' : ''}</li>`)
      }
      const tag = bullet ? 'ul' : 'ol'
      const start = ordered && Number(ordered[1]) !== 1 ? ` start="${Number(ordered[1])}"` : ''
      out.push({ type: 'list', html: `<${tag}${start}>\n${items.join('\n')}\n</${tag}>` })
      continue
    }
    const para = []
    while (i < lines.length && lines[i].trim() !== '' && (para.length === 0 || !startsBlock(lines[i]))) para.push(lines[i++].replace(/^[ \t]+/, ''))
    const text = para.join('\n').replace(/[ \t]+$/, '')
    const innerHtml = inline(text)
    out.push({ type: 'paragraph', inner: innerHtml, html: `<p>${innerHtml}</p>` })
  }
  return out
}

function render(blocks) {
  return blocks.map((block) => block.html).join('\n')
}

export function markdown(source) {
  return render(parse(source.replace(/\r\n?/g, '\n').split('\n')))
}
