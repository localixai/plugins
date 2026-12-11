/**
 * The MCP tools a tester calls, each a thin call into the session: what each does, its input
 * schema, and the reply's shape.
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Action, Bug } from '@test-anything/contracts'
import { COLOR_SCHEMES, DETECTORS, SEVERITIES } from '@test-anything/contracts'
import { z } from 'zod'

import type { DetectorOptions } from './driver.ts'
import type { TargetChoice } from './target.ts'

type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }
export type Reply = { content: Content[]; isError?: boolean }

export const text = (body: string, isError = false): Reply => ({
  content: [{ type: 'text', text: body }],
  ...(isError ? { isError } : {}),
})

export type BugInput = Omit<Bug, 'id' | 'persona' | 'evidence' | 'kind' | 'place'> & {
  ref?: string | undefined
}

const ref = z.string().describe('the [ref=…] of the element in the latest snapshot')

/** What `open` may say about a new session; every field but the address has our default. */
export interface OpenChoice extends TargetChoice {
  /** Who the tester plays this session (a preset's id or its own label); names its folder. */
  readonly as?: string | undefined
  /** The run's folder, an absolute path; only the first `open` of a server sets it. */
  readonly out?: string | undefined
  readonly detectors?: DetectorOptions | undefined
}

/** What the tools ask of the session behind them. */
export interface Tools {
  snapshot(): Promise<Reply>
  open(choice: OpenChoice): Promise<Reply>
  act(action: Action, ref?: string, value?: string): Promise<Reply>
  screenshot(full: boolean): Promise<Reply>
  report(input: BugInput): Promise<Reply>
  finish(summary: string): Promise<Reply>
}

const OPEN = {
  url: z.string().describe('the app: a URL, or twin:NAME:APP for a macOS app in a twin'),
  as: z.string().optional().describe('who you play this session, e.g. first-time; names it'),
  viewport: z.string().optional().describe('WIDTHxHEIGHT; 1280x800 by default, 390x844 a phone'),
  color_scheme: z.enum(COLOR_SCHEMES).optional(),
  detectors: z
    .array(z.enum(DETECTORS))
    .optional()
    .describe('which detectors look (all by default; [] for none)'),
  stuck_ms: z
    .number()
    .int()
    .positive()
    .optional()
    .describe('how long a loading indicator may last before it counts as stuck (10000)'),
  prepare: z.string().optional().describe('twin only: a shell command run before the app opens'),
  fresh: z.boolean().optional().describe('twin only: start from a fresh clone of its image'),
  out: z
    .string()
    .optional()
    .describe("the run's folder, absolute; the first open only (plugin data folder by default)"),
}

type OpenInput = { [K in keyof typeof OPEN]: z.infer<(typeof OPEN)[K]> }

function choiceOf(a: OpenInput): OpenChoice {
  const detectors: DetectorOptions = {
    ...(a.detectors === undefined ? {} : { only: a.detectors }),
    ...(a.stuck_ms === undefined ? {} : { stuckMs: a.stuck_ms }),
  }
  return {
    address: a.url,
    as: a.as,
    viewport: a.viewport,
    colorScheme: a.color_scheme,
    prepare: a.prepare,
    fresh: a.fresh,
    out: a.out,
    detectors,
  }
}

/** The tools that look, report and finish. */
function registerLooking(server: McpServer, tester: Tools): void {
  const tool = server.registerTool.bind(server)
  tool(
    'snapshot',
    { description: 'The page as an accessibility tree, with refs, and new errors.' },
    () => tester.snapshot(),
  )
  tool(
    'open',
    {
      description:
        'With no session open, start one on the app (the other fields are for that start). With a session open, go to an address or a path of the app.',
      inputSchema: OPEN,
    },
    (a) => tester.open(choiceOf(a)),
  )
  tool(
    'screenshot',
    {
      description: 'See the screen as an image.',
      inputSchema: { full_page: z.boolean().optional() },
    },
    (a) => tester.screenshot(a.full_page ?? false),
  )
  tool(
    'report_bug',
    {
      description: 'Report one defect you have seen, while the screen still shows it.',
      inputSchema: {
        title: z.string(),
        severity: z.enum(SEVERITIES),
        expected: z.string(),
        actual: z.string(),
        reproduce: z.array(z.string()).describe('steps from the start page, one action each'),
        ref: ref.optional().describe('the element the bug is about, when there is one'),
      },
    },
    (a) => tester.report(a),
  )
  tool(
    'finish',
    {
      description:
        "End the session with a short summary: its flow is kept in the run's tests/ and the report is written again. Open another session after it if you like.",
      inputSchema: { summary: z.string() },
    },
    (a) => tester.finish(a.summary),
  )
}

/** The tools that act; each becomes a recorded step. */
function registerActions(server: McpServer, tester: Tools): void {
  const tool = server.registerTool.bind(server)
  tool('click', { description: 'Click an element.', inputSchema: { ref } }, (a) =>
    tester.act('click', a.ref),
  )
  tool(
    'fill',
    { description: 'Replace the text of a field.', inputSchema: { ref, text: z.string() } },
    (a) => tester.act('fill', a.ref, a.text),
  )
  tool(
    'select',
    { description: 'Choose an option of a select.', inputSchema: { ref, option: z.string() } },
    (a) => tester.act('select', a.ref, a.option),
  )
  tool(
    'check',
    { description: 'Set a checkbox or switch.', inputSchema: { ref, checked: z.boolean() } },
    (a) => tester.act('check', a.ref, String(a.checked)),
  )
  tool(
    'press',
    {
      description:
        'Press a key (Tab, Enter, Escape, ArrowDown…), on an element or on whatever has focus.',
      inputSchema: { key: z.string(), ref: ref.optional() },
    },
    (a) => tester.act('press', a.ref, a.key),
  )
  tool('back', { description: 'Go back in history.' }, () => tester.act('back'))
  tool(
    'expect',
    {
      description: 'Assert an element is shown; the recorded test will check it.',
      inputSchema: { ref },
    },
    (a) => tester.act('expect', a.ref),
  )
}

export function register(server: McpServer, tester: Tools): void {
  registerLooking(server, tester)
  registerActions(server, tester)
}
