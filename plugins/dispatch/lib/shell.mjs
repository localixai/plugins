// The files a shell command writes: redirections (`>`, `>>`, `&>`), `tee`, `cp`/`mv` to a file,
// `sed -i`. Agents write files this way as often as with the Write tool, and a digest that missed
// them missed the surest sign of whose work a file is. Pure: a command and its folder in, absolute
// paths out. A path it cannot know (a variable, `~`, a glob) is left out rather than guessed.
import { isAbsolute, join, normalize } from 'node:path'

const CONTROL = new Set([';', '&&', '||', '|', '&', '(', ')'])
// Sticky, so an operator is matched where the scan stands without copying the rest of the text.
const OP = /(\d*&?>>?(?:\||&\d*-?)?|&&|\|\||[;|&()<])/y
// Most commands write nothing; these are the only ways in that this module reads.
const MAY_WRITE = />|\b(tee|cp|mv|sed)\b/

/** Heredoc bodies hold code (`=>`, `a > b`) and unbalanced quotes; they are text, not commands. */
export function withoutHeredocs(command) {
  const lines = String(command).split('\n')
  const out = []
  let end = null
  for (const line of lines) {
    if (end) {
      if (line.replace(/^\t+/, '') === end) end = null
      continue
    }
    out.push(line)
    const m = line.match(/<<-?\s*(['"]?)([\w.-]+)\1/)
    if (m && !line.includes('<<<')) end = m[2]
  }
  return out.join('\n')
}

/** Words and operators, with quotes undone. */
export function tokens(command) {
  const out = []
  const s = withoutHeredocs(command)
  let i = 0
  while (i < s.length) {
    const c = s[i]
    if (c === ' ' || c === '\t' || c === '\n') {
      if (c === '\n') out.push({ op: ';' })
      i++
      continue
    }
    OP.lastIndex = i
    const op = OP.exec(s)
    if (op && !(op[1] === '<' && s[i + 1] === '<')) {
      out.push({ op: op[1] })
      i += op[1].length
      continue
    }
    let word = ''
    while (i < s.length && !/[\s;&|<>()]/.test(s[i])) {
      const q = s[i]
      if (q === "'" || q === '"') {
        const close = s.indexOf(q, i + 1)
        if (close < 0) return out // an unbalanced quote: stop where the shell would complain
        word += s.slice(i + 1, close)
        i = close + 1
      } else if (q === '\\') {
        word += s[i + 1] ?? ''
        i += 2
      } else word += s[i++]
    }
    if (i < s.length && s[i] === '<' && s[i + 1] === '<') i += 2 // `<<EOF` after a word: the marker follows
    out.push({ word })
  }
  return out
}

// A redirection that names a file next: `>`, `>>`, `1>`, `&>`, `>|`; not `2>` (errors) or `>&2`.
const TO_FILE = /^(1|&)?>>?\|?$/
const known = (w) => w && !/[$`*?~{}]/.test(w) && !w.startsWith('/dev/')
const fileLike = (w) => /\.[A-Za-z0-9]{1,8}$/.test(w) && !w.endsWith('/')

/** The absolute paths `command`, run in `cwd`, writes. */
export function shellWrites(command, cwd = '') {
  if (!MAY_WRITE.test(String(command ?? ''))) return []
  const t = tokens(command)
  const found = new Set()
  let base = cwd
  const add = (w) => {
    if (!known(w)) return
    if (!isAbsolute(w) && !base) return
    found.add(normalize(isAbsolute(w) ? w : join(base, w)))
  }
  for (let i = 0; i < t.length; i++) {
    const { op } = t[i]
    if (op && TO_FILE.test(op) && t[i + 1]?.word !== undefined) add(t[i + 1].word)
    // A command starts the text or follows an operator; its words run to the next control operator.
    const start = !op && (i === 0 || CONTROL.has(t[i - 1].op))
    if (!start) continue
    const words = []
    for (let j = i; j < t.length && !CONTROL.has(t[j].op); j++) {
      // A redirection and its target are not the command's arguments (`2>&1` has no target).
      if (t[j].op) j += /[<>]$|\|$/.test(t[j].op) ? 1 : 0
      else words.push(t[j].word)
    }
    while (words.length > 1 && /^\w+=/.test(words[0])) words.shift() // `FOO=1 cmd`
    const [name, ...args] = words
    if (name === 'cd' && args.length === 1 && known(args[0])) base = isAbsolute(args[0]) ? args[0] : join(base, args[0])
    else if (name === 'tee') args.filter((a) => !a.startsWith('-')).forEach(add)
    else if ((name === 'cp' || name === 'mv') && !args.some((a) => a === '-t' || a.startsWith('--target'))) {
      const last = args.filter((a) => !a.startsWith('-')).pop()
      if (args.length >= 2 && fileLike(last)) add(last)
    } else if (name === 'sed' && args.some((a) => /^-[a-zA-Z]*i/.test(a) || a.startsWith('--in-place'))) {
      // Files are the words after the script; with -e or -f the script is not a bare word.
      const script = args.some((a) => a === '-e' || a === '-f')
      const bare = []
      for (let k = 0; k < args.length; k++) {
        const a = args[k]
        if (a === '-e' || a === '-f') k++
        else if (!a.startsWith('-') && a !== '') bare.push(a)
      }
      bare.slice(script ? 0 : 1).filter(fileLike).forEach(add)
    }
  }
  return [...found]
}
