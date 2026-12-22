/**
 * `test-anything matrix <url> [options]`: the device matrix from a terminal, for a person or a CI
 * job, with no agent. The same engine as the `matrix` tool; the options are its fields.
 */
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

import type { ColorScheme, LaneName } from '@test-anything/contracts'
import { COLOR_SCHEMES, LANES } from '@test-anything/contracts'

import { RunFolder, dataFolder, defaultRunFolder } from '../run-folder.ts'
import type { MatrixSpec } from './run.ts'
import { describeResult, runMatrix } from './run.ts'

const USAGE = `usage: test-anything matrix <url> [--screens /,/pricing] [--devices core|phones|iphone-17,390x844]
       [--schemes dark,light] [--lanes chrome,safari-ios,edge-windows,android] [--twin droid] [--full] [--endpoint http://127.0.0.1:9333]
       [--out <folder>] [--spec saved.matrix.json]`

const list = (value: string | undefined): string[] | undefined =>
  value === undefined
    ? undefined
    : value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)

function pick<T extends string>(
  set: readonly T[],
  values: string[] | undefined,
  what: string,
): T[] | undefined {
  return values?.map((value) => {
    const found = set.find((item) => item === value)
    if (found === undefined) throw new Error(`unknown ${what} ${value}: ${set.join(', ')}`)
    return found
  })
}

export async function matrixCommand(argv: readonly string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: [...argv],
    allowPositionals: true,
    options: {
      screens: { type: 'string' },
      devices: { type: 'string' },
      schemes: { type: 'string' },
      lanes: { type: 'string' },
      endpoint: { type: 'string' },
      twin: { type: 'string' },
      out: { type: 'string' },
      spec: { type: 'string' },
      full: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  })
  const [address] = positionals
  if (values.help === true || address === undefined) {
    process.stdout.write(`${USAGE}\n`)
    return
  }
  const schemes: ColorScheme[] | undefined = pick(COLOR_SCHEMES, list(values.schemes), 'scheme')
  const lanes: LaneName[] | undefined = pick(LANES, list(values.lanes), 'lane')
  const screens = list(values.screens)?.map((path) => ({ path }))
  const saved =
    values.spec === undefined ? {} : (JSON.parse(readFileSync(values.spec, 'utf8')) as MatrixSpec)
  const spec: MatrixSpec = {
    ...saved,
    address,
    ...(screens === undefined ? {} : { screens }),
    ...(values.devices === undefined ? {} : { devices: list(values.devices) ?? [] }),
    ...(schemes === undefined ? {} : { schemes }),
    ...(lanes === undefined ? {} : { lanes }),
    ...(values.endpoint === undefined ? {} : { endpoint: values.endpoint }),
    ...(values.twin === undefined ? {} : { twin: values.twin }),
    ...(values.full === true ? { full: true } : {}),
  }
  const run = new RunFolder(values.out ?? defaultRunFolder(dataFolder()))
  process.stdout.write(`${describeResult(await runMatrix(spec, run), run)}\n`)
}
