/**
 * demo: films a polished demo of an app from a scenario. The process: reads the command line,
 * runs one command, prints what it made, and owns the exit code.
 */
import { dirname, join, resolve } from 'node:path'

import { parseArgs } from './args.ts'
import type { Args } from './args.ts'
import { planScenario } from './plan.ts'
import { render } from './render.ts'
import { autoEditText, readEdit } from './edit.ts'
import { stills } from './frames.ts'
import { readScenario } from './scenario.ts'
import { filmTwin } from './twin.ts'
import { checkWeb, filmWeb, inspectWeb } from './web.ts'
import { write as save } from './sys.ts'

const HELP = `demo-anything: your coding agent films a polished demo of your app

  demo-anything inspect <url> [--width n --height n]
      the page's accessibility tree, to write steps from
  demo-anything check <demo.json>
      plays every step at once, no video: finds a bad step fast
  demo-anything record <demo.json> [--out dir]
      films it: demo.mp4, demo.gif, poster.png, sheet.png
  demo-anything edit <take dir>
      the edit the take gets by itself, as JSON: camera, shots, cuts, captions, title, output
  demo-anything render <take dir> [--edit edit.json]
      cuts the take again, any part of the edit replaced by the file's; no new filming
  demo-anything frames <film> --at 1.5,4.2 [--out dir] [--width n]
      stills of the film at those seconds, to look at up close
  demo-anything plan <url> --goal "…" [--out demo.json]
      writes the scenario with headless claude, then checks it

A scenario (demo.json): {"url", "title"?, "viewport"?, "output"?, "setup"?, "steps": [...]}.
Steps: goto, click, hover, type, press, scroll, waitFor, pause, caption, chapter (and run for twin:).
Targets: {"role": "button", "name": "Save"}, {"label"|"placeholder"|"text"|"testId": "…"},
a CSS selector string, or [x, y]. The plugin's demo skill explains them all.
`

const write = (text: string): void => {
  process.stdout.write(text.endsWith('\n') ? text : `${text}\n`)
}

const takeDir = (path: string, args: Args): string =>
  resolve(args.options['out'] ?? join(dirname(resolve(path)), 'demo-out'))

const COMMANDS: Readonly<Record<string, (args: Args) => Promise<number>>> = {
  inspect: async (args) => {
    const url = args.positional[0]
    if (!url) return usage()
    const viewport = {
      width: Number(args.options['width'] ?? 1280),
      height: Number(args.options['height'] ?? 720),
      scale: 1,
    }
    write(await inspectWeb(url, viewport))
    return 0
  },
  check: async (args) => {
    const path = args.positional[0]
    if (!path) return usage()
    const scenario = await readScenario(path)
    if (scenario.url.startsWith('twin:')) {
      write('ok: a twin scenario parses; its steps are checked when filmed')
      return 0
    }
    const { results, warnings, aria } = await checkWeb(scenario)
    for (const r of results)
      write(
        `${r.error ? 'FAIL' : 'ok  '} ${String(r.index).padStart(2)} ${r.step} (${r.ms} ms)${r.error ? `\n     ${r.error}` : ''}`,
      )
    for (const warning of warnings) write(`warn ${warning}`)
    if (aria !== undefined) write(`\nThe page when it failed:\n${aria}`)
    return aria === undefined ? 0 : 1
  },
  record: async (args) => {
    const path = args.positional[0]
    if (!path) return usage()
    const scenario = await readScenario(path)
    const dir = takeDir(path, args)
    const film = scenario.url.startsWith('twin:') ? filmTwin : filmWeb
    const { recordMs } = await film(scenario, dir)
    const report = await render(dir)
    const full = { recordMs, ...report }
    await save(join(dir, 'report.json'), JSON.stringify(full, null, 2))
    write(JSON.stringify(full, null, 2))
    return report.blackFrames > 0 ? 3 : 0
  },
  render: async (args) => {
    const dir = args.positional[0]
    if (!dir) return usage()
    const edit = await readEdit(args.options['edit'])
    write(JSON.stringify(await render(resolve(dir), edit), null, 2))
    return 0
  },
  edit: async (args) => {
    const dir = args.positional[0]
    if (!dir) return usage()
    write(await autoEditText(resolve(dir)))
    return 0
  },
  frames: async (args) => {
    const film = args.positional[0]
    const at = (args.options['at'] ?? '').split(',').filter(Boolean).map(Number)
    if (!film || at.length === 0 || at.some((t) => !Number.isFinite(t))) return usage()
    const out = resolve(args.options['out'] ?? join(dirname(resolve(film)), 'stills'))
    const width = args.options['width'] ? Number(args.options['width']) : undefined
    write((await stills({ film: resolve(film), at, out, width })).join('\n'))
    return 0
  },
  plan: async (args) => {
    const url = args.positional[0]
    const goal = args.options['goal']
    if (!url || !goal) return usage()
    const out = resolve(args.options['out'] ?? 'demo.json')
    const result = await planScenario(url, goal, out)
    write(JSON.stringify(result, null, 2))
    return result.checked ? 0 : 1
  },
}

const usage = (): Promise<number> => {
  write(HELP)
  return Promise.resolve(2)
}

const [name, ...rest] = process.argv.slice(2)
const command = name ? COMMANDS[name] : undefined
try {
  process.exitCode = command ? await command(parseArgs(rest)) : await usage()
} catch (error) {
  process.stderr.write(`demo-anything: ${(error as Error).message}\n`)
  process.exitCode = 1
}
