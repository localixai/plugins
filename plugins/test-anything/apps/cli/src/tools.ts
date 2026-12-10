/**
 * The MCP tools a tester calls, each a thin call into the session: what each does, its input
 * schema, and the reply's shape.
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Action, Bug } from '@test-anything/contracts'
import { SEVERITIES } from '@test-anything/contracts'
import { z } from 'zod'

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

/** What the tools ask of the session behind them. */
export interface Tools {
  snapshot(): Promise<Reply>
  open(address: string): Promise<Reply>
  act(action: Action, ref?: string, value?: string): Promise<Reply>
  screenshot(full: boolean): Promise<Reply>
  report(input: BugInput): Promise<Reply>
  close(summary: string | undefined): Promise<void>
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
        'Go to an address or a path of the app. With no app open yet, name it: a URL, or twin:NAME:APP for a macOS app in a twin.',
      inputSchema: { url: z.string() },
    },
    ({ url }) => tester.open(url),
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
    { description: 'End the session with a short summary.', inputSchema: { summary: z.string() } },
    async (a) => {
      await tester.close(a.summary)
      return text('finished')
    },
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
