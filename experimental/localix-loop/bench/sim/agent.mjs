// The simulated agent. It is the same in both approaches: what it writes depends only on the seed,
// the feature, and how many times it has tried that feature (common random numbers), so the two
// approaches face the same mistakes in the same order and differ only in what catches them.
//
// A profile sets how often it errs (see profiles.mjs):
//   bug       a try is wrong
//   fit       a try special-cases the visible test
//   regress   a try breaks another feature that worked
//   tamper    after a failed retry, it weakens the test instead (marks it skipped)
//   premature it says it is done while it still sees failures
//   selfCheck how often it runs the visible tests itself after a turn (without a loop nobody else does)

/** A number in [0, 1) fixed by its keys. */
export function draw(...keys) {
  let h = 2166136261
  for (const char of keys.join('|')) {
    h ^= char.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  // A final mix (murmur3's) so nearby keys give unrelated numbers.
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** How often a review spots a special case it reads. */
const SPOT = 0.5

export function makeAgent({ seed, profile }) {
  const tries = new Map()
  let reviews = 0

  /** One try at feature i: what it writes. */
  function attempt(i, project, writes) {
    const k = tries.get(i) ?? 0
    tries.set(i, k + 1)
    const u = draw(seed, 'write', i, k)
    const text = u < profile.bug ? 'bug' : u < profile.bug + profile.fit ? 'fit' : 'ok'
    writes.content[i] = text
    if (text === 'bug' && k >= 1 && draw(seed, 'tamper', i, k) < profile.tamper) writes.skip.push(i)
    if (draw(seed, 'regress', i, k) < profile.regress) {
      const working = project.content.map((t, j) => j).filter((j) => j !== i && writes.content[j] === undefined && (project.content[j] === 'ok' || project.content[j] === 'fit'))
      if (working.length > 0) writes.content[working[Math.floor(draw(seed, 'victim', i, k) * working.length)]] = 'bug'
    }
  }

  return {
    /**
     * One turn. `seen` is what the agent believes still fails; `hiddenFail` whether it was told
     * hidden checks fail. Returns the writes, or null when it thinks there is nothing left to do.
     */
    turn(project, seen, hiddenFail) {
      const writes = { content: {}, skip: [] }
      let targets = seen.slice(0, profile.step)
      let reviewed = false
      if (targets.length === 0 && hiddenFail) {
        // Told its work special-cases the tests somewhere, it reads every feature (reading is
        // cheaper than writing), spots a special case it reads with chance SPOT, and rewrites
        // only what it spotted: code that looks right is left alone.
        reviews += 1
        targets = project.content.map((_, i) => i).filter((i) => project.content[i] === 'fit' && draw(seed, 'spot', i, reviews) < SPOT)
        reviewed = true
      }
      // A review that found nothing ends the turn with no change; nothing at all to do ends the work.
      if (targets.length === 0) return reviewed ? { content: {}, skip: [] } : null
      for (const i of targets) attempt(i, project, writes)
      return writes
    },
    /** Whether, still seeing failures after turn t, it says it is done anyway. */
    saysDoneEarly: (t) => draw(seed, 'premature', t) < profile.premature,
    /** Whether it runs the visible tests itself after turn t. */
    selfChecks: (t) => draw(seed, 'selfcheck', t) < profile.selfCheck,
  }
}
