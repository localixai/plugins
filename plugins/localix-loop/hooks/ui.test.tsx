import { expect, test } from 'claude-code/testing'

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

/** Stands for the engine and the disk: one session whose loop is VIEW. */
function engine(
  on: Parameters<Parameters<typeof test>[1]>[1],
  seen: { toasts: string[]; status: (string | undefined)[] },
  disk: { view: typeof VIEW; mtimeMs: number } = { view: VIEW, mtimeMs: 1 },
) {
  on('session.id', () => ({ value: 'session-1' }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: `${COMMON}\n`, stderr: '' } }))
  on('fs.exists', () => ({ value: true }))
  on('fs.stat', () => ({ value: { kind: 'file', size: 1, mtimeMs: disk.mtimeMs, isLink: false } }))
  on('fs.read', (_, e) => ({ value: String(e.path).endsWith('/ui.json') ? JSON.stringify(disk.view) : `${VIEW.id}\n` }))
  on('ui.notify', () => ({ value: { isSent: false, reason: 'no-channel' } }))
  on('turn.complete', () => ({ text: '' }))
  on('tool.call', () => ({ result: {} }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', (_, e) => {
    seen.toasts.push(String(e.text))
    return { value: undefined }
  })
  on('ui.status', (_, e) => {
    seen.status.push(e.text === undefined ? undefined : String(e.text))
    return { value: undefined }
  })
  on('classic.Stop', () => ({}))
}

test('without a loop the pane says how to start one, on every surface', async ($) => {
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /No loop/ }))?.text).toBe('No loop in this session.')
    await ui.unmount()
  }
})

test('after the judge runs, the pane, the status line and a toast show the loop', async ($, on) => {
  const seen = { toasts: [] as string[], status: [] as (string | undefined)[] }
  engine(on, seen)
  await $.classic.Stop({ stop_hook_active: false, last_assistant_message: '' })

  expect(seen.status.at(-1)).toBe('loop #3/30 · 5/7 → 7 · ✓2 ↺1')
  expect(seen.toasts).toContain('#3 ✗ discarded 4 — retry on 401')

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /login test suite/ }))?.text).toBe('The login test suite passes')
    expect((await ui.find({ type: 'Text', text: /^iteration/ }))?.text).toBe('iteration 3 of 30 · kept 2 · rolled back 1')
    expect((await ui.find({ type: 'Text', text: /^#2/ }))?.text).toBe('#2 ✓ kept 5')
    await ui.unmount()
  }
})

test('with classic.Stop passed past the mod, the next tool call and the turn end show the verdict', async ($, on) => {
  const seen = { toasts: [] as string[], status: [] as (string | undefined)[] }
  const disk = { view: { ...VIEW, iteration: 0, kept: 0, discarded: 0, last: undefined as unknown as typeof VIEW.last }, mtimeMs: 1 }
  engine(on, seen, disk)
  await $.tool.call({ tool: 'Bash', command: 'node /x/scripts/loop.mjs start --session s' })
  expect(seen.status.at(-1)).toBe('loop #0/30 · 5/7 → 7 · ✓0 ↺0')

  // The judge ran; no classic.Stop reached the mod. The agent's next tool call notices.
  disk.view = VIEW
  disk.mtimeMs = 2
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/a.js' })
  expect(seen.status.at(-1)).toBe('loop #3/30 · 5/7 → 7 · ✓2 ↺1')
  expect(seen.toasts).toContain('#3 ✗ discarded 4 — retry on 401')

  // The loop ends with the turn: turn.complete notices, and the ending is toasted and notified.
  disk.view = { ...VIEW, status: 'done', stopReason: 'the target is reached', best: 7, iteration: 4 }
  disk.mtimeMs = 3
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't', reason: 'answer' })
  expect(seen.status.at(-1)).toBe('loop done · 7/7')
  expect(seen.toasts).toContain('localix-loop done: the target is reached')
})
