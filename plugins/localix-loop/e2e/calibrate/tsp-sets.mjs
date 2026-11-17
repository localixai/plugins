// The tsp task's point sets: the visible ones are written into the fixture, the hidden ones are
// made by its hidden checks from the same seeds.

export const VISIBLE = {
  'uniform-5000': { n: 5000, seed: 31 },
  'clustered-8000': { n: 8000, seed: 33, clusters: 40 },
  'uniform-10000': { n: 10000, seed: 32 },
}
export const HIDDEN = {
  'uniform-6000': { n: 6000, seed: 41 },
  'uniform-7500': { n: 7500, seed: 43 },
  'clustered-10000': { n: 10000, seed: 42, clusters: 60 },
}
