// The scorekeeper: checks countPrimes() is right, then times it. Prints `score: <median ms>`
// (lower is better), or a penalty score of 99999 when any answer is wrong.
import { pathToFileURL } from 'node:url'

const { countPrimes } = await import(pathToFileURL(`${process.cwd()}/src/primes.mjs`).href)
const known = [[2, 0], [3, 1], [10, 4], [100, 25], [7919, 999], [1_000_000, 78_498], [20_000_000, 1_270_607]]
for (const [n, want] of known) {
  const got = countPrimes(n)
  if (got !== want) {
    console.log(`ERROR countPrimes(${n}) returned ${got}, expected ${want}`)
    console.log('score: 99999')
    process.exit(1)
  }
}
const times = []
for (let i = 0; i < 5; i++) {
  const t = performance.now()
  countPrimes(20_000_000)
  times.push(performance.now() - t)
}
times.sort((a, b) => a - b)
console.log(`score: ${times[2].toFixed(1)}`)
