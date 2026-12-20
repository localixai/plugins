import type { Card, LandingContent, Media, ProductPage } from '@/shared/config';

const GITHUB = 'https://github.com/localixai/plugins/tree/main/plugins/demo-anything';
const DESCRIPTION =
  'Your coding agent films a polished product demo from a short scenario: smooth pointer movement, 2x capture, tight cuts, captions, MP4, README GIF and poster.';

const FILM_OUTPUT: Media = {
  kind: 'terminal',
  label: 'demo-anything inspecting a page, recording a 2x walkthrough, trimming waits and rendering an MP4, a README GIF and a poster',
  blocks: [
    { lang: 'shell', text: '› Make a 20-second demo of http://localhost:5173 for the README' },
    { ui: [[['ok', '✓'], ['', ' inspected page and checked 8 scenario steps']]] },
    { ui: [[['ok', '✓'], ['', ' recorded at 2x, trimmed idle waits, zoomed on actions']]] },
    { ui: [[['ok', '→'], ['', ' demo.mp4 (2.1 MB) · demo.gif (1.4 MB) · poster.png']]] },
  ],
};

const CARDS: Card[] = [
  {
    tag: 'Scenario',
    title: 'Short JSON scenarios your agent writes',
    text: 'Your agent inspects the app, writes a declarative step list (`click`, `type`, `hover`, `caption`, `scroll`) and verifies selectors before recording.',
  },
  {
    tag: 'Capture',
    title: 'Sharp at 2x, paced like a person',
    text: 'Glides the pointer naturally, types at a human rhythm, zooms in on key actions and cuts dead wait time automatically.',
  },
  {
    tag: 'Export',
    title: 'MP4, README GIF and poster in one pass',
    text: 'Renders web-ready MP4, optimized README GIF and poster stills; supports web apps on any OS and native desktop/mobile apps through [localix-twin](https://localix.ai/twin).',
  },
];

const landing: LandingContent = {
  hero: {
    title: { before: 'Your coding agent', chip: 'films', rest: 'a polished demo of your app' },
    lede: 'Write a short scenario or let your agent write it. demo-anything plays it at a human pace, records sharp at 2x, trims waits and outputs an MP4, README GIF and poster.',
    links: [
      { label: 'GitHub', href: GITHUB },
      { label: 'Get localix-twin', href: 'https://localix.ai/twin' },
    ],
    under: 'Needs Node 20.6+ and ffmpeg on PATH. Web apps on any OS; native apps via localix-twin on macOS.',
    media: FILM_OUTPUT,
  },
  loop: { title: 'How it works', aside: 'Inspect, record, render', cards: CARDS },
  releases: { title: 'Releases', more: { label: 'Full changelog', href: 'https://github.com/localixai/plugins/blob/main/plugins/demo-anything/CHANGELOG.md' } },
  related: {
    title: 'Works with',
    aside: 'Part of Localix Lab',
    items: [
      { name: 'test-anything', text: 'Explore apps, capture bug videos and replay recorded flows without a model.', href: '/test-anything' },
      { name: 'localix-twin', text: 'Isolated macOS, Linux, Android and iOS screens for filming native apps.', href: 'https://localix.ai/twin' },
      { name: 'Localix Code', text: 'Start coding sessions on one device and continue from another.', href: 'https://localix.ai/code' },
    ],
  },
  closing: {
    title: 'Film your next release',
    aside: 'Free · MIT license',
    steps: [
      { title: 'Add the marketplace', text: '`claude plugin marketplace add localixai/plugins` in a terminal.' },
      { title: 'Install the plugin', text: '`claude plugin install demo-anything@localix-lab`, then restart Claude Code.' },
      { title: 'Ask for a walkthrough', text: 'Describe the flow you want to show and let your agent record and render it.' },
    ],
    links: [
      { label: 'Source on GitHub', href: GITHUB },
      { label: 'All plugins', href: '/' },
    ],
  },
};

const product: ProductPage = {
  id: 'demo-anything',
  route: '/demo-anything',
  name: 'demo-anything',
  kind: 'Claude Code plugin · web, macOS',
  title: 'demo-anything: turn an app walkthrough into an MP4, README GIF and poster',
  line: 'Turn an app walkthrough into an MP4, README GIF and poster',
  description: DESCRIPTION,
  install: [['Claude Code', 'claude plugin marketplace add localixai/plugins\nclaude plugin install demo-anything@localix-lab']],
  shot: FILM_OUTPUT,
  landing,
  jsonLd: {
    '@type': 'SoftwareApplication',
    name: 'demo-anything',
    applicationCategory: 'DeveloperApplication',
    applicationSubCategory: 'Claude Code plugin',
    operatingSystem: 'macOS, Linux, Web',
    description: DESCRIPTION,
    license: 'https://opensource.org/licenses/MIT',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    codeRepository: GITHUB,
    author: { '@type': 'Organization', name: 'Localix Lab', url: 'https://localix.ai' },
  },
};

export default product;
