import { expect, test, type TestBody } from 'claude-code/testing'

const PANE = {
  plugin: 'localix-loop',
  component: 'Pane',
  requestId: 'localix-loop',
  props: {
    title: 'localix-loop',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const VIEW = {
  id: '20261117-120000-fix-login',
  goal: 'The login test suite passes',
  status: 'active',
  iteration: 3,
  maxIterations: 30,
  best: 5,
  baseline: 2,
  max: 7,
  target: 7,
  direction: 'higher',
  kept: 2,
  discarded: 1,
  human: [],
  last: { n: 3, kind: 'discarded', score: 4, line: '#3 ✗ discarded 4 — retry on 401' },
  history: [
    { n: 0, kind: 'baseline', score: 2 },
    { n: 1, kind: 'kept', score: 4 },
    { n: 2, kind: 'kept', score: 5 },
    { n: 3, kind: 'discarded', score: 4 },
  ],
  startedAt: '2026-11-17T12:00:00.000Z',
  updatedAt: '2026-11-17T12:10:00.000Z',
}

const COMMON = '/repo/.git'

/** What reached the screen: nothing may open or pop up over the chat on its own. */
type Seen = { toasts: string[]; opens: number; notices: string[]; status: (string | undefined)[] }
const seen = (): Seen => ({ toasts: [], opens: 0, notices: [], status: [] })

/** The loop's `ui.json` as the mod reads it, and when it last changed. */
type Disk = { view: typeof VIEW & { stopReason?: string }; mtimeMs: number }

/** Stands for the engine and the disk: one session whose loop is VIEW. */
function engine(
  on: Parameters<TestBody>[1],
  seen: Seen,
  disk: Disk = { view: VIEW, mtimeMs: 1 },
) {
  on('session.id', () => ({ value: 'session-1' }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: `${COMMON}\n`, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('fs.exists', () => ({ value: true }))
  on('fs.stat', () => ({ value: { kind: 'file', size: 1, mtimeMs: disk.mtimeMs, isLink: false } }))
  on('fs.read', (_, e) => ({ value: String(e.path).endsWith('/ui.json') ? JSON.stringify(disk.view) : `${VIEW.id}\n` }))
  on('ui.notify', (_, e) => {
    seen.notices.push(String(e.text))
    return { value: { isSent: false, reason: 'no-channel' } }
  })
  on('turn.complete', () => ({ text: '' }))
  on('tool.call', () => ({ result: {} }))
  on('ui.open', () => {
    seen.opens += 1
    return { value: { isPlaced: true } }
  })
  on('ui.toast', (_, e) => {
    seen.toasts.push(String(e.text))
    return { value: undefined }
  })
  on('ui.status', (_, e) => {
    seen.status.push(e.text === undefined ? undefined : String(e.text))
    return { value: undefined }
  })
}

test('without a loop the pane says how to start one, on every surface', async ($) => {
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /No loop/ }))?.text).toBe('No loop in this session.')
    expect((await ui.find({ type: 'Text', text: /buymeacoffee/ }))?.text).toContain('buymeacoffee.com/localix')
    await ui.unmount()
  }
})

test('a tool call shows the loop in the status line and the pane; nothing opens by itself', async ($, on) => {
  const screen = seen()
  engine(on, screen)
  // The loop is found when its script runs (the start skill runs it) or the session starts.
  await $.tool.call({ tool: 'Bash', command: 'node /x/scripts/loop.mjs status' })

  // Three iterations finished, the fourth runs.
  expect(screen.status.at(-1)).toBe('loop #4/30 · 5/7 → 7 · ✓2 ↺1')
  expect(screen.opens).toBe(0)
  expect(screen.toasts).toEqual([])

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /login test suite/ }))?.text).toBe('The login test suite passes')
    expect((await ui.find({ type: 'Text', text: /^iteration/ }))?.text).toBe('iteration 4 of 30 · kept 2 · rolled back 1')
    expect((await ui.find({ type: 'Text', text: /^#2/ }))?.text).toBe('#2 ✓ kept 5')
    expect((await ui.find({ type: 'Text', text: /buymeacoffee/ }))?.text).toContain('buymeacoffee.com/localix')
    await ui.unmount()
  }
})

test('the next tool call and the turn end show each verdict; the end is a notification', async ($, on) => {
  const screen = seen()
  const disk: Disk = { view: { ...VIEW, iteration: 0, kept: 0, discarded: 0, last: undefined as unknown as typeof VIEW.last }, mtimeMs: 1 }
  engine(on, screen, disk)
  await $.tool.call({ tool: 'Bash', command: 'node /x/scripts/loop.mjs start' })
  expect(screen.status.at(-1)).toBe('loop #1/30 · 5/7 → 7 · ✓0 ↺0')

  // The judge ran between turns; the agent's next tool call notices.
  disk.view = VIEW
  disk.mtimeMs = 2
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/a.js' })
  expect(screen.status.at(-1)).toBe('loop #4/30 · 5/7 → 7 · ✓2 ↺1')

  // The loop ends with the turn: turn.complete notices, and the ending is a notification.
  disk.view = { ...VIEW, status: 'done', stopReason: 'the target is reached', best: 7, iteration: 4 }
  disk.mtimeMs = 3
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't', reason: 'answer' })
  expect(screen.status.at(-1)).toBe('loop done · 7/7')
  expect(screen.notices).toEqual(['localix-loop done: the target is reached'])
  expect(screen.toasts).toEqual([])
  expect(screen.opens).toBe(0)
})
