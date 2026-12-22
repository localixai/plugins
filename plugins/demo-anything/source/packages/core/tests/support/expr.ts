/**
 * Evaluates the subset of ffmpeg's expression language the core prints (numbers, + - * /,
 * `clip`, `pow`, `lt`, `if`, `between`, `not`), so a test can hold the printed expression to the
 * function it was printed from.
 */
const FNS = {
  clip: (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v)),
  pow: (a: number, b: number): number => a ** b,
  lt: (a: number, b: number): number => (a < b ? 1 : 0),
  iff: (c: number, a: number, b: number): number => (c !== 0 ? a : b),
  between: (v: number, a: number, b: number): number => (v >= a && v <= b ? 1 : 0),
  not: (v: number): number => (v === 0 ? 1 : 0),
}

const SAFE = /^[\d\s.+\-*/(),a-zA-Z_]*$/

export const evalExpr = (expr: string, vars: Record<string, number>): number => {
  if (!SAFE.test(expr)) throw new Error(`unexpected character in ${expr}`)
  const body = expr.replaceAll('if(', 'iff(')
  const names = [...Object.keys(FNS), ...Object.keys(vars)]
  // oxlint-disable-next-line typescript/no-implied-eval -- the test's own printed expressions only
  const fn = new Function(...names, `return (${body})`) as (...args: unknown[]) => number
  return fn(...Object.values(FNS), ...Object.values(vars))
}
