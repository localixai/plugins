/**
 * The matrix's two MCP tools: `devices` says what can be asked for and which lanes can run on this
 * machine, `matrix` runs the screens across devices and returns the contact sheet's path with the
 * geometry findings. Neither forces an order; `matrix` needs no session open.
 */
import { readFileSync } from 'node:fs'

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { ALL_DETECTORS, COLOR_SCHEMES, LANES } from '@test-anything/contracts'
import { PRESETS } from '@test-anything/core'
import { z } from 'zod'

import type { Inspector } from '../inspect-tools.ts'
import type { Reply } from '../tools.ts'
import { text } from '../tools.ts'
import { LANE_TABLE } from './lanes.ts'
import type { MatrixSpec } from './run.ts'
import { describeResult, runMatrix } from './run.ts'

const INPUT = {
  url: z.string().describe('the app: a web address'),
  screens: z
    .array(
      z.object({
        name: z.string().optional(),
        path: z
          .string()
          .describe('a path of the app, or a seed address that sets state and redirects'),
        wait_for: z.string().optional().describe('a text that shows when the screen is ready'),
        click: z
          .array(z.object({ name: z.string(), role: z.string().optional() }))
          .optional()
          .describe('controls to click, in order, to reach a state; role is button unless given'),
      }),
    )
    .optional()
    .describe('the screens to picture; the start page when absent'),
  flows: z
    .array(z.string())
    .optional()
    .describe('recorded .flow.json files or folders to walk too'),
  devices: z
    .array(z.string())
    .optional()
    .describe(
      'presets (iphone-17), groups (phones, foldables, tablets, laptops), core, all, or 390x844',
    ),
  schemes: z.array(z.enum(COLOR_SCHEMES)).optional(),
  lanes: z
    .array(z.enum(LANES))
    .optional()
    .describe('chrome (default), safari-ios, edge-windows, android'),
  thumb: z
    .number()
    .int()
    .min(120)
    .max(1200)
    .optional()
    .describe('thumbnail height on the sheet, px (520)'),
  settle_ms: z
    .number()
    .int()
    .min(0)
    .max(30_000)
    .optional()
    .describe('how old a page must be before it is pictured (3000)'),
  deterministic: z
    .boolean()
    .optional()
    .describe('fix the clock and randomness so the flows replay exactly (false)'),
  full_page: z.boolean().optional().describe('whole pages instead of the first screen'),
  detectors: z.array(z.enum(ALL_DETECTORS)).optional(),
  twin: z.string().optional().describe('android: the Android twin to use (the first one)'),
  endpoint: z.string().optional().describe('edge-windows: the DevTools endpoint of that browser'),
  spec: z
    .string()
    .optional()
    .describe('a saved *.matrix.json to run again; other fields override it'),
  out: z.string().optional().describe("the run's folder, absolute; the first call only"),
}

type Input = { [K in keyof typeof INPUT]: z.infer<(typeof INPUT)[K]> }

/** The spec a call asks for: a saved one, with whatever else the call names laid over it. */
function specOf(a: Input): MatrixSpec {
  const saved =
    a.spec === undefined ? {} : (JSON.parse(readFileSync(a.spec, 'utf8')) as Partial<MatrixSpec>)
  return {
    ...saved,
    address: a.url,
    ...(a.screens === undefined ? {} : { screens: a.screens }),
    ...(a.flows === undefined ? {} : { flows: a.flows }),
    ...(a.devices === undefined ? {} : { devices: a.devices }),
    ...(a.schemes === undefined ? {} : { schemes: a.schemes }),
    ...(a.lanes === undefined ? {} : { lanes: a.lanes }),
    ...(a.thumb === undefined ? {} : { thumb: a.thumb }),
    ...(a.settle_ms === undefined ? {} : { settle: a.settle_ms }),
    ...(a.deterministic === undefined ? {} : { deterministic: a.deterministic }),
    ...(a.full_page === undefined ? {} : { full: a.full_page }),
    ...(a.detectors === undefined ? {} : { detectors: { only: a.detectors } }),
    ...(a.twin === undefined ? {} : { twin: a.twin }),
    ...(a.endpoint === undefined ? {} : { endpoint: a.endpoint }),
  }
}

/** Registers `devices` and `matrix`. */
export function registerMatrix(server: McpServer, inspector: Inspector): void {
  const tool = server.registerTool.bind(server)
  tool(
    'devices',
    {
      description:
        'The device presets a matrix can use (size, density, touch, safe areas) and whether each lane can run on this machine now.',
    },
    async () => {
      const rows = PRESETS.map(
        (p) =>
          `${p.device.name}: ${p.width}×${p.height} @${p.device.scale}x ${p.group}${p.device.touch ? ', touch' : ''}${p.device.insets.bottom > 0 ? `, insets ${p.device.insets.top}/${p.device.insets.bottom}` : ''}`,
      )
      const lanes = await Promise.all(
        LANES.map(
          async (name) =>
            `${name}: ${(await LANE_TABLE[name].unavailable({ devices: PRESETS })) ?? 'ready'}`,
        ),
      )
      return text(`${rows.join('\n')}\n\nlanes\n${lanes.join('\n')}`)
    },
  )
  tool(
    'matrix',
    {
      description:
        'Picture every screen of a web app on many devices at once (phones, a foldable, tablets, laptops; dark and light; Chromium, real Safari in an iOS Simulator, Edge on Windows, Chrome on an Android twin) into one labelled contact sheet, and detect what breaks by screen size: sideways overflow, cut-off text, touch targets under 44 px, content hidden under a fixed bar, controls in the notch or home-indicator area. No model is used. The sheet is a PNG: look at it.',
      inputSchema: INPUT,
    },
    async (a): Promise<Reply> => {
      try {
        const result = await runMatrix(specOf(a), inspector.run(a.out))
        return text(describeResult(result, inspector.run()))
      } catch (error) {
        return text(error instanceof Error ? error.message : String(error), true)
      }
    },
  )
}
