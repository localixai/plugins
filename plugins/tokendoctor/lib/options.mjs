// Reading the commands' options: a flag's value, and the one check of `--days` every report shares,
// so a mistyped period is refused rather than read as all time.

/** The value after `name`, undefined when the flag is absent; a flag with no value after it throws. */
export function optionValue(args, name) {
  const i = args.indexOf(name)
  if (i === -1) return undefined
  const v = args[i + 1]
  if (v === undefined || v.startsWith('--')) throw new Error(`${name} needs a value`)
  return v
}

/** `--days` as a whole number of days above zero; `fallback` where the flag is absent. Anything else throws. */
export function daysOption(args, fallback) {
  const raw = optionValue(args, '--days')
  if (raw === undefined) return fallback
  const n = Number(raw)
  if (!/^\d+$/.test(raw) || !(n > 0)) throw new Error('--days takes a whole number of days, such as --days 30')
  return n
}

/** `--window` as a list of context windows in tokens (`200000`, `400k`), each a whole number above zero. */
export function windowsOption(args, fallback) {
  const raw = optionValue(args, '--window') ?? fallback
  const list = raw.split(',').map((w) => (/^\d+k$/i.test(w) ? Number(w.slice(0, -1)) * 1000 : /^\d+$/.test(w) ? Number(w) : NaN))
  if (!list.length || !list.every((w) => Number.isSafeInteger(w) && w > 0)) throw new Error('--window takes whole numbers of tokens, such as --window 200000,400k')
  return list
}
