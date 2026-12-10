/**
 * Command-line arguments: positionals and `--flag value` / `--switch` pairs, and the target a
 * command names (`http(s)://…` in a browser, `twin:<name>:<app>` for an app in a macOS twin).
 */
import type { ColorScheme, Target } from '@test-anything/contracts'
import { COLOR_SCHEMES } from '@test-anything/contracts'

export interface Args {
  readonly positional: readonly string[]
  readonly flags: ReadonlyMap<string, string>
}

const SWITCHES = new Set(['update', 'screenshots', 'help', 'fresh', 'no-phone-pass'])

export function parseArgs(argv: readonly string[]): Args {
  const positional: string[] = []
  const flags = new Map<string, string>()
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? ''
    if (!arg.startsWith('--')) {
      positional.push(arg)
      continue
    }
    const key = arg.slice(2)
    if (SWITCHES.has(key)) flags.set(key, 'true')
    else {
      flags.set(key, argv[i + 1] ?? '')
      i++
    }
  }
  return { positional, flags }
}

export function numberFlag(args: Args, key: string, fallback: number): number {
  const raw = args.flags.get(key)
  const value = raw === undefined ? fallback : Number(raw)
  if (!Number.isFinite(value) || value <= 0) throw new Error(`--${key} must be a positive number`)
  return value
}

function viewport(raw: string | undefined): { width: number; height: number } {
  const match = /^(\d+)x(\d+)$/.exec(raw ?? '1280x800')
  if (!match) throw new Error('--viewport must look like 1280x800')
  return { width: Number(match[1]), height: Number(match[2]) }
}

/** The target named on the command line. */
export function parseTarget(raw: string | undefined, args: Args): Target {
  if (raw === undefined) throw new Error('name a target: a URL, or twin:<name>:<app>')
  const twin = /^twin:([\w-]+):(.+)$/.exec(raw)
  if (twin) {
    const prepare = args.flags.get('prepare')
    return {
      driver: 'macos',
      twin: twin[1] ?? '',
      address: twin[2] ?? '',
      ...(prepare === undefined ? {} : { prepare }),
      ...(args.flags.has('fresh') ? { fresh: true } : {}),
      viewport: viewport(args.flags.get('viewport') ?? '1512x982'),
    }
  }
  if (!/^https?:\/\//.test(raw)) throw new Error(`not a target: ${raw}`)
  const scheme = colorScheme(args)
  return {
    driver: 'web',
    address: raw,
    viewport: viewport(args.flags.get('viewport')),
    ...(scheme === undefined ? {} : { colorScheme: scheme }),
  }
}

/** `--color-scheme dark|light|no-preference`, when given. */
export function colorScheme(args: Args): ColorScheme | undefined {
  const raw = args.flags.get('color-scheme')
  if (raw === undefined) return undefined
  const scheme = COLOR_SCHEMES.find((one) => one === raw)
  if (scheme === undefined) throw new Error('--color-scheme must be dark, light or no-preference')
  return scheme
}
