/**
 * Finding by locator in snapshot text: role and exact name, a unique container, the nth match.
 */
import { describe, expect, test } from 'bun:test'

import { findRefs } from '../src/find.ts'

const TREE = [
  '- window "Notes" [ref=e1]',
  '  - list "Today" [ref=e2]',
  '    - button "Delete" [ref=e3]',
  '    - button "Delete" [ref=e4]',
  '  - list "Older" [ref=e5]',
  '    - button "Delete" [ref=e6]',
  '  - textbox "Title" [ref=e7]: groceries',
].join('\n')

describe('findRefs', () => {
  test('matches role and exact name', () => {
    expect(findRefs(TREE, { role: 'button', name: 'Delete' })).toEqual(['e3', 'e4', 'e6'])
    expect(findRefs(TREE, { role: 'button', name: 'Del' })).toEqual([])
  })
  test('looks only inside the one container named', () => {
    expect(
      findRefs(TREE, { role: 'button', name: 'Delete', within: { role: 'list', name: 'Older' } }),
    ).toEqual(['e6'])
    expect(
      findRefs(TREE, { role: 'button', name: 'Delete', within: { role: 'list', name: 'None' } }),
    ).toEqual([])
  })
  test('nth picks one of equal matches', () => {
    expect(findRefs(TREE, { role: 'button', name: 'Delete', nth: 1 })).toEqual(['e4'])
    expect(findRefs(TREE, { role: 'button', name: 'Delete', nth: 9 })).toEqual([])
  })
  test('a value after the colon is not part of the name', () => {
    expect(findRefs(TREE, { role: 'textbox', name: 'Title' })).toEqual(['e7'])
  })
})
