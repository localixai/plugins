/** The person is called to do what is theirs alone: it goes on as that is so, or as they say, and their time is not the program's. */
import { expect, test } from 'bun:test'

import { chatApp, programsOver } from '../support/chat-app.ts'

/** Five hundred times as fast as the clock on the wall. */
const clock = {
  now: () => performance.now() * 500,
  date: Date.now,
  rest: (ms: number) => new Promise((done) => void setTimeout(done, ms / 500)),
}

const nobody: (is: boolean) => void = () => undefined

/** The programs over one app, where `comes` has one more thing appear; and whoever the person is. */
function called() {
  const { app, state } = chatApp()
  const at = { words: [] as string[], over: 0, says: nobody, comes: false }
  const { run, programs } = programsOver(
    {
      Chats: {
        ...app,
        tree: () => [...app.tree(), ...(at.comes ? [{ r: 'button', n: 'Apps', e: 'e77' }] : [])],
      },
    },
    {
      clock,
      unasks: () => at.says(false),
      calls: (words) => {
        at.words.push(words)
        const said = new Promise<boolean>((done) => void (at.says = done))
        return { said, over: () => void (at.over += 1) }
      },
    },
  )
  return { at, state, run, programs }
}

const SIGN = "yourTurn('Sign in to the shop', () => has('Apps'))"

test('it goes on by itself once that is so, and they are called no more', async () => {
  const { at, run } = called()
  const done = run(`${SIGN}; print('in')`)
  await clock.rest(3000)
  expect([at.words, at.over]).toEqual([['Sign in to the shop'], 0])
  at.comes = true
  expect((await done).report).toEndWith('in')
  expect(at.over).toBe(1)
})

test('with nothing to see it by, or where it was not seen, their word is enough', async () => {
  const { at, run } = called()
  for (const program of ["yourTurn('Enter the code')", SIGN]) {
    const done = run(`${program}; print('on')`)
    await clock.rest(2000)
    at.says(true)
    expect((await done).report).toEndWith('on')
  }
})

test('passed over, it is false for an `if`, and else the end, with what the agent is not to do', async () => {
  const { at, run, state } = called()
  const asked = run(`print(${SIGN} ? 'in' : 'out')`)
  await clock.rest(1000)
  at.says(false)
  expect((await asked).report).toEndWith('out')
  const ended = run(`${SIGN}; click('Anna')`)
  await clock.rest(1000)
  at.says(false)
  const { report, missed } = await ended
  expect([missed, report.includes('do not do it for them')]).toEqual([true, true])
  expect(state.acts).toEqual([])
})

test('however long they take, the program has its time left, and the calls meanwhile say whom it waits for', async () => {
  const { at, run, programs } = called()
  const first = await run(`${SIGN}; print('in')`)
  expect(first.report).toContain('the person is called: Sign in to the shop')
  // More than all the time a program has.
  await clock.rest(20 * 60_000)
  at.comes = true
  expect((await programs.call({})).report).toContain('in')
})

test('one that was stopped calls nobody any more', async () => {
  const { at, run, programs, state } = called()
  const done = run(`${SIGN}; click('Anna')`)
  await clock.rest(1000)
  await programs.call({ stop: true })
  await done
  at.comes = true
  await clock.rest(3000)
  expect([at.over, state.acts]).toEqual([1, []])
})
