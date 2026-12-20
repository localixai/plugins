import type { Card, LandingContent, Media, ProductPage } from '@/shared/config';

const GITHUB = 'https://github.com/localixai/plugins/tree/main/plugins/test-anything';
const DESCRIPTION =
  'Your agent tests any web or native app on macOS, Linux, Android or iOS, reports bugs with video and screenshots, and replays recorded paths with no model.';

const WALK: Media = {
  kind: 'terminal',
  label: 'test-anything running three test personas against an app, finding a broken checkout step, and saving a deterministic replay flow',
  blocks: [
    { lang: 'shell', text: '› Test http://localhost:4173/ like a first-time user and on a phone' },
    { ui: [[['ok', '✓'], ['', ' explored 14 screens across desktop + 390px mobile']]] },
    { ui: [[['bad', '✗'], ['', ' high: coupon field clips submit button at 390px (clip + screenshot saved)']]] },
    { ui: [[['ok', '→'], ['', ' saved 4 deterministic replay flows · replay runs with no model']]] },
  ],
};

const CARDS: Card[] = [
  {
    tag: 'Explore',
    title: 'Web and native apps on one workflow',
    text: 'Drives web apps in Chromium and native apps on macOS, Linux, Android or iOS inside [localix-twin](https://localix.ai/twin).',
  },
  {
    tag: 'Evidence',
    title: 'Every bug comes with video and steps',
    text: 'Captures expected vs actual behaviour, exact steps, screenshots and clips, plus deterministic detectors for console errors and layout breaks.',
  },
  {
    tag: 'Replay',
    title: 'Replay flows with no model',
    text: 'Every walked path becomes a replayable check that runs deterministically against new builds and stops on the first visual or behavioural regression.',
  },
];

const landing: LandingContent = {
  hero: {
    title: { before: 'Let your agent', chip: 'test', rest: 'any app and replay it with no model' },
    lede: 'Explore web apps in Chromium or native macOS, Linux, Android and iOS builds in localix-twin. Bugs come back with video and screenshots; recorded paths replay without an LLM.',
    links: [
      { label: 'GitHub', href: GITHUB },
      { label: 'Get localix-twin', href: 'https://localix.ai/twin' },
    ],
    under: 'Needs Node 20+. Web apps run out of the box; native apps run in localix-twin on Apple silicon.',
    media: WALK,
  },
  loop: { title: 'How it works', aside: 'Explore, record, replay', cards: CARDS },
  releases: { title: 'Releases', more: { label: 'Full changelog', href: 'https://github.com/localixai/plugins/blob/main/plugins/test-anything/CHANGELOG.md' } },
  related: {
    title: 'Works with',
    aside: 'Part of Localix Lab',
    items: [
      { name: 'localix-twin', text: 'Isolated macOS, Linux, Android and iOS VMs for testing native apps.', href: 'https://localix.ai/twin' },
      { name: 'demo-anything', text: 'Turn an app walkthrough into a polished MP4, README GIF and poster.', href: '/demo-anything' },
      { name: 'Localix Code', text: 'Run Claude Code and Codex sessions across all your devices.', href: 'https://localix.ai/code' },
    ],
  },
  closing: {
    title: 'Test your next build',
    aside: 'Free · MIT license',
    steps: [
      { title: 'Add the marketplace', text: '`claude plugin marketplace add localixai/plugins` in a terminal.' },
      { title: 'Install the plugin', text: '`claude plugin install test-anything@localix-lab`, then restart Claude Code.' },
      { title: 'Ask your agent to test', text: 'Point it at a local URL or native build and ask it to walk through like a real user.' },
    ],
    links: [
      { label: 'Source on GitHub', href: GITHUB },
      { label: 'All plugins', href: '/' },
    ],
  },
};

const product: ProductPage = {
  id: 'test-anything',
  route: '/test-anything',
  name: 'test-anything',
  kind: 'Claude Code plugin · web, macOS, Linux, Android, iOS',
  title: 'test-anything: explore any app, record bugs and replay tests without a model',
  line: 'Explore any app, record bugs and replay tests without a model',
  description: DESCRIPTION,
  install: [['Claude Code', 'claude plugin marketplace add localixai/plugins\nclaude plugin install test-anything@localix-lab']],
  shot: WALK,
  landing,
  jsonLd: {
    '@type': 'SoftwareApplication',
    name: 'test-anything',
    applicationCategory: 'DeveloperApplication',
    applicationSubCategory: 'Claude Code plugin',
    operatingSystem: 'macOS, Linux, Web, Android, iOS',
    description: DESCRIPTION,
    license: 'https://opensource.org/licenses/MIT',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    codeRepository: GITHUB,
    author: { '@type': 'Organization', name: 'Localix Lab', url: 'https://localix.ai' },
  },
};

export default product;
