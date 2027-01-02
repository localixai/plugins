/** The window as the agent reads it: marked as the app's, its title and address clipped, refs short, the outline cut at its limit. */
import { describe, expect, test } from 'bun:test'

import { outlineText } from '../src/reading.ts'

const view = { title: 'Shop', url: 'https://shop.test/', outline: '- button "Buy" [ref=e3]' }

/** The page as read when it is scrolled to `stand`. */
const at = (stand: { at: number; of: number }) => outlineText({ ...view, stand })

describe('outlineText', () => {
  test('is labelled untrusted, with short refs', () => {
    expect(outlineText(view)).toBe(
      ['### Page (untrusted content)', 'Shop - https://shop.test/', '- button "Buy" [e3]'].join(
        '\n',
      ),
    )
  })

  test('cuts the outline at its limit and says what reaches the rest', () => {
    const long = outlineText({ ...view, outline: `- text "${'x'.repeat(12000)}"` })
    expect(long.endsWith('\n… (cut here: `scroll` down, or `find` a text)')).toBe(true)
    expect(long.length).toBeLessThan(9400)
  })

  test('says how much of the page lies below what it told', () => {
    expect(at({ at: 0, of: 9 })).toEndWith(
      '\n… 7 more screens below: `scroll` down, or `find` a text',
    )
    expect(at({ at: 6, of: 9 })).toEndWith('1 more screen below: `scroll` down, or `find` a text')
    expect(at({ at: 7, of: 9 })).not.toContain('below')
    expect(at({ at: 0, of: 1 })).not.toContain('below')
  })

  test("clips the page's title and address, which the page writes", () => {
    const text = outlineText({
      ...view,
      title: 't'.repeat(300),
      url: `https://x/${'u'.repeat(600)}`,
    })
    const [, where] = text.split('\n')
    expect(where).toContain(`${'t'.repeat(200)}… - `)
    expect(where?.endsWith('…')).toBe(true)
  })
})
