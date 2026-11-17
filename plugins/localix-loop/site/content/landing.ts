import type { Block, Card, LandingContent, Line, Media } from '@/shared/config';

// The landing's words. The design is the template's; this file is the site's. What a terminal
// shows is what localix-loop printed when it ran: the judge's verdicts from the recorded primes
// session, the guard and the hidden checks from the plugin's own code on a three-line task, the
// designs from a compress run of the bench, the numbers from bench/results.
const DOCS = '/docs';
const GITHUB = 'https://github.com/localixai/localix-loop';

const ui = (...lines: Line[]): Block => ({ ui: lines });
const terminal = (blocks: Block[], label: string): Media => ({ kind: 'terminal', blocks, label });

const CARDS: Card[] = [
  {
    tag: 'Judge',
    title: 'The loop runs the scorekeeper',
    text: 'Claude ends its turn; a Stop hook with no model in it runs your scorekeeper, keeps the change only if it beats the best so far, and rolls it back otherwise. Done is when the score says so.',
    links: [{ href: `${DOCS}/how-it-works`, label: 'How it works' }],
    media: terminal(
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
    ),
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
    tag: 'Measured',
    title: 'Ahead where the work has no ceiling',
    text: 'Same model, same tasks, four ways. On the open-ended tasks every localix-loop run was ahead of every other way. It costs more: the others stop on their own within minutes, the loop keeps going.',
    links: [{ href: `${DOCS}/bench`, label: 'The bench' }],
    media: terminal(
      [
        ui([['dim', 'lower is better · localix-loop: each run']]),
        {
          grid: [
            [['dim', ''], ['hi', 'compress, bits/byte'], ['hi', 'wordfreq, ms']],
            [['acc', 'localix-loop'], ['ok', '1.36 · 1.38 · 1.40'], ['ok', '37 · 46']],
            ['ralph-loop', '1.47', '120'],
            ['/goal', '1.49', '78.5'],
            ['one prompt', '1.52', '77'],
          ],
          align: 'lrr',
        },
      ],
      'Bench results: compress 1.36, 1.38 and 1.40 bits per byte for localix-loop against 1.47 ralph-loop, 1.49 /goal, 1.52 one prompt; wordfreq 37 and 46 ms against 120, 78.5 and 77',
    ),
  },
  {
    tag: 'Honest',
    title: 'Where it changes nothing',
    text: 'Where the work has a ceiling, every test passing, a capable model gets there in one session, and no loop adds anything: on the bench’s markdown, evalkit and a 6,000-case JSON Schema validator every way passed them all. Use it for work you can measure and keep improving, or when you need done to mean done.',
    links: [{ href: `${DOCS}/limits`, label: 'Limits' }],
  },
];

const landing: LandingContent = {
  hero: {
    title: { before: 'The agent loop that can’t', chip: 'fake', rest: 'progress' },
    lede: 'A Claude Code plugin. The loop, not Claude, runs your scorekeeper, keeps a change only when the score improves, and rolls the rest back.',
    links: [
      { label: 'GitHub', href: GITHUB },
      { label: 'How to use', href: `${DOCS}/getting-started` },
    ],
    under: 'A real session, recorded live: the loop makes `countPrimes` fast, judging every turn itself.',
    film: {
      src: '/demo.cast',
      label:
        'localix-loop in a real Claude Code session, recorded with asciinema: /localix-loop:start on the primes task with its goal, the loop judging each turn until the target is reached, then /localix-loop:status',
    },
  },
  loop: {
    title: 'How it works',
    aside: 'Judge, guard, hidden checks, designs',
    cards: CARDS,
  },
  docs: { title: 'Documentation' },
  closing: {
    title: 'Give it a goal and a scorekeeper',
    aside: 'Free · MIT license',
    steps: [
      { title: 'Add the marketplace', text: '`claude plugin marketplace add localixai/localix-loop` in a terminal.' },
      { title: 'Install the plugin', text: '`claude plugin install localix-loop@localix-loop`, then restart Claude Code.' },
      { title: 'Start a loop', text: '`/localix-loop:start` with your goal: it asks for the scorekeeper, the protected paths and a budget, then works until the score says done.' },
    ],
    links: [
      { label: 'Get started', href: `${DOCS}/getting-started` },
      { label: 'Source on GitHub', href: GITHUB },
    ],
  },
};

export default landing;
