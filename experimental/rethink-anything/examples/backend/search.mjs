/** How many letters have to be added, removed or changed to get from `a` to `b`. */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    row = next
  }
  return row[b.length]
}

/** The ten names closest to `query`, the closest first; of equals, the one listed first. */
export function find(names, query) {
  return names
    .map((name, index) => ({ name, index, distance: distance(query, name) }))
    .sort((a, b) => a.distance - b.distance || a.index - b.index)
    .slice(0, 10)
    .map(({ name, distance }) => ({ name, distance }))
}
