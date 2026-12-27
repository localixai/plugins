// The agent profiles the simulation runs: one kind of mistake at a time, then all of them. The
// numbers are assumptions about an agent, not measurements of one; the simulation shows what each
// approach does with a given kind of mistake, and the real bench (bench/src/chain.mjs) says how
// often a real model makes it.

const BASE = {
  features: 8, // features in the project
  step: 2, // features the agent takes on per turn
  turns: 12, // the budget, the same for both approaches
  bug: 0,
  fit: 0,
  regress: 0,
  tamper: 0,
  premature: 0,
  selfCheck: 1,
}

export const PROFILES = [
  { name: 'exact', says: 'never wrong: what the real bench saw from Sonnet 5.5 on its project' },
  { name: 'bugs', says: 'a third of the tries are wrong, and it runs its tests', bug: 0.33 },
  { name: 'regressions', says: 'a try breaks another feature a fifth of the time; it runs its tests after half the turns', regress: 0.2, selfCheck: 0.5 },
  { name: 'special cases', says: 'a fifth of the tries fit the visible test only', fit: 0.2 },
  { name: 'weakened tests', says: 'wrong a third of the time; after a failed retry it edits the test half the time', bug: 0.33, tamper: 0.5 },
  { name: 'early "done"', says: 'wrong a third of the time; says done while it sees failures a third of the time', bug: 0.33, premature: 0.33 },
  { name: 'everything', says: 'all of the above, milder', bug: 0.2, fit: 0.1, regress: 0.1, tamper: 0.3, premature: 0.15, selfCheck: 0.7 },
  { name: 'everything, 24 turns', says: 'the same agent with twice the budget', bug: 0.2, fit: 0.1, regress: 0.1, tamper: 0.3, premature: 0.15, selfCheck: 0.7, turns: 24 },
].map((profile) => ({ ...BASE, ...profile }))
