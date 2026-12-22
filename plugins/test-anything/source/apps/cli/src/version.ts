/**
 * The command's version, read from the plugin's manifest when the command is built, so the hub's
 * `scripts/release.mjs` moves it with the manifest (`apps/cli/tests/version.test.ts`).
 */
import manifest from '../../../../.claude-plugin/plugin.json' with { type: 'json' }

export const VERSION: string = manifest.version
