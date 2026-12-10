/**
 * The tools that let an agent build its own test instead of following ours: run the detectors
 * when it wants and on the kinds it wants, read everything found so far, wait for something to
 * show, and replay a recorded flow with no model. None of them is required, and none forces an
 * order; `open` is the only call that must come first.
 */
import { join } from 'node:path'

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Bug, Detector } from '@test-anything/contracts'
import { DETECTORS } from '@test-anything/contracts'
import { z } from 'zod'

import type { Session } from './driver.ts'
import { asBugs } from './findings.ts'
import type { Recorder } from './recorder.ts'
import { formatResults, replay } from './replay.ts'
import type { Reply } from './tools.ts'
import { text } from './tools.ts'

/** What these tools need of the server: the open session and its recorder, once there are. */
export interface Inspector {
  withSession(work: (session: Session, recorder: Recorder) => Promise<Reply>): Promise<Reply>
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
  const wanted = new Set<string>(kinds ?? DETECTORS)
  return text(
    listed(
      'Detected so far',
      recorder.detected.filter((bug) => wanted.has(bug.kind)),
    ),
  )
}

/** Registers the inspecting tools; `out` is where replays leave their screenshots. */
export function registerInspecting(server: McpServer, inspector: Inspector, out: string): void {
  const tool = server.registerTool.bind(server)
  tool(
    'detect',
    {
      description:
        'Run the detectors on the screen now and list what they found so far (every kind, or the kinds named). They also run on their own after each step.',
      inputSchema: { detectors: z.array(z.enum(DETECTORS)).optional() },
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
        'Replay a recorded flow file (flow.json) with no model, optionally against another address; says where it first differs.',
      inputSchema: { flow: z.string(), base: z.string().optional() },
    },
    async (a) => {
      const results = await replay({
        files: [a.flow],
        ...(a.base === undefined ? {} : { base: a.base }),
        update: false,
        screenshots: false,
        out: join(out, 'replays'),
        timeoutMs: 5000,
      })
      return text(
        formatResults(results),
        results.some((result) => !result.passed),
      )
    },
  )
}
