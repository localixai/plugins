/** Command-line words: positionals, and `--name value` or `--flag` options. */
export interface Args {
  readonly positional: readonly string[]
  readonly options: Readonly<Record<string, string>>
}

export const parseArgs = (words: readonly string[]): Args => {
  const positional: string[] = []
  const options: Record<string, string> = {}
  for (let i = 0; i < words.length; i++) {
    const word = words[i] ?? ''
    if (!word.startsWith('--')) {
      positional.push(word)
      continue
    }
    const next = words[i + 1]
    const name = word.slice(2)
    if (next === undefined || next.startsWith('--')) options[name] = 'true'
    else {
      options[name] = next
      i++
    }
  }
  return { positional, options }
}
