/**
 * Loaded with `node --import` before the CLI: makes `import 'playwright'` resolve from the data
 * folder. ESM ignores NODE_PATH, so a resolve hook redirects that one package; everything else
 * resolves as usual.
 */
import { register } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { runtimeOf } from './runtime.ts'

const { data } = runtimeOf(process.env)
register('./resolve.js', import.meta.url, {
  data: { parent: pathToFileURL(join(data, 'runtime.mjs')).href },
})
