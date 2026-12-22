import type { Card, LandingContent, Media, ProductPage } from '@/shared/config';

// dispatch's page, /dispatch: its card on the hub's row and its landing. The terminal is what the
// plugin's hook prints (lib/autoroute.mjs) when a session goes to start a fresh subagent for work an
// earlier one did, shortened to its first lines.
const DOCS = '/docs/dispatch';
const GITHUB = 'https://github.com/localixai/plugins/tree/main/plugins/dispatch';
const DESCRIPTION =
  'Sends each task to the agent that already did the work: finds the subagent or past session that knows it, wakes it with its memory, and queues the rest by priority.';

const STOP: Media = {
  kind: 'terminal',
  label: 'Claude Code about to start a fresh subagent for the phone drawer; dispatch holds the call and names the subagent that built the phone layout, with the command that wakes it',
  blocks: [
    { lang: 'shell', text: '› Agent: Phone drawer full screen' },
    { ui: [[['acc', 'dispatch'], ['', ' held this call: an agent already did this work']]] },
    { ui: [[['dim', '1. '], ['hi', 'a947bb3f'], ['', ' "Build the phone layout", 2d ago, 90k context']]] },
    { ui: [[['dim', '   wrote phone-drawer.tsx; its tasks: phone, drawer, gestures']]] },
    { ui: [[['ok', '→'], ['', ' run dispatch wake a947bb3f, then SendMessage']]] },
  ],
};

const QUEUE: Media = {
  kind: 'terminal',
  label: 'dispatch next with three tasks queued: the P0 goes to a fresh subagent, the P1 to the agent that knows it, the P3 waits for a free place',
  blocks: [
    { lang: 'shell', text: '$ dispatch next' },
    { ui: [[['', 'at work: 0 of 2; 2 can go now']]] },
    { ui: [[['ok', 'go:'], ['', ' t2 P0 → a new subagent']]] },
    { ui: [[['ok', 'go:'], ['', ' t1 P1 → '], ['hi', 'a947bb3f']]] },
    { ui: [[['dim', 'wait: t3 P3 — no free place: 2 of 2 at work']]] },
  ],
};

/** plugins/dispatch/bench/value.mjs, 2026-12-22: a follow-up on a command, 3 runs a side on Haiku 5.5. */
const WORTH: Media = {
  kind: 'terminal',
  label: 'The same follow-up task: the woken agent cost $0.025 and took 141 seconds in 11 requests, a fresh one $0.046, 323 seconds and 32 requests',
  blocks: [
    { ui: [[['dim', 'The same follow-up task, 3 runs each:']]] },
    {
      grid: [
        [['ok', '−45%'], ['', 'cost'], ['dim', '$0.025 woken, $0.046 fresh']],
        [['ok', '−56%'], ['', 'time'], ['dim', '141 s woken, 323 s fresh']],
        [['ok', '−67%'], ['', 'requests'], ['dim', '11 woken, 32 fresh']],
      ],
    },
    { ui: [[['dim', 'What was asked worked in all six.']]] },
  ],
};

const CARDS: Card[] = [
  {
    tag: 'Find',
    title: 'Claude searches your past work',
    text: 'A short card for every session and subagent of the last 30 days: its tasks, last report, files and steps. Claude starts from a scored shortlist and checks it with its own Grep and Read, by words in your language and in English, and by file names.',
    links: [{ href: `${DOCS}/how-it-finds`, label: 'How it finds' }],
  },
  {
    tag: 'Wake',
    title: 'The agent that knows it gets the task',
    text: 'Before a new subagent starts, a hook checks the cards. When one already did the work, Claude wakes it with its memory; the old transcript is never changed. When none fits, Claude repeats the call and a fresh one starts.',
    links: [{ href: `${DOCS}/getting-started`, label: 'Getting started' }],
    media: WORTH,
  },
  {
    tag: 'Queue',
    title: 'A queue when you want one',
    text: '`/dispatch:route` queues tasks by priority, P0 to P3. As many go at once as `max_agents` says, 2 unless you change it, and a task never goes to a second agent while another holds its files. After a compaction, Claude gets the queue back.',
    links: [{ href: `${DOCS}/settings`, label: 'Settings and commands' }],
    media: QUEUE,
  },
];

const landing: LandingContent = {
  hero: {
    title: { before: 'Send each task to the agent that', chip: 'knows', rest: 'it' },
    lede: 'A subagent that spent an hour on your code knows the files, your decisions and your words. A fresh one starts from zero. dispatch makes Claude check first.',
    links: [
      { label: 'GitHub', href: GITHUB },
      { label: 'How to use', href: `${DOCS}/getting-started` },
    ],
    under: 'Everything stays on your computer. No network calls, no model of its own.',
    media: STOP,
  },
  loop: { title: 'How it works', aside: 'Find, wake, queue', cards: CARDS },
  docs: { title: 'Documentation' },
  releases: { title: 'Releases', more: { label: 'Full changelog', href: 'https://github.com/localixai/plugins/blob/main/plugins/dispatch/CHANGELOG.md' } },
  closing: {
    title: 'Keep your agents warm',
    aside: 'Free · MIT license',
    steps: [
      { title: 'Install the plugin', text: '`claude plugin install dispatch --marketplace localixai/plugins` in a terminal.' },
      { title: 'Restart Claude Code', text: 'A session that is open already does not have the plugin; a new one does.' },
      { title: 'Work as usual', text: 'It acts when Claude starts a subagent. It needs `node` 20 or newer, on macOS or Linux.' },
    ],
    links: [
      { label: 'Get started', href: `${DOCS}/getting-started` },
      { label: 'Source on GitHub', href: GITHUB },
    ],
  },
};

const product: ProductPage = {
  id: 'dispatch',
  route: '/dispatch',
  name: 'dispatch',
  kind: 'Claude Code plugin · macOS, Linux',
  title: 'dispatch: send each task to the agent that already did the work',
  line: 'Send each task to the agent that already did the work',
  description: DESCRIPTION,
  install: [['Claude Code', 'claude plugin install dispatch --marketplace localixai/plugins']],
  image: {
    path: '/og-dispatch.png',
    width: 2400,
    height: 1260,
    alt: 'dispatch: Claude Code about to start a fresh subagent, and dispatch naming the agent that already did the work',
  },
  shot: STOP,
  landing,
  jsonLd: {
    '@type': 'SoftwareApplication',
    name: 'dispatch',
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
