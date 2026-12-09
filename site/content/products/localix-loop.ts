import type { Block, LandingContent, Line, Media, ProductPage } from '@/shared/config';

// localix-loop's page, /localix-loop: its card on the hub's row and its landing. The landing is
// kept short on purpose, as twin's is: what the loop is, one film of a run, and the way in;
// everything else is in the docs. The film is brand/motion/loop/flow.html in the workspace. The
// hub's card shows the judge's verdicts from the recorded primes session.
const DOCS = '/docs/localix-loop';
const GITHUB = 'https://github.com/localixai/plugins/tree/main/plugins/localix-loop';
const DESCRIPTION =
  'An agent loop for Claude Code where done means proven: the loop runs your tests itself after every change, keeps only what improves them, and checks hidden tests before it calls the work done.';

const ui = (...lines: Line[]): Block => ({ ui: lines });
const terminal = (blocks: Block[], label: string): Media => ({ kind: 'terminal', blocks, label });

/** The judge on the primes task: the first card, and the plugin's card on the hub's row. */
const JUDGE: Media = terminal(
  [
    ui(
      [['dim', 'countPrimes(20_000_000), ms, lower is better · target 12']],
      [['', '']],
      [['dim', '#0  '], ['', 'baseline     '], ['', '368.1']],
      [['dim', '#1  '], ['ok', 'kept         '], ['', ' 64.6']],
      [['dim', '#2  '], ['ok', 'kept         '], ['', ' 22.2']],
      [['dim', '#3  '], ['bad', 'rolled back  '], ['', ' 22.6  '], ['dim', 'not better than 22.2']],
      [['dim', '#4  '], ['ok', 'kept         '], ['', ' 11.0']],
      [['', '']],
      [['hi', 'localix-loop done: '], ['', 'the target is reached. Score 368.1 → 11.']],
    ),
  ],
  'A loop on countPrimes: 368 ms at the start, kept at 64.6 and 22.2, a turn at 22.6 rolled back as no better, then 11 ms and done',
);

const landing: LandingContent = {
  hero: {
    title: { before: 'The agent loop where', chip: 'done', rest: 'means proven' },
    lede: 'A Claude Code plugin. Claude does the work; the loop checks every step itself, keeps only what holds up, and calls it done only when your tests and the hidden checks agree.',
    links: [
      { label: 'Get started', href: `${DOCS}/getting-started` },
      { label: 'GitHub', href: GITHUB },
    ],
    under: 'Free and open source. Runs on macOS and Linux.',
    media: {
      kind: 'video',
      src: '/films/localix-loop-flow.mp4',
      poster: '/films/localix-loop-flow.webp',
      width: 1080,
      height: 1350,
      label: 'One localix-loop run drawn as a single line: the goal typed in Claude Code, the examiner writing the tests and the hidden checks, changes kept or dropped by the score, three worktrees when progress stalls, the hidden checks passing, done',
    },
  },
  docs: { title: 'Documentation' },
  closing: {
    title: 'Give it a goal and a scorekeeper',
    aside: 'Free · MIT license',
    steps: [
      { title: 'Add the marketplace', text: '`claude plugin marketplace add localixai/plugins` in a terminal.' },
      { title: 'Install the plugin', text: '`claude plugin install localix-loop@localix-lab`, then restart Claude Code.' },
      { title: 'Start a loop', text: '`/localix-loop:start` with your goal: it asks for the scorekeeper, the protected paths and a budget, then works until the score says done.' },
    ],
    links: [
      { label: 'Get started', href: `${DOCS}/getting-started` },
      { label: 'Source on GitHub', href: GITHUB },
    ],
  },
};

const product: ProductPage = {
  id: 'localix-loop',
  route: '/localix-loop',
  name: 'localix-loop',
  kind: 'Claude Code plugin · macOS, Linux',
  title: 'localix-loop: an agent loop for Claude Code where "done" means proven',
  line: 'The agent loop where done means proven',
  description: DESCRIPTION,
  text: 'Claude does the work; a hook with no model in it runs your tests after every change, keeps only what improves the score, rolls back the rest, and checks hidden tests before it calls the work done.',
  install: [['Claude Code', 'claude plugin marketplace add localixai/plugins\nclaude plugin install localix-loop@localix-lab']],
  image: {
    path: '/og-localix-loop.png',
    width: 2400,
    height: 1260,
    alt: 'localix-loop in a terminal: each iteration scored by the loop itself, kept when it beats the best, rolled back when it does not',
  },
  shot: JUDGE,
  landing,
  jsonLd: {
    '@type': 'SoftwareApplication',
    name: 'localix-loop',
    applicationCategory: 'DeveloperApplication',
    applicationSubCategory: 'Claude Code plugin',
    operatingSystem: 'macOS, Linux',
    description: DESCRIPTION,
  text: 'Claude does the work; a hook with no model in it runs your tests after every change, keeps only what improves the score, rolls back the rest, and checks hidden tests before it calls the work done.',
    license: 'https://opensource.org/licenses/MIT',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    codeRepository: GITHUB,
    author: { '@type': 'Organization', name: 'Localix Lab', url: 'https://localix.ai' },
  },
};

export default product;
