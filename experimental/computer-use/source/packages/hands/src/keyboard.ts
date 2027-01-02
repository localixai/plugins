/** Keys an agent names, pressed in the window: fewer of them than were given is said, and is no success. */
import type { PagePort } from './page.ts'
export async function press(page: PagePort, keys: readonly string[], delay: number): Promise<void> {
  if (keys.length === 0) return
  const pressed = await page.keys(keys, delay)
  if (pressed < keys.length)
    throw new Error(
      `only the first ${pressed} of ${keys.length} keys were pressed: a call presses that many at most`,
    )
}
