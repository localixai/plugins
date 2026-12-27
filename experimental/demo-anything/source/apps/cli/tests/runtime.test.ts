/**
 * The published command runs on plain Node (S19): the CLI's sources ask nothing of Bun at run time,
 * so the bundle `bun build --target=node` makes needs no Bun on the person's machine.
 */
import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const SRC = join(import.meta.dirname, '..', 'src')
const BUN_ONLY = [/\bBun\./, /from ['"]bun(?::|['"])/, /import\.meta\.(?:dir|file|main)\b/]

test('no CLI source uses a Bun-only API', () => {
  const found = readdirSync(SRC)
    .filter((name) => name.endsWith('.ts'))
    .flatMap((name) => {
      const text = readFileSync(join(SRC, name), 'utf8')
      return BUN_ONLY.filter((pattern) => pattern.test(text)).map((p) => `${name}: ${p.source}`)
    })
  expect(found).toEqual([])
})
