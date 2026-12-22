// The words of the link cards: the site's (the empty name) and one per plugin, drawn by scripts/og.mjs.
// `title` and `terminal` are HTML: the title's <b> is the word on the chip, and a terminal line marks
// its parts with <i class="ok|bad|warn|info|dim|hi">. `size` is the title's, in pixels, where 92 is too
// wide. `picture` fills the panel instead: `tall` is its height in percent of the panel's, `shift` how
// far it starts from the left edge, in pixels. A terminal shows what the program printed, trimmed to fit.
export const CARDS = {
  '': {
    title: 'Plugins for<br><b>Claude Code</b>',
    text: 'tokendoctor, dispatch, awake, localix-loop, test-anything and demo-anything, in one marketplace.',
    terminal: `<i class="hi">$ claude plugin marketplace add localixai/plugins</i>
<i class="ok">✔</i> Successfully added marketplace: localix-lab
<i class="hi">$ claude plugin install tokendoctor@localix-lab</i>
<i class="ok">✔</i> Successfully installed plugin: tokendoctor
<i class="hi">$ claude plugin install awake@localix-lab</i>
<i class="ok">✔</i> Successfully installed plugin: awake
<i class="hi">$ claude plugin install localix-loop@localix-lab</i>
<i class="ok">✔</i> Successfully installed plugin: localix-loop`,
  },
  tokendoctor: {
    size: 80,
    title: 'See where<br>your <b>tokens</b> go',
    text: 'It replays your own Claude Code sessions, then changes only what you pick.',
    terminal: `<i class="hi">$ tokendoctor-replay --days 45</i>
204 sessions in the last 45 days.
Had Claude Code compacted at a
smaller window:
   200K  <i class="ok">14.0%</i> of all cost saved
   300K  <i class="ok">10.5%</i> of all cost saved
   400K   <i class="ok">6.7%</i> of all cost saved
   600K   <i class="ok">1.3%</i> of all cost saved
<i class="dim">An upper bound: it cannot see the
work a model does again after.</i>`,
  },
  dispatch: {
    size: 78,
    title: 'The agent<br>that <b>knows</b><br>gets the task',
    text: 'Before Claude starts a fresh subagent, it wakes the one that already did the work.',
    terminal: `<i class="hi">› Agent: Phone drawer full screen</i>
<i class="warn">dispatch:</i> these already did this work
<i class="dim">1.</i> <i class="info">a947bb3f</i> "Build the phone layout"
<i class="dim">   its tasks: phone, drawer</i>
<i class="dim">   wrote phone-drawer.tsx</i>
<i class="ok">→</i> wake a947bb3f, then SendMessage`,
  },
  'localix-loop': {
    title: '<b>Done</b><br>means proven',
    text: 'An agent loop for Claude Code. The loop runs your scorekeeper and keeps only what the score proves.',
    terminal: `<i class="hi">› /localix-loop:start</i>
<i class="dim">#0</i>  baseline      368.1 ms
<i class="dim">#1</i>  <i class="ok">kept</i>           64.6
<i class="dim">#2</i>  <i class="ok">kept</i>           22.2
<i class="dim">#3</i>  <i class="bad">rolled back</i>    22.6
<i class="dim">#4</i>  <i class="ok">kept</i>           11.0
<i class="hi">done:</i> the target is reached
<i class="dim">every score run by the loop</i>`,
  },
  awake: {
    size: 78,
    title: 'Your computer<br>stays <b>awake</b>',
    text: 'While the agent works, its background commands and subagents too. It sleeps again after.',
    terminal: `<i class="hi">$ awake status</i>
<i class="ok">Awake:</i> held by keeper 38122
for another 899s, longer if an
agent works.
<i class="hi">$ pgrep -fl "caffeinate -ims"</i>
<i class="dim">38157</i> caffeinate -ims -w 38122`,
  },
  'test-anything': {
    size: 80,
    title: 'Your agent<br><b>tests</b> any app',
    text: 'Bugs come with a clip and a screenshot. Every path it walks replays later with no model.',
    picture: 'test-anything.webp',
    tall: 132,
    shift: -418,
  },
  'demo-anything': {
    size: 80,
    title: 'Your agent<br><b>films</b> the demo',
    text: 'It plays your app like a person, cuts the waits and moves the camera. MP4, GIF and poster.',
    picture: 'films/demo-anything.webp',
    shift: -70,
  },
}
