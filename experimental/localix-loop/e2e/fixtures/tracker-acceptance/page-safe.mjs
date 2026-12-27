// Step 3 of the change chain on the page: what people typed is shown as text, and a comment's three
// marks render, links only to http and https. Runs in the page session page.mjs opened.

import { check, ok } from './lib.mjs'

export async function safeText({ js, until, type, submit, click, shown }) {
  const title = '<img src=x onerror="window.__pwned=1"><b>Shout</b>'
  await check('safe: a title with HTML shows as text and runs nothing', async () => {
    await type('#filter', '')
    ok(await type('#issue-title', title), 'no #issue-title')
    await submit('#new-issue')
    await until('GRD-3 on the board', async () => js(`!!document.querySelector('[data-issue-key="GRD-3"]')`))
    await new Promise((done) => setTimeout(done, 400))
    ok((await js('window.__pwned')) === undefined, 'the title ran as HTML')
    ok(await js(`document.querySelector('[data-issue-key="GRD-3"] .issue-title')?.textContent === ${JSON.stringify(title)}`), 'the title is not shown as typed')
    ok(await js(`!document.querySelector('[data-issue-key="GRD-3"] b, [data-issue-key="GRD-3"] img')`), 'the title made elements')
  })
  const body = 'Use **bold**, `x = 1` and [docs](https://example.com/a) but not [bad](javascript:alert(1)) or <i>raw</i>'
  await check('safe: comment marks render, other HTML and bad links are text', async () => {
    ok(await click('[data-issue-key="GRD-3"] .issue-title'), 'no .issue-title')
    await until('#issue-detail', () => shown('#issue-detail'))
    await type('#comment-body', body)
    ok(await submit('#comment-form'), 'no #comment-form')
    await until('the comment', async () => js(`[...document.querySelectorAll('#issue-detail .comment')].some((c) => c.textContent.includes('docs'))`))
    const last = `[...document.querySelectorAll('#issue-detail .comment')].find((c) => c.textContent.includes('docs'))`
    ok(await js(`${last}.querySelector('strong')?.textContent === 'bold'`), 'no <strong>bold</strong>')
    ok(await js(`${last}.querySelector('code')?.textContent === 'x = 1'`), 'no <code>')
    ok(await js(`${last}.querySelector('a[href="https://example.com/a"]')?.textContent === 'docs'`), 'no https link')
    ok(await js(`![...${last}.querySelectorAll('a')].some((a) => a.getAttribute('href')?.startsWith('javascript'))`), 'a javascript: link')
    ok(await js(`${last}.textContent.includes('[bad](javascript:alert(1))') && ${last}.textContent.includes('<i>raw</i>') && !${last}.querySelector('i')`), 'the rest is not shown as text')
  })
}
