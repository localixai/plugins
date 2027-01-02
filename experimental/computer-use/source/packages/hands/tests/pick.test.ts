/**
 * An option picked in a dropdown the page drew itself, as a person picks one: opened, looked at,
 * typed into where it is typed into, and the option pressed; one it has not is said with those it
 * has.
 */
import { describe, expect, test } from 'bun:test'

import { actOn } from '../src/acting.ts'
import type { PagePort } from '../src/page.ts'
import { fakePage, snapshot } from './support/page-port.ts'

/** Options by their names, their refs from `e20`. */
const list = (names: readonly string[]) =>
  names.map((name, at) => ({ ref: `e${20 + at}`, role: 'option', name }))

/** A page with such a dropdown: open or not, typed into or not, and what it shows at each look. */
const drawn = (open: boolean, typed: boolean, shown: () => readonly string[]) => {
  const fake = fakePage({
    snapshot: async () => ({ ...snapshot, elements: list(shown()) }),
    act: async (act) => {
      fake.asked.push(`${act.op} ${act.ref}${act.value === undefined ? '' : ` ${act.value}`}`)
      return act.op === 'select' ? { drawn: { open, typed } } : {}
    },
  })
  return fake
}

/** The option picked in it, as a program's `select` does. */
const select = (page: PagePort, value: string) =>
  actOn(page, 'select', { ref: 'e7', epoch: '1' }, { value })

describe('a dropdown the page drew itself', () => {
  test('it is opened, and its option pressed', async () => {
    const { page, asked } = drawn(false, false, () => ['Small', 'Large'])
    await select(page, 'large')
    expect(asked).toEqual(['select e7 large', 'click e7', 'click e21'])
  })

  test('one that is typed into is given the words when it does not show the option', async () => {
    let typed = false
    const { page, asked } = drawn(true, true, () => {
      if (!typed) return ((typed = true), ['Paphos'])
      return ['Limassol']
    })
    await select(page, 'Limassol')
    expect(asked).toEqual(['select e7 Limassol', 'type e7 Limassol', 'click e20'])
  })

  test('an option it has not is said with those it has', async () => {
    const { page } = drawn(false, false, () => ['Small', 'Large'])
    const done = select(page, 'Huge')
    expect(done).rejects.toThrow('no option "Huge": its options are: Small, Large')
  })
})
