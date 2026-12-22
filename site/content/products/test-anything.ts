import type { Card, LandingContent, Media, ProductPage } from '@/shared/config';

const GITHUB = 'https://github.com/localixai/plugins/tree/main/plugins/test-anything';
const DESCRIPTION =
  'Your agent tests any web or native app on macOS, Linux, Android or iOS, reports bugs with video and screenshots, and replays recorded paths with no model.';

/** Screenshots of the runs the README's table counts, one app on five systems. */
const SYSTEMS: Media = {
  kind: 'image',
  src: '/test-anything.webp',
  alt: 'One small shop app tested on five systems: in a browser, in a Linux window, in a macOS window, on an Android phone and on an iPhone, each a real screenshot',
  width: 1800,
  height: 1126,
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
    text: 'What was expected, what happened, the steps, the screen and a clip. Console errors, failed requests and broken layouts are found with no model at all.',
    media: {
      kind: 'video',
      src: '/films/test-anything-report.mp4',
      poster: '/films/test-anything-report.webp',
      width: 960,
      height: 570,
      label: 'A tour of one report: three testers on a shop, the counts by severity, a bug with expected, actual, steps and the screen, the detectors’ findings, and the sessions whose paths replay as tests',
    },
  },
  {
    tag: 'Replay',
    title: 'Replay flows with no model',
    text: 'Every path the agent walks is saved as a test. It runs against the next build and stops at the first step whose screen differs, with a screenshot of it.',
  },
  {
    tag: 'Measured',
    title: 'Six seeded bugs, four systems',
    text: 'One shop with six bugs put in, built natively for each system and tested by one headless Claude Code session. It found all six on Linux, Android and macOS and five on an iPhone, with no false reports, in 4 to 11 minutes and $1.26 to $1.66 a run.',
    links: [{ href: `${GITHUB}#measured`, label: 'The table' }],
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
    media: SYSTEMS,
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
      { title: 'Install the plugin', text: '`claude plugin install test-anything --marketplace localixai/plugins` in a terminal.' },
      { title: 'Restart Claude Code', text: 'A session that is open already does not have the plugin; a new one does.' },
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
  install: [['Claude Code', 'claude plugin install test-anything --marketplace localixai/plugins']],
  image: {
    path: '/og-test-anything.png',
    width: 2400,
    height: 1260,
    alt: 'test-anything: your agent tests any app; one shop app in a Linux window, on an Android phone and on an iPhone',
  },
  shot: SYSTEMS,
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
