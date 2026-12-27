// localix-loop's mod: the loop on screen. A status line with the running iteration and the score,
// a panel with every iteration when asked for (/localix-loop), and a system notification when the
// loop ends. Nothing opens or pops up over the chat on its own. It only draws: the judge (a Stop
// command hook) decides everything and writes ui.json; this module reads that file after a tool
// call or a turn, never on a timer.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { LoopStep, LoopView } from '../types'

const PANE = 'localix-loop'
// The lab's support line: one muted line at the foot of the panel a person opens, nowhere else.
const SUPPORT = 'localix-loop is free and made by a small lab without investors. If it saves you time, you can buy us a coffee: https://buymeacoffee.com/localix'

/** The iteration in progress while the loop runs; the last one finished once it has ended. */
function running(loop: LoopView): number {
  return loop.status === 'active' ? loop.iteration + 1 : loop.iteration
}
const view = atom({ plugin: 'localix-loop', key: 'view' } as const, null, { shape: 'view-1' })

const MARK: Record<LoopStep['kind'], string> = {
  baseline: '◦',
  kept: '✓',
  discarded: '↺',
  overfit: '⚠',
  draft: '…',
  tamper: '⛔',
  error: '!',
  nochange: '·',
}
const BARS = '▁▂▃▄▅▆▇█'

function score(value: number | undefined, max?: number): string {
  if (value === undefined) return '—'
  const shown = Number.isInteger(value) ? String(value) : value.toFixed(3).replace(/\.?0+$/, '')
  return max === undefined ? shown : `${shown}/${max}`
}

/** The kept scores as a one-line chart, best toward the right. */
function sparkline(history: LoopStep[], direction: LoopView['direction']): string {
  const values = history.filter((step) => step.score !== undefined).map((step) => step.score as number)
  if (values.length < 2) return ''
  const low = Math.min(...values)
  const high = Math.max(...values)
  const span = high - low || 1
  return values
    .slice(-40)
    .map((value) => {
      const level = direction === 'higher' ? (value - low) / span : (high - value) / span
      return BARS[Math.round(level * (BARS.length - 1))]
    })
    .join('')
}

/** How far from the baseline to the target the best score has come, 0 to 1. */
function progress(loop: LoopView): number | undefined {
  if (loop.target === undefined || loop.best === undefined || loop.baseline === undefined) return undefined
  const whole = loop.target - loop.baseline
  if (whole === 0) return 1
  return Math.max(0, Math.min(1, (loop.best - loop.baseline) / whole))
}

// Where this session's loop lives, once found, and the ui.json version last drawn. Module state:
// a reload forgets it and the next event finds the loop again.
let known: { dir: string; mtimeMs: number } | undefined

async function loopDir($: EngineInterface): Promise<string | undefined> {
  const cwd = await $.session.cwd()
  const found = await $.process.run(['git', 'rev-parse', '--git-common-dir'], { cwd, timeoutMs: 5000 })
  if (found.exitCode !== 0) return undefined
  const dir = found.stdout.trim()
  const common = dir.startsWith('/') ? dir : `${cwd}/${dir}`
  const session = (await $.session.id()).replace(/[^A-Za-z0-9_-]/g, '_')
  const pointer = `${common}/localix-loop/sessions/${session}`
  if (!(await $.fs.exists(pointer))) return undefined
  const id = (await $.fs.read(pointer)).trim()
  return `${common}/localix-loop/loops/${id}`
}

/**
 * Draws again only when the judge has written ui.json since the last look: one stat, no process.
 * Before a loop is known it does nothing; the loop's own script (a Bash call) makes it known.
 */
async function refreshIfChanged($: EngineInterface): Promise<void> {
  if (!known) return
  const stat = await $.fs.stat(`${known.dir}/ui.json`).catch(() => undefined)
  if (stat && stat.mtimeMs !== known.mtimeMs) await refresh($)
}

/** Reads the judge's view of this session's loop, and says what changed on screen. */
async function refresh($: EngineInterface): Promise<void> {
  const dir = await loopDir($)
  const file = dir ? `${dir}/ui.json` : undefined
  const stat = file ? await $.fs.stat(file).catch(() => undefined) : undefined
  const next: LoopView | null = file && stat ? JSON.parse(await $.fs.read(file)) : null
  known = dir && stat ? { dir, mtimeMs: stat.mtimeMs } : undefined
  const before = await read($, view)
  await update($, view, () => next)
  if (!next) {
    $.ui.status(undefined)
    return
  }
  // While a loop runs, the iteration shown is the one in progress, not the last one finished.
  const line = `loop #${running(next)}/${next.maxIterations} · ${score(next.best, next.max)}${next.target === undefined ? '' : ` → ${score(next.target)}`} · ✓${next.kept} ↺${next.discarded}`
  $.ui.status(next.status === 'active' ? line : `loop ${next.status} · ${score(next.best, next.max)}`)

  if (before?.status === 'active' && next.status !== 'active') {
    // A loop often ends while nobody watches: say so where the person will see it.
    const ending = `localix-loop ${next.status}: ${next.stopReason ?? ''}`.trim()
    void $.ui.notify(ending, { title: 'localix-loop' }).catch(() => undefined)
  }
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'localix-loop', description: 'Show the localix-loop panel' })
    void refresh($).catch(() => undefined)
    return next(e)
  })

  on('command.run', { command: 'localix-loop' }, async ($) => {
    await refresh($)
    await $.ui.open({ id: PANE, title: 'localix-loop' })
    return { text: (await read($, view)) ? 'localix-loop panel opened.' : 'This session runs no loop yet: /localix-loop:start.' }
  })

  // The judge (a Stop command hook) writes ui.json; the next tool call and the turn's end notice
  // it, none on a timer. classic.Stop is not used: a plugin seated above mods passes that event
  // on past them, and Claude Code then prints a notice in the chat on every turn.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    await refreshIfChanged($).catch(() => undefined)
    return result
  })

  on('tool.call', async ($, e, next) => {
    await refreshIfChanged($).catch(() => undefined)
    const result = await next(e)
    // The loop starts, resumes or stops through its own script: show it right away.
    if (e.tool === 'Bash' && typeof e.command === 'string' && e.command.includes('loop.mjs')) await refresh($).catch(() => undefined)
    return result
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Progress } = $.ui.resolve(e)
    const loop = await read($, view)
    if (!loop) {
      return (
        <Box flexDirection="column">
          <Text dimColor>No loop in this session.</Text>
          <Text dimColor>Start one with /localix-loop:start &lt;goal&gt;.</Text>
          <Text> </Text>
          <Text dimColor>{SUPPORT}</Text>
        </Box>
      )
    }
    const room = Math.max(3, (e.viewport?.rows ?? 24) - 14)
    const steps = loop.history.filter((step) => step.kind !== 'baseline').slice(-room).reverse()
    const done = progress(loop)
    const chart = sparkline(loop.history.filter((step) => step.kind === 'kept' || step.kind === 'baseline'), loop.direction)
    const statusColor = loop.status === 'done' ? 'success' : loop.status === 'active' ? 'claude' : 'warning'
    return (
      <Box flexDirection="column">
        <Text bold>{loop.goal}</Text>
        <Text color={statusColor}>
          {loop.status}
          {loop.stopReason ? ` · ${loop.stopReason}` : ''}
        </Text>
        <Text> </Text>
        <Progress
          label="Score"
          value={done}
          valueText={`${score(loop.best, loop.max)} (from ${score(loop.baseline)}${loop.target === undefined ? '' : `, target ${score(loop.target)}`})`}
          color="success"
        />
        <Text dimColor>
          iteration {running(loop)} of {loop.maxIterations} · kept {loop.kept} · rolled back {loop.discarded}
        </Text>
        {chart && <Text color="success">{chart}</Text>}
        {loop.human.length > 0 && <Text> </Text>}
        {loop.human.map((q) => (
          <Text color="warning">waiting for you: {q.question}</Text>
        ))}
        <Text> </Text>
        {steps.map((step) => (
          <Text
            color={step.kind === 'kept' ? 'success' : step.kind === 'tamper' || step.kind === 'error' || step.kind === 'overfit' ? 'error' : undefined}
            dimColor={step.kind === 'discarded' || step.kind === 'nochange'}
          >
            #{step.n} {MARK[step.kind]} {step.kind}
            {step.score === undefined ? '' : ` ${score(step.score)}`}
          </Text>
        ))}
        <Text> </Text>
        <Text dimColor>{SUPPORT}</Text>
      </Box>
    )
  })
}
