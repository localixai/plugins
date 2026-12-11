/**
 * The MCP tools a tester calls, each a thin call into the session: what each does, its input
 * schema, and the reply's shape.
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Action, Bug } from '@test-anything/contracts'
import { ALL_DETECTORS, COLOR_SCHEMES, SEVERITIES, SYSTEMS } from '@test-anything/contracts'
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
  url: z
    .string()
    .describe(
      'the app: a URL, or twin:NAME:APP for an app on a twin (APP is the name on macOS, the command or .desktop name on Linux, the package on Android, the bundle id on iPhone, the program or app id on Windows)',
    ),
  as: z.string().optional().describe('who you play this session, e.g. first-time; names it'),
  viewport: z.string().optional().describe('WIDTHxHEIGHT; 1280x800 by default, 390x844 a phone'),
  color_scheme: z.enum(COLOR_SCHEMES).optional(),
  device: z
    .string()
    .optional()
    .describe('a device preset (iphone-17, fold-closed, tablet-768…): its size, density and touch'),
  detectors: z
    .array(z.enum(ALL_DETECTORS))
    .optional()
    .describe(
      'which detectors look (the first seven by default; [] for none; add clipped-text, small-target, under-fixed-bar, safe-area for layout geometry)',
    ),
  stuck_ms: z
    .number()
    .int()
    .positive()
    .optional()
    .describe('how long a loading indicator may last before it counts as stuck (10000)'),
  prepare: z
    .string()
    .optional()
    .describe('twin only: a shell command run on the machine once the app is up'),
  fresh: z.boolean().optional().describe('twin only: start from a fresh clone of the twin'),
  os: z
    .enum(SYSTEMS)
    .optional()
    .describe(
      'twin only: the system of a machine attached by its screen (windows); twin knows the rest',
    ),
  shell: z
    .string()
    .optional()
    .describe(
      'Windows only: the command that runs PowerShell on the machine, e.g. ssh -p 2222 me@127.0.0.1',
    ),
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
    device: a.device,
    colorScheme: a.color_scheme,
    prepare: a.prepare,
    fresh: a.fresh,
    os: a.os,
    shell: a.shell,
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
        'Press a key (Tab, Enter, Escape, ArrowDown…), on an element or on whatever has focus. On a twin with no element: a key or chord as twin names it (return, escape, cmd+t; back and gohome on a phone).',
      inputSchema: { key: z.string(), ref: ref.optional() },
    },
    (a) => tester.act('press', a.ref, a.key),
  )
  tool('back', { description: 'Go back: the browser history, or the back key on Android.' }, () =>
    tester.act('back'),
  )
  tool(
    'expect',
    {
      description: 'Assert an element is shown; the recorded test will check it.',
      inputSchema: { ref },
    },
    (a) => tester.act('expect', a.ref),
  )
}

const pixel = z.number().int().nonnegative()

/** The screen's own actions: any twin, with or without a tree, and a canvas on the web. */
function registerScreen(server: McpServer, tester: Tools): void {
  const tool = server.registerTool.bind(server)
  tool(
    'tap',
    {
      description:
        'Tap or click at a point of the last screenshot, in its pixels (CSS pixels on the web). For what the tree does not show: a game, a canvas, a system with no tree. Kept in the test as the screen point pressed.',
      inputSchema: { x: pixel, y: pixel },
    },
    (a) => tester.act('tap', undefined, `${a.x},${a.y}`),
  )
  tool(
    'swipe',
    {
      description:
        'Press at one point of the last screenshot and move to another: scroll a list, pull to refresh, drag.',
      inputSchema: { x1: pixel, y1: pixel, x2: pixel, y2: pixel },
    },
    (a) => tester.act('swipe', undefined, `${a.x1},${a.y1},${a.x2},${a.y2}`),
  )
  tool(
    'type',
    {
      description: 'Type text into whatever has the focus.',
      inputSchema: { text: z.string() },
    },
    (a) => tester.act('type', undefined, a.text),
  )
  tool(
    'run',
    {
      description:
        "Run a command on the twin's machine and see what it printed: install or reset the app, read its log, change a setting. A shell command on macOS, Linux and Android; PowerShell on Windows; on iPhone, simctl's arguments after its device (install App.app, launch com.x.y, openurl, spawn log show). Kept in the test, so a replay does it too.",
      inputSchema: { command: z.string() },
    },
    (a) => tester.act('run', undefined, a.command),
  )
}

export function register(server: McpServer, tester: Tools): void {
  registerLooking(server, tester)
  registerActions(server, tester)
  registerScreen(server, tester)
}
