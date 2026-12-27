// Counts the primes below n.

export function countPrimes(n) {
  const isComposite = []
  let count = 0
  for (let i = 2; i < n; i++) {
    if (isComposite[i]) continue
    count++
    for (let j = i * i; j < n; j += i) isComposite[j] = true
  }
  return count
}
