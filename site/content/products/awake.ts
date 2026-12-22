import type { Card, LandingContent, Media, ProductPage } from '@/shared/config';

// awake's page, /awake: its card on the hub's row and its landing. The pictures are Claude Code's
// status line with awake installed, from the plugin's own README (plugins/awake/assets).
const DOCS = '/docs/awake';
const GITHUB = 'https://github.com/localixai/plugins/tree/main/plugins/awake';
const DESCRIPTION = 'Keeps the computer awake while an agent works, and lets it sleep when the agent goes quiet.';
const WAITING = {
  kind: 'image',
  src: '/awake/waiting-dark.png',
  alt: 'Claude Code after the agent started a command in the background and answered: the status line under the prompt reads awake: waiting: 1 task, beside Claude Code’s own 1 shell',
  width: 1652,
  height: 634,
} as const;

/** What awake and macOS printed on the author's Mac a moment after a hook marked work
 *  (2026-12-22): the keeper, and the caffeinate it holds the computer with until it exits. The hero
 *  of awake's page and its card on the hub's row. */
const STATUS: Media = {
  kind: 'terminal',
  label: 'In a terminal: awake status says the computer is held by keeper 38122 for another 899 seconds; pgrep shows caffeinate -ims waiting on that keeper',
  blocks: [
    { lang: 'shell', text: '$ awake status' },
    { ui: [[['ok', 'Awake:'], ['', ' held by keeper '], ['hi', '38122'], ['', ' for another 899s, longer if an agent works.']]] },
    { lang: 'shell', text: '$ pgrep -fl "caffeinate -ims"' },
    { ui: [[['dim', '38157 '], ['', 'caffeinate -ims -w '], ['hi', '38122']]] },
  ],
};

const CARDS: Card[] = [
  {
    tag: 'Hold',
    title: 'Awake while the agent works',
    text: 'Every prompt, tool call, tool result, subagent, compaction and answer counts as work. The computer stays awake until 15 minutes after the last one, then your own sleep settings apply again. The display sleeps and locks as you set it.',
    links: [{ href: `${DOCS}/getting-started`, label: 'Getting started' }],
    media: {
      kind: 'image',
      src: '/awake/held-dark.png',
      alt: 'The status line once the command finished and the agent answered: awake: 15m',
      width: 768,
      height: 283,
    },
  },
  {
    tag: 'Wait',
    title: 'Background work counts',
    text: 'Claude Code itself lets a Mac sleep half a minute after it answers, a build still running or not. awake holds while a background command, subagent or monitor lasts, and through a `claude -p` run, which Claude Code never holds.',
    links: [{ href: `${DOCS}/getting-started#what-claude-code-does-by-itself`, label: 'What Claude Code does by itself' }],
    media: WAITING,
  },
  {
    tag: 'One',
    title: 'One hold for every agent',
    text: 'Ten sessions in three clients start one background process, which holds the computer with `caffeinate` on macOS and `systemd-inhibit` on Linux. The hook is a short shell script that updates one file’s time, and no tool call waits for it.',
    links: [{ href: `${DOCS}/settings#how-it-holds`, label: 'How it holds' }],
  },
  {
    tag: 'Status',
    title: 'It tells you when it can’t',
    text: 'The status line shows the minutes left, or `awake: not held` when the system refused the hold or nothing holds the computer. `awake status` in a shell says why.',
    links: [{ href: `${DOCS}/getting-started#is-it-holding-now`, label: 'Is it holding now?' }],
    media: {
      kind: 'image',
      src: '/awake/not-held-dark.png',
      alt: 'The status line when the system refused to keep the computer awake: awake: not held',
      width: 768,
      height: 283,
    },
  },
  {
    tag: 'Limits',
    title: 'What it doesn’t do',
    text: 'A closed lid on battery puts a Mac to sleep whatever holds it; awake changes no system setting. Outside Claude Code only the hook’s events count. Windows is not supported yet.',
    links: [{ href: `${DOCS}/limits`, label: 'Limits' }],
  },
];

const landing: LandingContent = {
  hero: {
    title: { before: 'Your computer stays', chip: 'awake', rest: 'while the agent works' },
    lede: 'And sleeps when the agent goes quiet. A Claude Code plugin, and an Agent Plugins package any client of the core loads as it is.',
    links: [
      { label: 'GitHub', href: GITHUB },
      { label: 'How to use', href: `${DOCS}/getting-started` },
    ],
    under: 'No more `caffeinate` in a spare terminal that you forget to stop.',
    media: STATUS,
  },
  loop: { title: 'How it works', aside: 'Hold, wait, one process, status', cards: CARDS },
  docs: { title: 'Documentation' },
  releases: { title: 'Releases', more: { label: 'Full changelog', href: 'https://github.com/localixai/plugins/blob/main/plugins/awake/CHANGELOG.md' } },
  closing: {
    title: 'Leave the long task running',
    aside: 'Free · MIT license',
    steps: [
      { title: 'Install the plugin', text: '`claude plugin install awake --marketplace localixai/plugins` in a terminal.' },
      { title: 'Restart Claude Code', text: 'A session that is open already does not have the plugin; a new one does.' },
      { title: 'Walk away', text: 'The status line shows the hold. It needs `node` 20 or newer, on macOS or Linux.' },
    ],
    links: [
      { label: 'Get started', href: `${DOCS}/getting-started` },
      { label: 'Source on GitHub', href: GITHUB },
    ],
  },
};

const product: ProductPage = {
  id: 'awake',
  route: '/awake',
  name: 'awake',
  kind: 'Claude Code plugin · macOS, Linux',
  title: 'awake: your computer stays awake while the agent works',
  line: 'Your computer stays awake while the agent works',
  description: DESCRIPTION,
  install: [['Claude Code', 'claude plugin install awake --marketplace localixai/plugins']],
  image: {
    path: '/og-awake.png',
    width: 2400,
    height: 1260,
    alt: 'awake: your computer stays awake; in a terminal, awake status and the caffeinate that holds the computer',
  },
  shot: STATUS,
  landing,
  jsonLd: {
    '@type': 'SoftwareApplication',
    name: 'awake',
    applicationCategory: 'DeveloperApplication',
    applicationSubCategory: 'Claude Code plugin',
    operatingSystem: 'macOS, Linux',
    description: DESCRIPTION,
    license: 'https://opensource.org/licenses/MIT',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    codeRepository: GITHUB,
    author: { '@type': 'Organization', name: 'Localix Lab', url: 'https://localix.ai' },
  },
};

export default product;
