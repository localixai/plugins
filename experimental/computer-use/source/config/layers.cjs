/**
 * The layer map (LS-ARCH-1): the single source of which workspace may depend on which. Read by
 * `scripts/check-layers.ts` (package manifests) and `config/dependency-cruiser/layers.cjs`
 * (imports). A workspace missing from this map fails both checks, so a new one takes its place
 * here first.
 *
 * Layers, lowest first. A workspace may depend only on workspaces of a lower layer that it lists
 * in `uses`, and only on the npm packages it lists in `npm` (`'*'`: any, for an app).
 *
 *   0 program     an agent's program, read and run           no dependency but its parser
 *   1 hands       finding, acting and commands, by ports     program
 *   2 tool        the tool `app` over the contract `Desk`    hands; no system is named
 *   3 macos       a system's strategy, what is known of it   the tool's contract
 *   4 apps        the MCP server; each system's helper       compose the layers below
 */
module.exports = {
  '@computer-use/program': { dir: 'packages/program', layer: 0, uses: [], npm: ['acorn'] },
  '@computer-use/hands': {
    dir: 'packages/hands',
    layer: 1,
    uses: ['@computer-use/program'],
    npm: [],
  },
  '@computer-use/tool': {
    dir: 'packages/tool',
    layer: 2,
    uses: ['@computer-use/hands'],
    npm: [],
  },
  '@computer-use/macos': {
    dir: 'packages/macos',
    layer: 3,
    uses: ['@computer-use/tool'],
    npm: [],
  },
  '@computer-use/helper': {
    dir: 'apps/macos',
    layer: 4,
    uses: ['@computer-use/tool', '@computer-use/macos'],
    npm: '*',
  },
  '@computer-use/server': {
    dir: 'apps/server',
    layer: 4,
    uses: ['@computer-use/tool', '@computer-use/macos'],
    npm: '*',
  },
}
