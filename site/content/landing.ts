import type { LandingContent } from '@/shared/config';

// The hub's landing: what it is, the plugins as a row (their cards are content/products), and how
// to start. Each plugin's own page carries its proof and its docs.
const landing: LandingContent = {
  hero: {
    title: { before: 'Plugins for', chip: 'Claude Code', rest: 'from Localix Lab' },
    lede: 'See where your tokens go, send each task to the agent that already knows it, loop until the tests prove it, test and film your app, and keep the computer awake while the agent works.',
    under: 'Then `claude plugin install <name>@localix-lab`, or both in one line: `claude plugin install <name> --marketplace localixai/plugins`. Free and MIT-licensed.',
    // What Claude Code 2.1.334 printed, adding the marketplace and installing the three from it in
    // a fresh configuration (2026-12-03). Left out: the cache line before the first, each install's
    // "Installing plugin" prefix, and tokendoctor's note that its three settings are not set yet.
    media: {
      kind: 'terminal',
      label: 'In a terminal: the localix-lab marketplace added from localixai/plugins, then tokendoctor, awake and localix-loop installed from it',
      blocks: [
        { lang: 'shell', text: '$ claude plugin marketplace add localixai/plugins' },
        { ui: [[['ok', '✔'], ['', ' Successfully added marketplace: '], ['hi', 'localix-lab'], ['dim', ' (declared in user settings)']]] },
        { lang: 'shell', text: '$ claude plugin install tokendoctor@localix-lab' },
        { ui: [[['ok', '✔'], ['', ' Successfully installed plugin: '], ['hi', 'tokendoctor@localix-lab'], ['dim', ' (scope: user)']]] },
        { lang: 'shell', text: '$ claude plugin install awake@localix-lab' },
        { ui: [[['ok', '✔'], ['', ' Successfully installed plugin: '], ['hi', 'awake@localix-lab'], ['dim', ' (scope: user)']]] },
        { lang: 'shell', text: '$ claude plugin install localix-loop@localix-lab' },
        { ui: [[['ok', '✔'], ['', ' Successfully installed plugin: '], ['hi', 'localix-loop@localix-lab'], ['dim', ' (scope: user)']]] },
      ],
    },
  },
  products: { title: 'The plugins', aside: 'Each one on its own page' },
  related: {
    title: 'Part of Localix Lab',
    aside: 'Tools that pair with our Claude Code plugins',
    items: [
      { name: 'Localix Code', text: 'Run Claude Code and Codex on your computers and continue from any device.', href: 'https://localix.ai/code' },
      { name: 'localix-twin', text: 'Isolated macOS, Linux, Android and iOS screens for test-anything and demo-anything.', href: 'https://localix.ai/twin' },
      { name: 'Localix CLI', text: 'Lightweight coding agent for terminal scripts and CI pipelines.', href: 'https://localix.ai/cli' },
    ],
  },
  closing: {
    title: 'Start in a minute',
    aside: 'Free · MIT license',
    steps: [
      { title: 'Add the marketplace', text: '`claude plugin marketplace add localixai/plugins` in a terminal.' },
      { title: 'Install a plugin', text: '`claude plugin install <name>@localix-lab`: `tokendoctor`, `dispatch`, `test-anything`, `demo-anything`, `localix-loop` or `awake`. Then restart Claude Code.' },
      { title: 'Keep them current', text: '`claude plugin marketplace update localix-lab` brings every plugin’s new version.' },
    ],
    links: [
      { label: 'Read the docs', href: '/docs' },
      { label: 'Source on GitHub', href: 'https://github.com/localixai/plugins' },
    ],
  },
};

export default landing;
