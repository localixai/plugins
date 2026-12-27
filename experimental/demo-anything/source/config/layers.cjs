/**
 * The layer map (LS-ARCH-1): the single source of which workspace may depend on which. Read by
 * `scripts/check-layers.ts` (package manifests) and `config/dependency-cruiser/layers.cjs`
 * (imports). A workspace missing from this map fails both checks, so a new one takes its place
 * here first.
 *
 * Layers, lowest first. A workspace may depend only on workspaces of a lower layer that it lists
 * in `uses`, and only on the npm packages it lists in `npm` (`'*'`: any, for an app).
 *
 *   0 contracts   the wire's shapes and their rules          no dependency
 *   1 core        the store's rules, sans I/O (LS-CORE-1)    contracts only
 *   2 apps        adapters and the process                   compose the layers below
 */
module.exports = {
  '@demo/contracts': { dir: 'packages/contracts', layer: 0, uses: [], npm: [] },
  '@demo/core': { dir: 'packages/core', layer: 1, uses: ['@demo/contracts'], npm: [] },
  'demo-anything': {
    dir: 'apps/cli',
    layer: 2,
    uses: ['@demo/contracts', '@demo/core'],
    npm: '*',
  },
  '@demo/plugin': { dir: 'apps/plugin', layer: 2, uses: [], npm: [] },
}
