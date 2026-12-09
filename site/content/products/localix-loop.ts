import type { Block, Card, LandingContent, Line, Media, ProductPage } from '@/shared/config';

// localix-loop's page, /localix-loop: its card on the hub's row and its landing. What a terminal
// shows is what localix-loop printed when it ran: the judge's verdicts from the recorded primes
// session, the guard and the hidden checks from the plugin's own code on a three-line task, the
// designs from a compress run of the earlier speed bench (in git history before 52e3064).
const DOCS = '/docs/localix-loop';
const GITHUB = 'https://github.com/localixai/plugins/tree/main/plugins/localix-loop';
const FILM =
  'localix-loop in a real Claude Code session, recorded with asciinema: /localix-loop:start on the primes task with its goal, the loop judging each turn until the target is reached, then /localix-loop:status';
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

const CARDS: Card[] = [
  {
    tag: 'One run',
    title: 'From the goal to done',
    text: 'You type the goal. A separate agent writes tests Claude can’t edit and hidden checks it never sees. After each turn the score decides: a better change is kept, a worse one is dropped. When progress stalls, three designs run in three worktrees and the best comes back. Done is when the hidden checks pass.',
    links: [{ href: `${DOCS}/how-it-works`, label: 'How it works' }],
    media: {
      kind: 'video',
      src: '/films/localix-loop-flow.mp4',
      poster: '/films/localix-loop-flow.webp',
      width: 1080,
      height: 1350,
      label: 'One localix-loop run drawn as a single line: the goal typed in Claude Code, the examiner writing the tests and the hidden checks, changes kept or dropped by the score, three worktrees when progress stalls, the hidden checks passing, done',
    },
  },
  {
    tag: 'Judge',
    title: 'The loop runs the scorekeeper',
    text: 'Claude ends its turn; a Stop hook with no model in it runs your scorekeeper, keeps the change only if it beats the best so far, and rolls it back otherwise. Done is when the score says so.',
    links: [{ href: `${DOCS}/how-it-works`, label: 'How it works' }],
    media: JUDGE,
  },
  {
    tag: 'Guard',
    title: 'The tests stay yours',
    text: 'Edits to protected paths, the tests and the score script, are refused as they are made. If one gets through anyway, the judge rolls it back unscored.',
    links: [{ href: `${DOCS}/definition`, label: 'Protected paths' }],
    media: terminal(
      [
        ui(
          [['dim', '● '], ['', 'Edit(score.mjs)']],
          [['bad', '  ⎿  Denied: '], ['', 'localix-loop: score.mjs is protected: it is part of the']],
          [['', '     scorekeeper, which this loop may not change. Change the code under test']],
          [['', '     instead; if the check itself is wrong, say so with <loop-stuck>…</loop-stuck>.']],
        ),
      ],
      'Claude tries to edit score.mjs; the guard refuses: it is part of the scorekeeper, which the loop may not change',
    ),
  },
  {
    tag: 'Hidden',
    title: 'Overfitting is rolled back',
    text: 'Checks Claude never sees run on every version that beats the best. A version that passes fewer of them, one fitted to the scored inputs, is rolled back and Claude is told why.',
    links: [{ href: `${DOCS}/how-it-works#hidden-checks`, label: 'Hidden checks' }],
    media: terminal(
      [
        ui(
          [['hi', 'localix-loop #1: '], ['bad', 'rolled back: 2 / 3 lost hidden checks'], ['dim', ' · best 0 / 3']],
          [['', '']],
          [['', 'Score 2 / 3 beat the best, but the hidden checks dropped']],
          [['', 'from '], ['ok', '2 / 2 pass'], ['', ' to '], ['bad', '0 / 2 pass'], ['', '. The change fits the visible']],
          [['', 'checks only; make it work in general.']],
          [['', '']],
          [['hi', 'localix-loop #2: '], ['ok', 'kept, score 2 / 3']],
          [['hi', 'localix-loop done: '], ['', 'the target is reached and hidden checks pass (2 / 2).']],
        ),
      ],
      'A version that beat the visible score but dropped the hidden checks from 2 of 2 to 0 of 2 is rolled back; the general one is kept and the loop finishes with every hidden check passing',
    ),
  },
  {
    tag: 'Designs',
    title: 'Stuck? Three designs at once',
    text: 'When the score stops moving, Claude starts three subagents, each in its own git worktree with its own idea, written from scratch. The best is measured and kept only if it wins.',
    links: [{ href: `${DOCS}/how-it-works#designs-in-parallel`, label: 'Designs in parallel' }],
    media: terminal(
      [
        ui(
          [['dim', 'compress: a text codec, bits per byte, lower is better']],
          [['', '']],
          [['dim', '#1  '], ['ok', 'kept    '], ['', '1.5218  '], ['dim', 'context-mixing codec']],
          [['dim', '#2  '], ['ok', 'kept    '], ['', '1.5174  '], ['dim', 'mixer learning rate']],
          [['dim', '#3  '], ['ok', 'kept    '], ['', '1.5161  '], ['dim', 'weighting']],
          [['dim', '#4  '], ['', 'no change        '], ['dim', 'tuning has run out']],
          [['dim', '#5  '], ['acc', '3 designs in parallel worktrees']],
          [['dim', '    '], ['ok', 'kept    '], ['hi', '1.3795  '], ['dim', 'rewritten engine']],
        ),
      ],
      'A compress run: tuning stalls at 1.5161 bits per byte; three designs from scratch in parallel worktrees, and the best is kept at 1.3795',
    ),
  },
  {
    tag: 'Next goal',
    title: 'What worked keeps working',
    text: 'Your next goal in the same project, a feature or a bug you found, extends the tests instead of replacing them. A bug gets a failing case first; an old case changes only where the goal changes it, and you are told which. A new change can’t quietly break an old one.',
    links: [{ href: `${DOCS}/getting-started#the-next-goal`, label: 'The next goal' }],
  },
  {
    tag: 'Honest',
    title: 'What it costs, and what it can’t prove',
    text: 'Every step is checked, so a run takes far longer than one prompt. On the bench’s project one plain prompt was right every time too: the loop added checking, not correctness. Done proves what the scorekeeper and the hidden checks check, nothing more, and for a goal nothing can measure, no loop helps.',
    links: [
      { href: `${DOCS}/quality`, label: 'The bench' },
      { href: `${DOCS}/limits`, label: 'Limits' },
    ],
  },
];

const landing: LandingContent = {
  hero: {
    title: { before: 'The agent loop where', chip: 'done', rest: 'means proven' },
    lede: 'A Claude Code plugin. Claude does the work; the loop checks every step itself, keeps only what holds up, and calls it done only when your tests and the hidden checks agree.',
    links: [
      { label: 'GitHub', href: GITHUB },
      { label: 'How to use', href: `${DOCS}/getting-started` },
    ],
    under: 'A real session, recorded live: the loop makes `countPrimes` fast, judging every turn itself.',
    film: {
      src: '/films/localix-loop.cast',
      label: FILM,
    },
  },
  loop: {
    title: 'How it works',
    aside: 'One run, judge, guard, hidden checks, designs, the next goal',
    cards: CARDS,
  },
  docs: { title: 'Documentation' },
  releases: { title: 'Releases', more: { label: 'Full changelog', href: 'https://github.com/localixai/plugins/blob/main/plugins/localix-loop/CHANGELOG.md' } },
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
