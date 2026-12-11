/**
 * Parses a flow file's JSON into a `Flow` (LS-TS-3): every field checked, the first problem named
 * with its path, so a hand-edited flow fails at load and never halfway through a replay.
 */
import type { Checkpoint, Device, Flow, Locator, Result, Step, Target } from './types.ts'
import { ACTIONS, COLOR_SCHEMES, DRIVERS } from './types.ts'

type Json = Record<string, unknown>
class Invalid extends Error {}

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function object(value: unknown, path: string): Json {
  if (!isObject(value)) throw new Invalid(`${path}: expected an object`)
  return value
}

function text(value: unknown, path: string): string {
  if (typeof value !== 'string') throw new Invalid(`${path}: expected a string`)
  return value
}

function optionalText(value: unknown, path: string): string | undefined {
  return value === undefined ? undefined : text(value, path)
}

function count(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0)
    throw new Invalid(`${path}: expected a whole number`)
  return value
}

function oneOf<T extends string>(set: readonly T[], value: unknown, path: string): T {
  const found = set.find((item) => item === value)
  if (found === undefined) throw new Invalid(`${path}: expected one of ${set.join(', ')}`)
  return found
}

function locator(value: unknown, path: string): Locator {
  const raw = object(value, path)
  const name = optionalText(raw['name'], `${path}.name`)
  const nth = raw['nth'] === undefined ? undefined : count(raw['nth'], `${path}.nth`)
  const within =
    raw['within'] === undefined
      ? undefined
      : {
          role: text(object(raw['within'], `${path}.within`)['role'], `${path}.within.role`),
          name: text(object(raw['within'], `${path}.within`)['name'], `${path}.within.name`),
        }
  return {
    role: text(raw['role'], `${path}.role`),
    ...(name === undefined ? {} : { name }),
    ...(within === undefined ? {} : { within }),
    ...(nth === undefined ? {} : { nth }),
  }
}

function checkpoint(value: unknown, path: string): Checkpoint {
  const raw = object(value, path)
  const console = raw['console']
  if (!Array.isArray(console)) throw new Invalid(`${path}.console: expected a list`)
  const screenshot = optionalText(raw['screenshot'], `${path}.screenshot`)
  return {
    url: text(raw['url'], `${path}.url`),
    aria: text(raw['aria'], `${path}.aria`),
    console: console.map((line, at) => text(line, `${path}.console[${at}]`)),
    ...(screenshot === undefined ? {} : { screenshot }),
  }
}

function step(value: unknown, path: string): Step {
  const raw = object(value, path)
  const given = optionalText(raw['value'], `${path}.value`)
  return {
    action: oneOf(ACTIONS, raw['action'], `${path}.action`),
    ...(raw['locator'] === undefined
      ? {}
      : { locator: locator(raw['locator'], `${path}.locator`) }),
    ...(given === undefined ? {} : { value: given }),
    checkpoint: checkpoint(raw['checkpoint'], `${path}.checkpoint`),
  }
}

function flag(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') throw new Invalid(`${path}: expected true or false`)
  return value
}

function device(value: unknown, path: string): Device {
  const raw = object(value, path)
  const insets = object(raw['insets'], `${path}.insets`)
  const scale = raw['scale']
  if (typeof scale !== 'number' || !(scale > 0))
    throw new Invalid(`${path}.scale: expected a number`)
  return {
    name: text(raw['name'], `${path}.name`),
    scale,
    mobile: flag(raw['mobile'], `${path}.mobile`),
    touch: flag(raw['touch'], `${path}.touch`),
    insets: {
      top: count(insets['top'], `${path}.insets.top`),
      bottom: count(insets['bottom'], `${path}.insets.bottom`),
    },
  }
}

function target(value: unknown, path: string): Target {
  const raw = object(value, path)
  const viewport = object(raw['viewport'], `${path}.viewport`)
  const twin = optionalText(raw['twin'], `${path}.twin`)
  const prepare = optionalText(raw['prepare'], `${path}.prepare`)
  const shell = optionalText(raw['shell'], `${path}.shell`)
  return {
    driver: oneOf(DRIVERS, raw['driver'], `${path}.driver`),
    address: text(raw['address'], `${path}.address`),
    ...(twin === undefined ? {} : { twin }),
    ...(prepare === undefined ? {} : { prepare }),
    ...(shell === undefined ? {} : { shell }),
    ...(raw['fresh'] === true ? { fresh: true } : {}),
    viewport: {
      width: count(viewport['width'], `${path}.viewport.width`),
      height: count(viewport['height'], `${path}.viewport.height`),
    },
    ...(raw['colorScheme'] === undefined
      ? {}
      : { colorScheme: oneOf(COLOR_SCHEMES, raw['colorScheme'], `${path}.colorScheme`) }),
    ...(raw['device'] === undefined ? {} : { device: device(raw['device'], `${path}.device`) }),
  }
}

/** A flow from parsed JSON, or the first thing wrong with it. */
export function parseFlow(value: unknown): Result<Flow, string> {
  try {
    const raw = object(value, 'flow')
    if (raw['format'] !== 'test-anything/flow@1')
      throw new Invalid('flow.format: expected test-anything/flow@1')
    const steps = raw['steps']
    if (!Array.isArray(steps)) throw new Invalid('flow.steps: expected a list')
    return {
      ok: true,
      value: {
        format: 'test-anything/flow@1',
        name: text(raw['name'], 'flow.name'),
        persona: text(raw['persona'], 'flow.persona'),
        target: target(raw['target'], 'flow.target'),
        steps: steps.map((item, at) => step(item, `flow.steps[${at}]`)),
      },
    }
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: error.message }
    throw error
  }
}
