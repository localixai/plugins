// The page, driven in headless Chrome: sign up and in, a project, the board, moves, a comment,
// the filter, sign out. Only the selectors SPEC.md names are used.

import { openPage } from './chrome.mjs'
import { STEP, app, check, ok, sleep } from './lib.mjs'
import { safeText } from './page-safe.mjs'

export async function page() {
  const p = await openPage()
  try {
    const until = async (what, fn, ms = 6000) => {
      for (let t = 0; t < ms; t += 100) {
        if (await fn().catch(() => false)) return
        await sleep(100)
      }
      throw new Error(`timed out: ${what}`)
    }
    const js = (code) => p.eval(code)
    const shown = (sel) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return !!el && el.getClientRects().length > 0 })()`)
    const type = (sel, value) =>
      js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false;
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
    const submit = (sel) => js(`(() => { const f = document.querySelector(${JSON.stringify(sel)}); if (!f) return false; f.requestSubmit(); return true })()`)
    const click = (sel) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true })()`)
    const column = (key) => js(`document.querySelector('[data-issue-key=${JSON.stringify(key)}]')?.closest('[data-status]')?.getAttribute('data-status') ?? null`)

    await p.go(`${app.base}/`)
    await check('page: signed out, it shows login and signup', async () => {
      await until('the forms', async () => (await shown('#login')) && (await shown('#signup')))
    })
    await check('page: signup signs in and shows the name', async () => {
      ok(await type('#signup-name', 'Dee'), 'no #signup-name')
      await type('#signup-email', 'dee@example.com')
      await type('#signup-password', 'dee password 1')
      ok(await submit('#signup'), 'no #signup form')
      await until('#user-name says Dee', async () => (await js(`document.querySelector('#user-name')?.textContent ?? ''`)).includes('Dee'))
    })
    await check('page: a new project is made and selected', async () => {
      ok(await type('#project-name', 'Garden'), 'no #project-name')
      await type('#project-key', 'GRD')
      ok(await submit('#new-project'), 'no #new-project form')
      await until('the project selected', async () => (await js(`(() => { const s = document.querySelector('#project'); return s ? s.options[s.selectedIndex]?.textContent ?? '' : '' })()`)).includes('Garden'))
    })
    const columns = STEP >= 1 ? ['todo', 'doing', 'review', 'done'] : ['todo', 'doing', 'done']
    await check(`page: the board has its ${columns.length} columns`, async () => {
      for (const status of columns) ok(await js(`!!document.querySelector('[data-status="${status}"]')`), `no ${status} column`)
    })
    await check('page: a new issue lands in todo', async () => {
      ok(await type('#issue-title', 'Plant tomatoes'), 'no #issue-title')
      ok(await submit('#new-issue'), 'no #new-issue form')
      await until('GRD-1 in todo', async () => (await column('GRD-1')) === 'todo')
      ok((await js(`document.querySelector('[data-issue-key="GRD-1"] .issue-title')?.textContent ?? ''`)).includes('Plant tomatoes'), 'no .issue-title')
    })
    await check(`page: move-next goes through ${columns.slice(1).join(', ')}`, async () => {
      for (const status of columns.slice(1)) {
        ok(await click('[data-issue-key="GRD-1"] .move-next'), 'no .move-next')
        await until(`in ${status}`, async () => (await column('GRD-1')) === status)
      }
    })
    const back = columns.at(-2)
    await check(`page: move-back returns it to ${back}`, async () => {
      ok(await click('[data-issue-key="GRD-1"] .move-back'), 'no .move-back')
      await until(`in ${back}`, async () => (await column('GRD-1')) === back)
    })
    await check('page: the detail shows comments and adds one', async () => {
      ok(await click('[data-issue-key="GRD-1"] .issue-title'), 'no .issue-title')
      await until('#issue-detail', () => shown('#issue-detail'))
      ok(await type('#comment-body', 'Use the big pots'), 'no #comment-body')
      ok(await submit('#comment-form'), 'no #comment-form')
      await until('the comment', async () => (await js(`[...document.querySelectorAll('#issue-detail .comment')].map((c) => c.textContent).join('|')`)).includes('Use the big pots'))
    })
    await check('page: the filter shows only matching issues', async () => {
      await type('#issue-title', 'Water the roses')
      await submit('#new-issue')
      await until('two issues', async () => (await js(`document.querySelectorAll('[data-issue-key]').length`)) === 2)
      ok(await type('#filter', 'ROSES'), 'no #filter')
      const visible = `[...document.querySelectorAll('[data-issue-key]')].filter((el) => el.getClientRects().length > 0).map((el) => el.getAttribute('data-issue-key')).join()`
      await until('only GRD-2', async () => (await js(visible)) === 'GRD-2')
      await type('#filter', '')
    })
    await check('page: logout shows the forms again, login brings the board back', async () => {
      ok(await click('#logout'), 'no #logout')
      await until('the login form', () => shown('#login'))
      await type('#login-email', 'dee@example.com')
      await type('#login-password', 'dee password 1')
      ok(await submit('#login'), 'no #login form')
      // Signed in again: the board is visible and the name is Dee's (an app may keep the old board
      // hidden in the page while signed out, so being in the DOM proves nothing).
      await until('the board again', async () => (await column('GRD-1')) === back && (await shown('[data-issue-key="GRD-1"]')) && (await js(`document.querySelector('#user-name')?.textContent ?? ''`)).includes('Dee'))
    })
    if (STEP >= 3) await safeText({ js, until, type, submit, click, shown })
  } finally {
    p.close()
  }
}
