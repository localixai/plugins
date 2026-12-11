/**
 * Points a screen step carries as text: `x,y` for a tap, `x1,y1,x2,y2` for a swipe, whole
 * non-negative pixels. Parsed here once, for every driver and for flows read from files.
 */

/** The numbers of a point value, or why it is not one of `count` numbers. */
export function pointsOf(
  value: string | undefined,
  count: 2 | 4,
): { ok: true; value: number[] } | { ok: false; error: string } {
  const parts = (value ?? '').split(',').map((part) => part.trim())
  const shape = count === 2 ? 'x,y' : 'x1,y1,x2,y2'
  if (parts.length !== count || parts.some((part) => !/^\d+$/.test(part)))
    return { ok: false, error: `expected ${shape} in whole pixels, not ${value ?? 'nothing'}` }
  return { ok: true, value: parts.map(Number) }
}
