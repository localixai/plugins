import type { Block, Card, LandingContent, Line, Media, ProductPage } from '@/shared/config';

// tokendoctor's page, /tokendoctor: its card on the hub's row and its landing. What a terminal
// shows here is what tokendoctor printed when it ran, trimmed to fit, with a temporary folder's
// path written as the settings file it stands for: the replay is the author's last 45 days (2026-12-22), the
// fix an audit and a dry run on a fresh Claude Code config, the slide two compactions of one real
// session (a summary at night, the slide in the afternoon), the keepalive `tokendoctor-sessions` on
// the author's server (2026-11-26), the undo `/tokendoctor` and
// `/tokendoctor undo`. The dashboard is the top of the author's own, captured at 1440×900.
const DOCS = '/docs/tokendoctor';
const GITHUB = 'https://github.com/localixai/plugins/tree/main/plugins/tokendoctor';
const CHANGELOG = 'https://github.com/localixai/plugins/blob/main/plugins/tokendoctor/CHANGELOG.md';
const FILM =
  'tokendoctor in a real Claude Code session, recorded with asciinema: /tokendoctor:sessions measures where the tokens went, then tokendoctor-sessions --by day shows the daily trend';
const DESCRIPTION =
  'See where your Claude Code tokens go. Replays your own past sessions to show what each change would have saved, then changes only what you pick.';

const shell = (text: string): Block => ({ lang: 'shell', text });
const ui = (...lines: Line[]): Block => ({ ui: lines });
const terminal = (blocks: Block[], label: string): Media => ({ kind: 'terminal', blocks, label });

/** The replay of the author's last 45 days: the first card, and the plugin's card on the hub's row. */
const REPLAY: Media = terminal(
  [
    shell('$ tokendoctor-replay --days 45'),
    ui(
      [['hi', '204 sessions'], ['', ' in the last 45 days. Had Claude Code compacted at a smaller window:']],
      [['', '   200K   '], ['ok', '14.0%'], ['', ' of all cost saved  '], ['dim', '(86 sessions affected, 1262 compactions more)']],
      [['', '   300K   '], ['ok', '10.5%'], ['', ' of all cost saved  '], ['dim', '(75 sessions affected, 574 compactions more)']],
      [['', '   400K    '], ['ok', '6.7%'], ['', ' of all cost saved  '], ['dim', '(52 sessions affected, 194 compactions more)']],
      [['', '   600K    '], ['ok', '1.3%'], ['', ' of all cost saved  '], ['dim', '(12 sessions affected, 15 compactions more)']],
      [['dim', 'An upper bound: it cannot see the work a model does again after a summary.']],
      [['dim', 'In live runs of the benchmark 30 to 90% of it was real.']],
    ),
  ],
  'The replay of the author’s last 45 days: 204 sessions; compacting at 200K would have saved up to 14% of all cost, at 400K 6.7%',
);

/** The same replay for the hub's card, its lines cut to the card's width: the counts in brackets
 *  are left out and the first line is broken in two. */
const REPLAY_SHORT: Media = terminal(
  [
    shell('$ tokendoctor-replay --days 45'),
    ui(
      [['hi', '204 sessions'], ['', ' in the last 45 days.']],
      [['', 'Had Claude Code compacted at a smaller window:']],
      [['', '   200K   '], ['ok', '14.0%'], ['', ' of all cost saved']],
      [['', '   300K   '], ['ok', '10.5%'], ['', ' of all cost saved']],
      [['', '   400K    '], ['ok', '6.7%'], ['', ' of all cost saved']],
      [['', '   600K    '], ['ok', '1.3%'], ['', ' of all cost saved']],
      [['dim', 'An upper bound: it cannot see the work a model']],
      [['dim', 'does again after a summary.']],
    ),
  ],
  'The replay of the author’s last 45 days: 204 sessions; compacting at 200K would have saved up to 14% of all cost, at 400K 6.7%',
);

const CARDS: Card[] = [
  {
    tag: 'See',
    title: 'Your number first',
    text: 'Replays your own sessions at smaller windows, before anything changes: `/tokendoctor:sessions`.',
    links: [{ href: `${DOCS}/sessions`, label: 'Your sessions' }],
    media: REPLAY,
  },
  {
    tag: 'Look',
    title: 'Every token, on one page',
    text: 'By day, model, effort, main thread and each subagent, context size and project. One local file: `/tokendoctor:dashboard`.',
    links: [{ href: `${DOCS}/sessions#the-dashboard`, label: 'The dashboard' }],
    media: {
      kind: 'image',
      src: '/dashboard.webp',
      alt: 'The author’s tokendoctor dashboard: 57% of the spend was Claude re-reading the conversation',
      width: 1600,
      height: 1000,
    },
  },
  {
    tag: 'Fix',
    title: 'Fixes as a diff',
    text: '51 checks against the docs as they are today. Nothing is written until you say so: `/tokendoctor:optimize`.',
    links: [{ href: `${DOCS}/audit`, label: 'The 51 checks' }],
    media: terminal(
      [
        // The panel has no warning colour (green and red mean ok and wrong), so the tag is bold.
        ui(
          [['hi', '[warn] compact-window-large'], ['', ': The auto-compact window is set']],
          [['', 'to 1M, above Claude Code’s own 400K']],
          [['dim', '  1M for claude-opus-5-6 (user settings).']],
          [['', '']],
        ),
        shell('$ tokendoctor-apply compact-window-large'),
        ui(
          [['', 'Would change (user): ~/.claude/settings.json']],
          [['bad', '-       "effortLevel": "high",']],
          [['bad', '-       "autoCompactWindow": 1000000']],
          [['ok', '+       "effortLevel": "high"']],
          [['dim', 'Dry run. Re-run with --write to apply.']],
        ),
      ],
      'The audit warns that the auto-compact window is set to 1M for Opus 5.6, above Claude Code’s own 400K; the fix, as a dry run, would take that window out of the user settings',
    ),
  },
  {
    tag: 'Slide',
    title: 'Slide, don’t summarize',
    text: 'Old tool outputs go, the conversation stays word for word. No pause: `/tokendoctor slide on`. On a day of coding work in the benchmark the same work cost 40% less and took 29% less time, every test passing. On work that only reads it costs 12 to 15% more.',
    links: [{ href: `${DOCS}/slide`, label: 'The slide' }],
    media: terminal(
      [
        ui(
          [['dim', 'One session, the same size:']],
          [['dim', '03:36  '], ['', 'Claude Code’s summary   367K → 35K   '], ['bad', '65.3 s']],
          [['dim', '17:42  '], ['', 'tokendoctor’s slide     368K → 36K   '], ['ok', '0.04 s']],
          [['', '']],
          [['dim', 'Slide vs. summary, a day of work in bench/:']],
        ),
        {
          grid: [
            [['hi', '< 1 s'], ['', 'for all of them'], ['dim', 'summaries took 94–117 s']],
            [['ok', '−40%'], ['', 'cost'], ['dim', 'same work, all tests pass']],
            [['ok', '−29%'], ['', 'time'], ['dim', 'no summary to wait for']],
          ],
        },
      ],
      'One session compacted twice at the same size: Claude Code’s summary took 65.3 seconds, tokendoctor’s slide 0.04 seconds. On a day of work in the benchmark the slide cost 40% less and took 29% less time',
    ),
  },
  {
    tag: 'Keep',
    title: 'Keep the cache through a break',
    text: 'Back after the cache’s hour, the next message writes the whole conversation into it again, at twice the input price. A one-word fork six minutes before the hour runs out keeps it warm, and never goes to a cache that may be cold: `/tokendoctor keepalive on`.',
    links: [{ href: `${DOCS}/keepalive`, label: 'The keepalive' }],
    media: terminal(
      [
        shell('$ tokendoctor-sessions --days 30'),
        ui(
          [['hi', '[info] keepalive-would-save']],
          [['', '  Keeping the prompt cache warm through pauses would have saved '], ['ok', '1.7%'], ['', ' here']],
          [['dim', '  Of 23 pauses longer than 54 minutes, 9 would have come back to a warm cache:']],
          [['dim', '  '], ['ok', '$26.21'], ['dim', ' of cache rewrites saved for '], ['', '$5.51'], ['dim', ' of pings (81).']],
          [['dim', '  In 12 the pings ran out first, and in 2 you came back within the hour.']],
        ),
      ],
      'tokendoctor-sessions on the author’s server: keeping the prompt cache warm would have saved 1.7%; of 23 pauses longer than 54 minutes, 9 would have come back to a warm cache, $26.21 of rewrites saved for $5.51 of pings',
    ),
  },
  {
    tag: 'Undo',
    title: 'Undo anything',
    text: 'Every setting by name, every change reversible. Costs no tokens: `/tokendoctor undo`.',
    links: [
      { href: `${DOCS}/settings`, label: 'Settings' },
      { href: `${DOCS}/undo`, label: 'Undo' },
    ],
    media: terminal(
      [
        ui(
          [['dim', '> '], ['', '/tokendoctor']],
          [['hi', 'tokendoctor: settings']],
          [['', '  window      '], ['acc', '400K     '], ['dim', ' tokens in context before auto-compaction']],
          [['', '  slide       '], ['acc', 'on       '], ['dim', ' elide old tool outputs instead of summarizing']],
          [['', '  effort      '], ['acc', 'medium   '], ['dim', ' reasoning effort']],
          [['', '  subagents   '], ['acc', 'sonnet   '], ['dim', ' model for subagents without their own']],
          [['', '']],
          [['dim', '> '], ['', '/tokendoctor undo']],
          [['', '   1  01 Nov at 04:35  user   slide: '], ['bad', 'off'], ['', ' → '], ['ok', 'on']],
          [['', '   2  01 Nov at 04:35  user   slide: '], ['bad', 'on'], ['', ' → '], ['ok', 'off']],
        ),
      ],
      'The settings as /tokendoctor shows them: window 400K, slide on, effort medium, subagents on Sonnet; then /tokendoctor undo lists two changes of the slide',
    ),
  },
  {
    tag: 'Proof',
    title: 'Why the window matters',
    text: 'One developer’s six weeks. On 25 October: a 400K window instead of 1M, Sonnet for subagents. Cost per request −38% at API list prices, context per request 412K → 219K tokens. Claude Code has since made 400K its own default; a larger window saved for a model still stands over it, and the audit finds it.',
    links: [{ href: `${DOCS}/proof`, label: 'The numbers' }],
    media: {
      kind: 'image',
      src: '/context-chart.svg',
      alt: 'Mean context per request by day: 412K tokens in the month before, 219K after 25 October, when the compaction window went to 400K: 47% less',
      width: 760,
      height: 340,
    },
  },
  {
    tag: 'Yours',
    title: 'What yours will show',
    text: 'Rarely past 400K tokens? The window won’t help. A summary just before you finish can cost more. Models, effort and the work itself move the number. On a Team or Enterprise login, the slide needs one `sudo` install.',
    links: [{ href: `${DOCS}/limits`, label: 'Limits' }],
  },
];

const landing: LandingContent = {
  hero: {
    title: { before: 'See where your Claude Code', chip: 'tokens', rest: 'go' },
    lede: 'Replays your own past sessions to show what each change would have saved, then changes only what you pick.',
    links: [
      { label: 'GitHub', href: GITHUB },
      { label: 'How to use', href: `${DOCS}/getting-started` },
    ],
    under: 'A real session, recorded live. What you can save depends on how you work: [the numbers](/docs/tokendoctor/proof).',
    film: {
      src: '/films/tokendoctor.cast',
      label: FILM,
    },
  },
  loop: {
    title: 'How it works',
    aside: 'See, look, fix, slide, keep, undo',
    cards: CARDS,
  },
  docs: { title: 'Documentation' },
  releases: { title: 'Releases', more: { label: 'Full changelog', href: CHANGELOG } },
  closing: {
    title: 'See your own number first',
    aside: 'Free · MIT license',
    steps: [
      { title: 'Install the plugin', text: '`claude plugin install tokendoctor --marketplace localixai/plugins` in a terminal.' },
      { title: 'Restart Claude Code', text: 'A session that is open already does not have the plugin; a new one does.' },
      { title: 'Measure', text: '`/tokendoctor:sessions` replays your own sessions at smaller windows, before anything changes.' },
    ],
    links: [
      { label: 'Get started', href: `${DOCS}/getting-started` },
      { label: 'Source on GitHub', href: GITHUB },
    ],
  },
};

const product: ProductPage = {
  id: 'tokendoctor',
  route: '/tokendoctor',
  name: 'tokendoctor',
  kind: 'Claude Code plugin · macOS, Linux, Windows',
  title: 'tokendoctor: see where your Claude Code tokens go',
  line: 'See where your Claude Code tokens go',
  description: DESCRIPTION,
  text: 'Replays your own past sessions to show what each change would have saved, then changes only what you pick.',
  install: [['Claude Code', 'claude plugin install tokendoctor --marketplace localixai/plugins']],
  image: {
    path: '/og-tokendoctor.png',
    width: 2400,
    height: 1260,
    alt: 'tokendoctor: see where your tokens go; in a terminal, the author’s last 45 days replayed at smaller compaction windows',
  },
  shot: REPLAY_SHORT,
  landing,
  jsonLd: {
    '@type': 'SoftwareApplication',
    name: 'tokendoctor',
    applicationCategory: 'DeveloperApplication',
    applicationSubCategory: 'Claude Code plugin',
    operatingSystem: 'macOS, Linux, Windows',
    description: DESCRIPTION,
    license: 'https://opensource.org/licenses/MIT',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    codeRepository: GITHUB,
    author: { '@type': 'Organization', name: 'Localix Lab', url: 'https://localix.ai' },
  },
};

export default product;
