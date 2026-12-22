/**
 * The Android desk: an app on an Android twin, through twin's agent in the device (`twin sh`, as
 * Android's shell user). The tree is `uiautomator dump`, read by the core (`androidTree`); taps,
 * keys and text go through Android's own `input`, at the bounds the dump gave (twin's keyboard does
 * not reach an emulator's text fields). Crashes come from the crash log buffer, each once.
 */
import { type AndroidHandle, androidTree } from '@test-anything/core'

import type { Desk, Tree, Where } from '../desk/desk.ts'
import { dumpedTree, type OnHandle } from '../desk/dumped.ts'
import { StepError } from '../driver.ts'
import { settle } from '../settle.ts'
import { run, sleep } from '../sys.ts'

const DUMP = '/data/local/tmp/test-anything-ui.xml'

/** Key names a tester uses, as Android's key codes; anything else goes to `twin key`. */
const KEYCODES: Readonly<Record<string, string>> = {
  return: 'KEYCODE_ENTER',
  enter: 'KEYCODE_ENTER',
  tab: 'KEYCODE_TAB',
  escape: 'KEYCODE_ESCAPE',
  back: 'KEYCODE_BACK',
  delete: 'KEYCODE_DEL',
  backspace: 'KEYCODE_DEL',
  home: 'KEYCODE_HOME',
  gohome: 'KEYCODE_HOME',
  search: 'KEYCODE_SEARCH',
}

async function sh(twin: string, command: string, timeoutMs = 30_000): Promise<string> {
  const ran = await run(['twin', 'sh', twin, '--timeout', String(timeoutMs), '--', command])
  if (ran.code !== 0) throw new StepError(ran.stderr.trim() || ran.stdout.trim() || 'failed')
  return ran.stdout
}

/**
 * Text as `input text` takes it: one shell word, a space as `%s`. It sends printable ASCII only,
 * so anything else is named rather than lost.
 */
export function inputText(text: string): string {
  if (!/^[\x20-\x7e]*$/.test(text) || text.includes('%s'))
    throw new StepError(`Android's input cannot type "${text}": printable ASCII only, and no "%s"`)
  return `input text '${text.replaceAll(' ', '%s').replaceAll("'", "'\\''")}'`
}

const centre = (handle: AndroidHandle): string => {
  const [x1, y1, x2, y2] = handle.bounds
  return `${Math.round((x1 + x2) / 2)} ${Math.round((y1 + y2) / 2)}`
}

function parsed(handle: string | undefined, action: string): AndroidHandle {
  if (handle === undefined) throw new StepError(`${action} needs an element`)
  return JSON.parse(handle) as AndroidHandle
}

/** The desk's actions on a dumped element; `press` and `back` also work with none. */
function actions(twin: string, app: () => string): OnHandle {
  const tapOn = (handle: AndroidHandle): Promise<string> => sh(twin, `input tap ${centre(handle)}`)
  const key = (name: string): Promise<string> =>
    sh(twin, `input keyevent ${KEYCODES[name.toLowerCase()] ?? name}`)
  return async (handle, action, value) => {
    const work: Record<typeof action, () => Promise<unknown>> = {
      click: () => tapOn(parsed(handle, action)),
      fill: async () => {
        await tapOn(parsed(handle, action))
        await sh(
          twin,
          'input keycombination KEYCODE_CTRL_LEFT KEYCODE_A; input keyevent KEYCODE_DEL',
        )
        if ((value ?? '') !== '') await sh(twin, inputText(value ?? ''))
      },
      check: async () => {
        const element = parsed(handle, action)
        if (element.checked !== (value !== 'false')) await tapOn(element)
      },
      select: async () => {
        await tapOn(parsed(handle, action))
        await sh(twin, `input tap ${await optionAt(twin, app(), value ?? '')}`)
      },
      press: async () => {
        if (handle !== undefined) await tapOn(parsed(handle, action))
        await key(value ?? 'return')
      },
      back: () => key('back'),
    }
    await work[action]()
  }
}

const packageOf = (app: string): string => app.split('/')[0] ?? app

async function dump(
  twin: string,
  app: string,
): Promise<{ tree: string; handles: Map<string, AndroidHandle> }> {
  const xml = await sh(twin, `uiautomator dump ${DUMP} >/dev/null && cat ${DUMP}`)
  return androidTree(xml, packageOf(app))
}

/** Where the option a spinner opened is, by its text. */
async function optionAt(twin: string, app: string, option: string): Promise<string> {
  const { tree, handles } = await dump(twin, app)
  const line = tree.split('\n').find((text) => text.includes(` ${JSON.stringify(option)} `))
  const ref = line === undefined ? undefined : /\[ref=(\w+)\]/.exec(line)?.[1]
  const handle = ref === undefined ? undefined : handles.get(ref)
  if (handle === undefined) throw new StepError(`select: no option "${option}" is shown`)
  return centre(handle)
}

async function treeOf(twin: string, app: string): Promise<Tree> {
  const { tree, handles } = await dump(twin, app)
  const refs = new Map([...handles].map(([ref, handle]) => [ref, JSON.stringify(handle)]))
  return { tree, refs }
}

/**
 * Starts the app from the beginning, so a test and its replay start alike: the package stopped,
 * then its launcher activity, or `package/activity` as named. Its data stays; `run` with
 * `pm clear <package>` wipes it.
 */
const launchCommand = (app: string): string => {
  const pkg = packageOf(app)
  const start = app.includes('/')
    ? `am start -W -n ${app}`
    : `monkey -p ${app} -c android.intent.category.LAUNCHER 1 >/dev/null`
  return `am force-stop ${pkg}; ${start}`
}

/**
 * Waits for the app to be on screen, then for its tree to hold still: the home screen before it
 * comes up must not pass for a settled app.
 */
async function inFront(twin: string, app: string): Promise<void> {
  const deadline = Date.now() + 20_000
  for (;;) {
    const read = await treeOf(twin, app).catch(() => undefined)
    if (read !== undefined && !read.tree.includes(' is not on screen; in front: ')) break
    if (Date.now() > deadline) throw new StepError(`${app} did not come to the screen in 20 s`)
    await sleep(400)
  }
  await settle(async () => (await treeOf(twin, app)).tree, 700, 15_000)
}

/** The app's crashes in the device's crash log, oldest first; the log outlives a session. */
async function crashesOf(twin: string, app: string): Promise<string[]> {
  const log = await sh(twin, 'logcat -d -b crash -v brief')
  return log
    .split(/\n(?=E\/AndroidRuntime.*FATAL EXCEPTION)/)
    .filter((block) => block.includes('FATAL EXCEPTION') && block.includes(packageOf(app)))
}

/** The desk for an app on an Android twin; `app` is its package. */
export async function androidDesk(where: Where): Promise<Desk> {
  const twin = where.twin
  let current = where.target.address
  // Crashes from before this session are another session's.
  let seen = (await crashesOf(twin, current).catch(() => [])).length
  return {
    async launch(app, prepare) {
      if (app !== current) seen = (await crashesOf(twin, app).catch(() => [])).length
      current = app
      await sh(twin, launchCommand(app))
      await inFront(twin, app)
      if (prepare !== undefined) await sh(twin, prepare, 120_000)
    },
    tree: dumpedTree(
      (app) => treeOf(twin, app),
      actions(twin, () => current),
    ),
    typeText: async (text) => {
      await sh(twin, inputText(text))
    },
    run: (command) => sh(twin, command, 120_000),
    async problems(app) {
      const crashes = await crashesOf(twin, app)
      const fresh = crashes.slice(seen)
      seen = crashes.length
      return fresh.map((block) => `crash: ${block.split('\n').slice(1, 4).join(' | ').trim()}`)
    },
  }
}
