// Makes a catalogue and what people typed, from a seed:   node bench/make.mjs <seed> <folder>
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [seed, folder] = process.argv.slice(2)
let state = Number(seed) >>> 0 || 1
const roll = (n) => {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return Math.floor((state / 2 ** 32) * n)
}
const pick = (list) => list[roll(list.length)]
const letters = 'abcdefghijklmnopqrstuvwxyz'
const syllable = () => pick('bcdfghklmnprstvz') + pick('aeiou') + (roll(3) ? '' : pick('nrslt'))
const words = Array.from({ length: 900 }, () => Array.from({ length: 2 + roll(2) }, syllable).join(''))
const names = Array.from({ length: 12000 }, () => Array.from({ length: 2 + roll(2) }, () => pick(words)).join(' ').slice(0, 27))

const typed = Array.from({ length: 30 }, () => {
  const name = [...pick(names)]
  for (let mistakes = 1 + roll(3); mistakes > 0; mistakes--) {
    const at = roll(name.length)
    if (roll(3) === 0) name.splice(at, 1)
    else if (roll(2) === 0) name.splice(at, 0, pick(letters))
    else name[at] = pick(letters)
  }
  return name.join('')
})
writeFileSync(join(folder, 'names'), `${names.join('\n')}\n`)
writeFileSync(join(folder, 'typed'), `${typed.join('\n')}\n`)
