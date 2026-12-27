/**
 * `demo.json` in, a `Scenario` out, or every problem with its path (LS-TS-3: the adapter reads
 * the file, this decides what it means). A step is an object with exactly one action key from
 * `STEP_NAMES`; its other keys are that action's options.
 */
import type { Output, Result, Scenario, Step, StepName, Target, Viewport } from '@demo/contracts'
import { ASPECTS, STEP_NAMES, TARGET_KEYS, err, ok } from '@demo/contracts'

type Raw = Record<string, unknown>
type Parsed = Result<Step, string>

const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isName = (key: string): key is StepName => (STEP_NAMES as readonly string[]).includes(key)
const num = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0

/** A target: `{role, name?}`, `{label|placeholder|text|testId|selector: "…"}`, `[x, y]` or a CSS string. */
export const parseTarget = (value: unknown): Result<Target, string> => {
  if (typeof value === 'string' && value) return ok({ by: 'selector', value })
  if (Array.isArray(value) && value.length === 2 && value.every(num))
    return ok({ by: 'point', x: value[0] as number, y: value[1] as number })
  if (!isRecord(value)) return err('a target is {role, name}, {text: …}, [x, y] or a selector')
  const nth = num(value['nth']) ? { nth: value['nth'] } : {}
  if (text(value['role'])) {
    const name = text(value['name']) ? { name: value['name'] } : {}
    return ok({ by: 'role', role: value['role'], ...name, ...nth })
  }
  for (const by of TARGET_KEYS) {
    const found = value[by]
    if (by !== 'role' && text(found)) return ok({ by, value: found, ...nth })
  }
  return err(`a target needs one of ${TARGET_KEYS.join(', ')}`)
}

const withTarget =
  (make: (target: Target, raw: Raw) => Step) =>
  (value: unknown, raw: Raw): Parsed => {
    const target = parseTarget(value)
    return target.ok ? ok(make(target.value, raw)) : target
  }

const textStep =
  (make: (value: string, raw: Raw) => Parsed) =>
  (value: unknown, raw: Raw): Parsed =>
    text(value) ? make(value, raw) : err('takes a non-empty string')

const msStep =
  (make: (ms: number) => Step) =>
  (value: unknown): Parsed =>
    num(value) && value >= 0 && value <= 60_000 ? ok(make(value)) : err('takes 0 to 60000 ms')

const parseType = (value: string, raw: Raw): Parsed => {
  const cps = raw['cps']
  if (cps !== undefined && !(num(cps) && cps >= 1 && cps <= 60)) return err('cps is 1 to 60')
  const base = { step: 'type' as const, text: value, enter: raw['enter'] === true }
  const into = raw['into'] === undefined ? undefined : parseTarget(raw['into'])
  if (into && !into.ok) return err(`into: ${into.error}`)
  return ok({ ...base, ...(into ? { into: into.value } : {}), ...(num(cps) ? { cps } : {}) })
}

const parseScroll = (value: unknown): Parsed => {
  if (num(value)) return ok({ step: 'scroll', by: value })
  const to = parseTarget(value)
  return to.ok ? ok({ step: 'scroll', to: to.value }) : err('takes pixels or a target')
}

const parseCaption = (value: string, raw: Raw): Parsed => {
  const ms = raw['ms']
  const hold = raw['hold']
  if (ms !== undefined && !(num(ms) && ms > 0)) return err('ms is a positive number')
  if (hold !== undefined && typeof hold !== 'boolean') return err('hold is true or false')
  if (hold === true && ms !== undefined) return err('takes ms or hold, not both')
  return ok({ step: 'caption', text: value, ...(num(ms) ? { ms } : {}), ...(hold ? { hold } : {}) })
}

/** One parser per step name: the registry is total over the union (LS-TYPE-3). */
const STEPS: { readonly [K in StepName]: (value: unknown, raw: Raw) => Parsed } = {
  goto: textStep((url) => ok({ step: 'goto', url })),
  click: withTarget((target) => ({ step: 'click', target })),
  hover: withTarget((target) => ({ step: 'hover', target })),
  type: textStep(parseType),
  press: textStep((key) => ok({ step: 'press', key })),
  scroll: parseScroll,
  waitFor: withTarget((target, raw) => ({
    step: 'waitFor',
    target,
    timeout: num(raw['timeout']) ? raw['timeout'] : 10_000,
  })),
  pause: msStep((ms) => ({ step: 'pause', ms })),
  caption: textStep(parseCaption),
  chapter: textStep((value) => ok({ step: 'chapter', text: value })),
  run: textStep((command) => ok({ step: 'run', command })),
}

export const parseStep = (raw: unknown): Parsed => {
  if (!isRecord(raw)) return err('a step is an object such as {"click": {"role": "button"}}')
  const names = Object.keys(raw).filter(isName)
  const [name] = names
  if (names.length !== 1 || name === undefined)
    return err(`a step has exactly one of ${STEP_NAMES.join(', ')}; found ${names.length}`)
  const parsed = STEPS[name](raw[name], raw)
  return parsed.ok ? withZoom(name, parsed.value, raw['zoom']) : err(`${name}: ${parsed.error}`)
}

/** The steps the camera comes in for, which `"zoom": false` can keep wide. */
const ZOOMS: ReadonlySet<StepName> = new Set(['click', 'hover', 'type', 'scroll'])

const withZoom = (name: StepName, step: Step, zoom: unknown): Parsed => {
  if (zoom === undefined || zoom === true) return ok(step)
  if (zoom !== false || !ZOOMS.has(name))
    return err(`${name}: zoom is false or left out, on ${[...ZOOMS].join(', ')}`)
  return ok({ ...step, zoom: false })
}

const parseSteps = (raw: unknown, path: string, problems: string[]): Step[] => {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) {
    problems.push(`${path}: a list of steps`)
    return []
  }
  return raw.flatMap((item, index) => {
    const step = parseStep(item)
    if (step.ok) return [step.value]
    problems.push(`${path}[${index}].${step.error}`)
    return []
  })
}

const between = (value: unknown, low: number, high: number, fallback: number): number =>
  num(value) && value >= low && value <= high ? value : fallback

const parseViewport = (raw: unknown, phone: boolean): Viewport => {
  const v = isRecord(raw) ? raw : {}
  return {
    width: between(v['width'], 200, 3840, phone ? 390 : 1280),
    height: between(v['height'], 200, 2160, phone ? 844 : 720),
    scale: between(v['scale'], 1, 3, phone ? 3 : 2),
  }
}

const parseOutput = (raw: unknown, problems: string[]): Output => {
  const o = isRecord(raw) ? raw : {}
  const aspect = o['aspect'] ?? 'source'
  if (!(ASPECTS as readonly unknown[]).includes(aspect))
    problems.push(`output.aspect: one of ${ASPECTS.join(', ')}`)
  const phone = aspect === '9:16'
  return {
    aspect: (ASPECTS as readonly unknown[]).includes(aspect)
      ? (aspect as Output['aspect'])
      : 'source',
    size: between(o['size'], 360, 2160, phone ? 1080 : 1080),
    fps: between(o['fps'], 24, 60, 60),
    zoom: between(o['zoom'], 1, 3, 1.6),
    gifWidth: between(o['gifWidth'], 240, 1280, phone ? 480 : 960),
    gifMaxBytes: between(o['gifMaxMB'], 1, 50, 8) * 1024 * 1024,
  }
}

/** The whole scenario, or every problem found (not just the first). */
export const parseScenario = (raw: unknown): Result<Scenario, readonly string[]> => {
  if (!isRecord(raw)) return err(['a scenario is a JSON object'])
  const problems: string[] = []
  const url = raw['url']
  if (!text(url)) problems.push('url: an address, or twin:<name>')
  const output = parseOutput(raw['output'], problems)
  const steps = parseSteps(raw['steps'], 'steps', problems)
  if (steps.length === 0 && problems.length === 0) problems.push('steps: at least one step')
  const scenario: Scenario = {
    url: text(url) ? url : '',
    viewport: parseViewport(raw['viewport'], output.aspect === '9:16'),
    theme: raw['theme'] === 'light' ? 'light' : 'dark',
    output,
    setup: parseSteps(raw['setup'], 'setup', problems),
    steps,
    ...(text(raw['title']) ? { title: raw['title'] } : {}),
  }
  return problems.length > 0 ? err(problems) : ok(scenario)
}
