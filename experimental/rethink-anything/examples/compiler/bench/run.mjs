// Runs one of the programs on numbers made from a seed and times it: the clock is here, out of the
// reach of what is timed.   node bench/run.mjs <program> <seed>
import { run } from '../lang.mjs'

const PROGRAMS = {
  // How many steps numbers take to reach 1.
  steps: `
    let n = input % 1000 + 1; let last = n + 9000; let most = 0;
    while n < last {
      let m = n; let steps = 0;
      while m > 1 { if m & 1 { m = m * 3 + 1; } else { m = m >> 1; } steps = steps + 1; }
      if steps > most { most = steps; }
      n = n + 1;
    }
    print most;`,
  // Primes by crossing out.
  sieve: `
    let size = 250000 + input % 1000; let out = array size; let count = 0; let i = 2;
    while i < size {
      if out[i] == 0 { count = count + 1; let j = i + i; while j < size { out[j] = 1; j = j + i; } }
      i = i + 1;
    }
    print count;`,
  // A checksum whose products do not fit in 32 bits, nor in the 53 a double keeps.
  mix: `
    let h = input; let i = 0;
    while i < 900000 { h = (h ^ i) * 1540483477; h = h ^ (h >> 15); i = i + 1; }
    print h;`,
}

const [name, seed] = process.argv.slice(2)
const start = performance.now()
const printed = run(PROGRAMS[name], Number(seed) | 0)
const ms = performance.now() - start
console.log(printed.join(' '))
console.error(`ms: ${ms.toFixed(4)}`)
