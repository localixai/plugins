/**
 * A run: the folder one MCP server writes into, holding every session the tester finished (each in
 * its own subfolder), their flows gathered in `tests/`, and the report, written again after each
 * session so it is there whenever the tester stops. By default it lives in the plugin's data
 * folder; the tester may name another, such as one in the project it tests.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative } from 'node:path'

import type { Bug, PersonaRun } from '@test-anything/contracts'

import { cutClip } from './clip.ts'
import type { SessionFile } from './recorder.ts'
import { writeReport } from './report.ts'

const stamp = (): string => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)

/**
 * The plugin's data folder: the client's `PLUGIN_DATA` (Agent Plugins), Claude Code's own name for
 * it, or a cache folder when neither is set.
 */
export function dataFolder(env: NodeJS.ProcessEnv = process.env): string {
  for (const value of [env['PLUGIN_DATA'], env['CLAUDE_PLUGIN_DATA']]) {
    if (value !== undefined && value !== '' && !value.includes('${')) return value
  }
  return join(homedir(), '.cache', 'test-anything')
}

/** Where a run goes when the tester names no folder. */
export const defaultRunFolder = (data: string): string => join(data, 'runs', stamp())

/** Each bug the tester reported, with a clip of the moment cut from the session's video. */
async function withClips(dir: string, session: SessionFile): Promise<Bug[]> {
  const bugs: Bug[] = []
  for (const bug of session.bugs) {
    const clip = `${bug.id}.mp4`
    const cut =
      session.video !== undefined &&
      (await cutClip(session.video, bug.evidence.atMs, join(dir, clip)))
    bugs.push(cut ? { ...bug, evidence: { ...bug.evidence, clip } } : bug)
  }
  return bugs
}

export class RunFolder {
  readonly startedAt = new Date().toISOString()
  readonly sessions: PersonaRun[] = []
  /** Contact sheets (relative to the run folder) the report shows. */
  readonly sheets: string[] = []
  readonly tests: string
  private target = ''

  constructor(readonly dir: string) {
    this.tests = join(dir, 'tests')
    mkdirSync(this.tests, { recursive: true })
  }

  /** A folder name for a session played as `as`: the label itself, numbered when taken. */
  label(as: string): string {
    const base = as.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'session'
    let name = base
    for (let n = 2; existsSync(join(this.dir, name)); n += 1) name = `${base}-${n}`
    return name
  }

  /** The flows recorded so far, as files. */
  flows(): string[] {
    return readdirSync(this.tests)
      .filter((file) => file.endsWith('.flow.json'))
      .toSorted()
      .map((file) => join(this.tests, file))
  }

  /** Adds a finished session: its clips cut, its flow copied to `tests/`; returns the report. */
  async addSession(session: SessionFile, dir: string, durationMs: number): Promise<string> {
    this.target ||= session.target.address
    const name = relative(this.dir, dir)
    const flow = join(dir, 'flow.json')
    const kept = session.steps.length > 1 && existsSync(flow)
    if (kept) copyFileSync(flow, join(this.tests, `${name}.flow.json`))
    const video = session.video === undefined ? undefined : relative(this.dir, session.video)
    this.sessions.push({
      persona: name,
      durationMs,
      finished: session.finished,
      summary: session.summary,
      bugs: [...(await withClips(dir, session)), ...session.detected],
      ...(kept ? { flow: relative(this.dir, flow) } : {}),
      ...(video === undefined ? {} : { video }),
    })
    return this.report()
  }

  /** Adds a pass with no model, such as the phone pass; returns the report. */
  addPass(pass: PersonaRun, target: string): Promise<string> {
    this.target ||= target
    this.sessions.push(pass)
    return this.report()
  }

  report(): Promise<string> {
    const flows = this.flows()
    return writeReport(
      this.dir,
      {
        target: this.target,
        startedAt: this.startedAt,
        ...(flows.length > 0 ? { tests: this.tests } : {}),
        ...(this.sheets.length > 0 ? { sheets: this.sheets } : {}),
      },
      this.sessions,
    )
  }
}
