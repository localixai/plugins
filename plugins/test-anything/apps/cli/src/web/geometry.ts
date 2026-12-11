/**
 * What a page measures of itself for the geometry detectors, gathered in one pass inside the page:
 * the controls too small to tap (by what a finger can hit, not the box), text that does not fit its box, content under a fixed bar when scrolled
 * to the start and to the end of the page, and the controls of each fixed bar. The page is put back
 * where it was scrolled. The rules that turn these facts into findings are the core's
 * (`geometry.ts` there); this file only measures.
 */
import type { GeometryFacts } from '@test-anything/core'
import type { Page } from 'playwright'

/** Runs in the page; returns `GeometryFacts`. */
const MEASURE = `(() => {
  const vw = innerWidth, vh = innerHeight
  const say = (el) => {
    const id = el.id ? '#' + el.id : ''
    const text = (el.textContent || el.getAttribute('aria-label') || el.value || '').trim().replace(/\\s+/g, ' ').slice(0, 30)
    return el.tagName.toLowerCase() + id + (text ? ' "' + text + '"' : '')
  }
  const style = (el) => getComputedStyle(el)
  const shown = (el) => {
    const r = el.getBoundingClientRect(), s = style(el)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0'
  }
  const all = [...document.body.querySelectorAll('*')].filter((el) => !/^(script|style|noscript|svg|path)$/i.test(el.tagName))
  const fixed = all.filter((el) => style(el).position === 'fixed' && shown(el))
  const topFixed = fixed.filter((el) => !fixed.some((o) => o !== el && o.contains(el)))
  const insideFixed = (el) => topFixed.some((f) => f.contains(el))
  const CONTROL = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[role=checkbox],[role=switch],[role=menuitem]'
  const rectOf = (el) => {
    const labels = el instanceof HTMLInputElement && /^(checkbox|radio)$/.test(el.type) && el.labels ? el.labels : []
    return (labels[0] || el).getBoundingClientRect()
  }
  const hasText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== '')

  const bars = []
  for (const el of topFixed) {
    const r = el.getBoundingClientRect()
    const edge = r.top <= 24 && r.bottom <= vh * 0.4 ? 'top' : r.bottom >= vh - 24 && r.top >= vh * 0.6 ? 'bottom' : ''
    if (edge === '' || r.width < vw * 0.4) continue
    const controls = [...el.querySelectorAll(CONTROL)].filter(shown).slice(0, 20).map((c) => {
      const b = c.getBoundingClientRect()
      return { what: say(c), top: b.top, bottom: b.bottom }
    })
    bars.push({ el, what: say(el), edge, controls })
  }

  const content = all.filter((el) => !insideFixed(el) && !el.matches('html,body') && shown(el) && (hasText(el) || /^(img|video|button|a|input|select|textarea)$/i.test(el.tagName)))
  const coverAt = (edge) => {
    const out = new Map()
    for (const bar of bars.filter((b) => b.edge === edge)) {
      const b = bar.el.getBoundingClientRect()
      for (const el of content) {
        const r = el.getBoundingClientRect()
        const top = Math.max(r.top, b.top), bottom = Math.min(r.bottom, b.bottom)
        const left = Math.max(r.left, b.left), right = Math.min(r.right, b.right)
        if (bottom - top < 6 || right - left < 6) continue
        const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2)
        if (!hit || !bar.el.contains(hit)) continue
        const hidden = edge === 'bottom' ? Math.min(r.bottom, vh) - Math.max(r.top, b.top) : Math.min(r.bottom, b.bottom) - Math.max(r.top, 0)
        const key = say(el)
        if (!out.has(key) || out.get(key).hidden < hidden) out.set(key, { what: key, bar: bar.what, edge, hidden })
      }
    }
    return [...out.values()]
  }
  const x = scrollX, y = scrollY
  const scrollTo0 = (top) => window.scrollTo({ left: x, top, behavior: 'instant' })
  scrollTo0(0)
  const covered = coverAt('top')
  scrollTo0(document.documentElement.scrollHeight)
  covered.push(...coverAt('bottom'))
  scrollTo0(y)

  // What a finger can hit, not what the box measures. A control is judged only when a finger can
  // reach it at all: not under another layer (the screen beneath a stacked page, a closed panel),
  // not invisible or inert, not a word inside running text (WCAG 2.5.8's inline exception). One
  // whose box is under 44 px is still a fine target when points of a 42x42 square around its centre
  // (corners and edges) land in it, as they do when an invisible layer (a pseudo-element, padding)
  // grows the hit area to 44. A full-height strip at a screen edge that takes swipes
  // (touch-action none, 24 px or narrower) is a gesture zone, not a layer: it is let through.
  const REACH = 21
  const coarse = matchMedia('(pointer: coarse)').matches
  const live = (el) => {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const s = style(n)
      if (s.visibility === 'hidden' || +s.opacity === 0 || n.hasAttribute('inert') || n.getAttribute('aria-hidden') === 'true') return false
    }
    return true
  }
  const inText = (el) => {
    if (!/^inline/.test(style(el).display) || !el.parentElement) return false
    return (el.parentElement.textContent || '').trim().length > (el.textContent || '').trim().length + 3
  }
  // The strip is found by its computed style, not its class or its paint: it may be transparent
  // (it still takes hits), carry an inline transform (a draggable), and take a drag only along one
  // axis (touch-action pan-y).
  const strips = !coarse ? [] : all.filter((el) => {
    const s = style(el)
    if (s.position !== 'fixed' || s.display === 'none' || s.visibility === 'hidden' || s.pointerEvents === 'none') return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.width <= 24 && r.height >= vh * 0.9 && (r.left <= 4 || r.right >= vw - 4) && /^(none|pan-y|pan-x)$/.test(s.touchAction)
  })
  const stripWas = strips.map((el) => el.style.pointerEvents)
  for (const el of strips) el.style.setProperty('pointer-events', 'none')
  let hidden = 0
  /** 'big', 'small' or 'hidden' for a control whose box is small; hit-tested where it stands. */
  const verdict = (el, box) => {
    if (box.width >= 44 && box.height >= 44) return 'big'
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
    const at = rectOf(el)
    const owner = el instanceof HTMLInputElement && el.labels && el.labels[0] ? el.labels[0] : el
    const cx = at.left + at.width / 2, cy = at.top + at.height / 2
    // A point off the screen cannot be hit-tested and is no miss: it counts as landing.
    const lands = (x, y) => {
      if (x < 0 || y < 0 || x >= vw || y >= vh) return true
      const hit = document.elementFromPoint(x, y)
      return !!hit && (owner.contains(hit) || el.contains(hit))
    }
    const inside = [[-1, -1], [1, -1], [-1, 1], [1, 1]].filter(([dx, dy]) => lands(cx + dx * at.width / 4, cy + dy * at.height / 4)).length
    if (!lands(cx, cy) && inside < 2) return 'hidden'
    const reach = [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]].every(([dx, dy]) => lands(cx + dx * REACH, cy + dy * REACH))
    return reach ? 'big' : 'small'
  }
  // Hit-testing scrolls controls into view; every scroller is put back as it was found.
  const scrollers = coarse ? all.filter((el) => /auto|scroll/.test(style(el).overflowY + style(el).overflowX)).map((el) => [el, el.scrollTop, el.scrollLeft]) : []
  const targets = !coarse ? [] : all.filter((el) => el.matches(CONTROL) && !el.disabled && shown(el)).flatMap((el) => {
    if (!live(el)) { hidden += 1; return [] }
    if (inText(el)) return []
    const r = rectOf(el)
    const said = verdict(el, r)
    if (said === 'hidden') hidden += 1
    return said === 'small' ? [{ what: say(el), width: r.width, height: r.height }] : []
  })
  scrollTo0(y)
  for (const [el, top, left] of scrollers) { el.scrollTop = top; el.scrollLeft = left }
  strips.forEach((el, i) => { if (stripWas[i]) el.style.pointerEvents = stripWas[i]; else el.style.removeProperty('pointer-events') })

  const scrolls = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (style(p).overflowX !== 'visible') return true; return false }
  const clipped = []
  for (const el of all) {
    if (!shown(el) || !(hasText(el) || el.children.length <= 3)) continue
    const s = style(el)
    if (!(el.textContent || '').trim()) continue
    const clamp = s.webkitLineClamp && s.webkitLineClamp !== 'none'
    const hides = (v) => v === 'hidden' || v === 'clip'
    if (hides(s.overflowX) && s.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0)
      clipped.push({ what: say(el), axis: 'x', shown: el.clientWidth, needed: el.scrollWidth })
    else if (hides(s.overflowY) && !clamp && el.scrollHeight > el.clientHeight + 2 && el.clientHeight > 0)
      clipped.push({ what: say(el), axis: 'y', shown: el.clientHeight, needed: el.scrollHeight })
    else if (hasText(el) && !scrolls(el) && document.documentElement.scrollWidth <= vw + 1) {
      const r = el.getBoundingClientRect()
      if (r.right > vw + 2 && r.left < vw) clipped.push({ what: say(el), axis: 'x', shown: vw - r.left, needed: r.width })
    }
  }

  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom) 0'
  document.body.appendChild(probe)
  const ps = style(probe)
  const insets = { top: parseFloat(ps.paddingTop) || 0, bottom: parseFloat(ps.paddingBottom) || 0 }
  probe.remove()
  const meta = document.querySelector('meta[name=viewport]')
  return {
    touch: matchMedia('(pointer: coarse)').matches,
    height: vh,
    insets,
    cover: !!meta && /viewport-fit\\s*=\\s*cover/.test(meta.content),
    targets, hidden, clipped, covered,
    bars: bars.map(({ what, edge, controls }) => ({ what, edge, controls })),
  }
})()`

/** The page's measurements, or nothing when the page cannot be read (it navigated away). */
export function readGeometry(page: Page): Promise<GeometryFacts | undefined> {
  return page.evaluate<GeometryFacts>(MEASURE).catch(() => undefined)
}
