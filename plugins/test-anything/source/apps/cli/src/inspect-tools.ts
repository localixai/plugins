/**
 * The tools that let an agent build its own test instead of following ours: run the detectors
 * when it wants and on the kinds it wants, read everything found so far, wait for something to
 * show, replay a recorded flow with no model, and walk the run's flows again at a phone's width.
 * None of them is required, and none forces an order.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Bug, Detector } from '@test-anything/contracts'
import { ALL_DETECTORS } from '@test-anything/contracts'
import { z } from 'zod'

import type { Target } from '@test-anything/contracts'

import type { DetectorOptions, Session } from './driver.ts'
import { asBugs } from './findings.ts'
import { PHONE, phonePass } from './phone-pass.ts'
import type { Recorder } from './recorder.ts'
import { formatResults, replay } from './replay.ts'
import type { RunFolder } from './run-folder.ts'
import { resizable } from './session.ts'
import type { Reply } from './tools.ts'
import { text } from './tools.ts'

/** The flows a path names: the file itself, or every `*.flow.json` in the folder. */
function flowFiles(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path]
  return readdirSync(path)
    .filter((file) => file.endsWith('.flow.json'))
    .toSorted()
    .map((file) => join(path, file))
}

/** What these tools need of the server: the open session, the run, and the last app opened. */
export interface Inspector {
  withSession(work: (session: Session, recorder: Recorder) => Promise<Reply>): Promise<Reply>
  run(out?: string): RunFolder
  lastTarget(): { target: Target; detectors: DetectorOptions } | undefined
}

const line = (bug: Bug): string =>
  `- [${bug.kind}] ${bug.title} (${bug.place.page}, after step ${bug.evidence.atStep})`

function listed(title: string, bugs: readonly Bug[]): string {
  return bugs.length === 0 ? `${title}: none` : `${title}:\n${bugs.map(line).join('\n')}`
}

async function detect(
  session: Session,
  recorder: Recorder,
  kinds: readonly Detector[] | undefined,
): Promise<Reply> {
  await session.checkpoint()
  recorder.detected = asBugs(recorder.persona, session.detected())
  await recorder.save()
  const wanted = new Set<string>(kinds ?? ALL_DETECTORS)
  return text(
    listed(
      'Detected so far',
      recorder.detected.filter((bug) => wanted.has(bug.kind)),
    ),
  )
}

/** The phone pass over the run's flows, added to the run as a session with no model. */
async function phone(inspector: Inspector): Promise<Reply> {
  const last = inspector.lastTarget()
  if (last === undefined) return text('open the app first: the pass walks its recorded flows', true)
  if (!resizable(last.target))
    return text('a twin keeps its display size; the pass is for the web', true)
  const run = inspector.run()
  const flows = run.flows()
  const pass = await phonePass(last.target, flows, run.dir, last.detectors)
  const page = await run.addPass(pass, last.target.address)
  return text(
    `${listed(`At ${PHONE.width}×${PHONE.height}, over ${flows.length} flows`, pass.bugs)}
report: ${page}`,
  )
}

/** Registers the inspecting tools. */
export function registerInspecting(server: McpServer, inspector: Inspector): void {
  const tool = server.registerTool.bind(server)
  tool(
    'detect',
    {
      description:
        'Run the detectors on the screen now and list what they found so far (every kind, or the kinds named). They also run on their own after each step.',
      inputSchema: { detectors: z.array(z.enum(ALL_DETECTORS)).optional() },
    },
    (a) => inspector.withSession((session, recorder) => detect(session, recorder, a.detectors)),
  )
  tool(
    'findings',
    { description: 'Everything found in this session so far: your reports and the detected.' },
    () =>
      inspector.withSession(async (_session, recorder) =>
        text(`${listed('Reported', recorder.bugs)}\n${listed('Detected', recorder.detected)}`),
      ),
  )
  tool(
    'wait_for',
    {
      description:
        'Wait until a text is shown (a result, a message), up to timeout_ms; says whether it came. Use it before judging a slow screen.',
      inputSchema: {
        text: z.string(),
        timeout_ms: z.number().int().positive().max(120_000).optional(),
      },
    },
    (a) =>
      inspector.withSession(async (session) => {
        const ms = a.timeout_ms ?? 10_000
        const seen = await session.waitFor(a.text, ms)
        return text(seen ? `shown: ${a.text}` : `not shown within ${ms} ms: ${a.text}`)
      }),
  )
  tool(
    'replay',
    {
      description:
        "Walk recorded flows again with no model and say where each first differs: one .flow.json, or a folder of them (such as a run's tests/). Against another address with `base`; `update` records the checkpoints again after an intended change.",
      inputSchema: {
        flow: z.string().describe('a .flow.json file or a folder of them, absolute'),
        base: z.string().optional().describe('the address to replay against instead'),
        update: z.boolean().optional().describe('record the checkpoints again (false)'),
      },
    },
    async (a) => {
      const results = await replay({
        files: flowFiles(a.flow),
        ...(a.base === undefined ? {} : { base: a.base }),
        update: a.update ?? false,
        screenshots: false,
        out: join(inspector.run().dir, 'replays'),
        timeoutMs: 5000,
      })
      return text(
        formatResults(results),
        results.some((result) => !result.passed),
      )
    },
  )
  tool(
    'phone_pass',
    {
      description: `Walk every flow recorded in this run again at ${PHONE.width}×${PHONE.height} with no model while the detectors look (the start page alone when there are none); adds what it finds to the report. Web apps only.`,
    },
    () => phone(inspector),
  )
}
