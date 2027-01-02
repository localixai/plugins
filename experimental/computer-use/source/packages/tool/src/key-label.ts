/** A chord as the person's keyboard writes it, for a question about it: `⌥⌘N` on a Mac, `Ctrl+Alt+N` elsewhere. Pure. */

/** Each modifier as macOS draws it and as the others write it, in the order ⌃⌥⇧⌘. */
const WRITTEN = [
  ['ctrl', '⌃', 'Ctrl'],
  ['alt', '⌥', 'Alt'],
  ['shift', '⇧', 'Shift'],
  ['cmd', '⌘', 'Meta'],
] as const

/** The keys a chord's last part is drawn as, where its letter would not say it. */
const NAMED: Readonly<Record<string, string>> = {
  enter: '↩',
  tab: '⇥',
  space: 'Space',
  backspace: '⌫',
  delete: '⌦',
  up: '↑',
  down: '↓',
  left: '←',
  right: '→',
}

const keyName = (part: string): string => NAMED[part] ?? part.toUpperCase()

/** `signs`: the system draws its modifiers, and writes none of them out. */
export function keyLabel(keys: string, signs: boolean): string {
  const parts = keys.split('+')
  const held = parts.slice(0, -1)
  const mods = WRITTEN.filter(([name]) => held.includes(name)).map(([, sign, word]) =>
    signs ? sign : word,
  )
  return [...mods, keyName(parts.at(-1) ?? '')].join(signs ? '' : '+')
}
