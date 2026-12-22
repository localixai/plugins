import type { Card, LandingContent, Media, ProductPage } from '@/shared/config';

const GITHUB = 'https://github.com/localixai/plugins/tree/main/plugins/demo-anything';
const DESCRIPTION =
  'Your coding agent films a polished product demo from a short scenario: smooth pointer movement, 2x capture, tight cuts, captions, MP4, README GIF and poster.';

/** The plugin's own film of its example app (plugins/demo-anything/examples/notes), 2026-12-22. */
const FILM: Media = {
  kind: 'video',
  src: '/films/demo-anything.mp4',
  poster: '/films/demo-anything.webp',
  width: 1728,
  height: 1080,
  label:
    'A notes app filmed by demo-anything: a title card, the pointer gliding to New note, a title and a note typed at a human pace with a caption under them, the note pinned, then a search for Lisbon',
};

const CARDS: Card[] = [
  {
    tag: 'Scenario',
    title: 'Short JSON scenarios your agent writes',
    text: 'Your agent reads the page, writes the steps (`click`, `type`, `hover`, `caption`, `scroll`) and tries them before it films. Here are four steps of the film above.',
    media: {
      kind: 'terminal',
      label: 'Four steps of the scenario the film above was made from: a click on New note, a title typed into it, a caption and a click on Pin',
      blocks: [
        {
          lang: 'json',
          text: [
            '{',
            '  "title": "Notes, in twenty seconds",',
            '  "steps": [',
            '    { "click": { "role": "button", "name": "New note" } },',
            '    { "type": "Groceries for Sunday", "into": { "label": "Title" } },',
            '    { "caption": "Every note saves as you type" },',
            '    { "click": { "role": "button", "name": "Pin" } }',
            '  ]',
            '}',
          ].join('\n'),
        },
      ],
    },
  },
  {
    tag: 'Capture',
    title: 'Sharp at 2x, paced like a person',
    text: 'Glides the pointer naturally, types at a human rhythm, zooms in on key actions and cuts dead wait time automatically.',
  },
  {
    tag: 'Export',
    title: 'MP4, README GIF and poster in one pass',
    text: 'Web apps on any system, desktop and phone apps through [localix-twin](https://localix.ai/twin). Cut the take again with another edit and it renders without filming anew.',
    media: {
      kind: 'terminal',
      label: 'What the film above came out as: an MP4 of 23 seconds, 1728 by 1080 at 60 frames a second, 1.8 MB; a GIF; a poster and a sheet of frames',
      blocks: [
        { lang: 'shell', text: '$ demo-anything record demo.json' },
        {
          grid: [
            [['hi', 'demo.mp4'], ['', '1728×1080, 60 fps, 23.2 s'], ['dim', '1.8 MB']],
            [['hi', 'demo.gif'], ['', '1024 wide, 24 fps'], ['dim', '6.8 MB']],
            [['hi', 'poster.png'], ['', 'a still for the README'], ['dim', '0.2 MB']],
            [['hi', 'sheet.png'], ['', 'frames, for the agent to look at'], ['dim', '0.5 MB']],
          ],
        },
      ],
    },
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
    media: FILM,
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
      { title: 'Install the plugin', text: '`claude plugin install demo-anything --marketplace localixai/plugins` in a terminal.' },
      { title: 'Restart Claude Code', text: 'A session that is open already does not have the plugin; a new one does.' },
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
  install: [['Claude Code', 'claude plugin install demo-anything --marketplace localixai/plugins']],
  image: {
    path: '/og-demo-anything.png',
    width: 2400,
    height: 1260,
    alt: 'demo-anything: your agent films the demo; a frame of its film of a notes app',
  },
  shot: {
    kind: 'image',
    src: '/films/demo-anything.webp',
    alt: 'A frame of a film by demo-anything: a note typed into a notes app, the caption “Every note saves as you type” under it',
    width: 1728,
    height: 1080,
  },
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
