// Makes an input nobody has seen, from a seed: `log` (a server's log), `records` (JSON lines) or
// `code` (a stretch of the library Node carries inside: real code, written by people).
//   node bench/make.mjs <kind> <seed>
const [kind, seed] = process.argv.slice(2)
let state = Number(seed) >>> 0 || 1
const roll = (n) => {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return Math.floor((state / 2 ** 32) * n)
}
const letters = 'etaoinshrdlucmfwypvbgkjqxz'
const word = () => Array.from({ length: 3 + roll(7) }, () => letters[Math.min(roll(26), roll(26))]).join('')
const words = Array.from({ length: 400 }, word)
const pick = () => words[Math.min(roll(400), roll(400), roll(400))]
const LINES = 1600

function log() {
  let clock = 1700000000 + roll(1e7)
  return Array.from({ length: LINES }, () => {
    clock += roll(9)
    return `${new Date(clock * 1000).toISOString()} ${['INFO', 'INFO', 'INFO', 'WARN', 'ERROR'][roll(5)]} ${pick()}.${pick()}: ${pick()} ${pick()} ${pick()} id=${roll(1e6)} took ${roll(900)}ms`
  })
}

const records = () => Array.from({ length: LINES }, (_, i) => JSON.stringify({ id: 1000 + i, name: `${pick()} ${pick()}`, tags: [pick(), pick()], score: roll(1000) / 10, active: roll(3) > 0 }))

function code() {
  process.noDeprecation = true
  const library = Object.entries(process.binding('natives')).filter(([name]) => !name.startsWith('internal/deps')).sort().map(([, text]) => text).join('\n')
  const from = roll(library.length - 140000)
  return library.slice(from, from + 140000).split('\n')
}

process.stdout.write(`${{ log, records, code }[kind]().join('\n')}\n`)
