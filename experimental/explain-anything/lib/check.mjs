// What can be said of a story before it is drawn: the words, their length, and where a figure comes from.

const count = (t) => t.trim().split(/\s+/).filter(Boolean).length;
const LIMITS = { title: 8, intro: 36, hook: 12, bends: 30 };

// What a verb can be done to: a verb that would change nothing is a mistake of the story, not a quiet nothing.
const shows = (...names) => (t) => names.some((n) => t.kind === n || (t.kind === 'screen' && t.options.includes(n)));
const stack = [(t) => t.sheets, 'a stack; a row or a pile takes put and take'];
const holder = [(t) => t.slots, 'a row or a pile; a stack takes add'];
const TAKES = {
  add: stack, scan: stack, squash: stack, put: holder, take: holder,
  type: [shows('terminal'), 'a terminal'], click: [shows('app'), 'a screen app'], play: [shows('code'), 'a screen code'],
  match: [shows('equal'), 'a screen equal'], differ: [shows('equal'), 'a screen equal'], bars: [shows('bars'), 'a screen bars'],
  fill: [(t) => t.level !== undefined || shows('meter')(t), 'a tank or a screen meter'], wait: [shows('clock'), 'a screen clock'],
  load: [shows('app', 'phone'), 'a phone or a screen app'], race: [shows('track'), 'a track, named second'],
  open: [(t) => t.parts.some((p) => p.out), 'a cabinet or a gate'], close: [(t) => t.parts.some((p) => p.out), 'a cabinet or a gate'],
};
export function checkVerb(verb, things) {
  if (!TAKES[verb] || !things.length) return null;
  const on = ['put', 'race'].includes(verb) ? things.slice(-1) : verb === 'take' ? things.slice(0, 1) : things;
  return on.every(TAKES[verb][0]) ? null : `"${verb}" is for ${TAKES[verb][1]}`;
}

export function checkStory(s) {
  const wrong = [];
  const need = (ok, message) => ok || wrong.push(message);
  for (const [k, most] of Object.entries(LIMITS)) {
    if (!s[k]) wrong.push(`${k}: missing${k === 'bends' ? '; say what the drawing leaves out or makes simpler' : ''}`);
    else need(count(s[k]) <= most, `${k}: ${count(s[k])} words, at most ${most}`);
  }
  if (s.fact) {
    need(/^.+?[.?!]\s+\S/.test(s.fact), 'fact: write "A short title. The fact itself."');
    need(count(s.fact) <= 40, `fact: ${count(s.fact)} words, at most 40`);
    need(s.source && s.quote, 'fact: needs "source Its name https://…" and "quote" with that page\'s own words; without them leave the fact out');
    need(!s.source || /https:\/\/\S+/.test(s.source), 'source: a full https address');
  }
  const told = s.things.filter((t) => t.text);
  need(told.length >= 3 && told.length <= 9, `things: ${told.length} with a text, 3 to 9 fit on a page`);
  for (const t of s.things) if (t.text) need(count(`${t.name} ${t.text}`) <= 17, `${t.at}: ${count(`${t.name} ${t.text}`)} words beside "${t.id}", at most 17`);
  need(s.steps.length >= 3 && s.steps.length <= 6, `steps: ${s.steps.length}, 3 to 6 tell a story`);
  for (const st of s.steps) {
    need(st.name && count(st.name) <= 2, `${st.at}: a step's name is one or two words`);
    need(st.caption && count(st.caption) <= 15, `${st.at}: a step needs one sentence of at most 15 words after |`);
  }
  // A figure a reader sees stands in the quote. A picture shows shapes, not measures.
  const seen = [['title', s.title], ['intro', s.intro], ['hook', s.hook], ['fact', s.fact], ...s.things.map((t) => [t.at, `${t.name} ${t.text}`]), ...s.steps.map((t) => [t.at, `${t.caption} ${t.close}`])];
  for (const [at, text] of seen) {
    for (const [figure] of (text || '').matchAll(/\d[\d.,]*\s?(?:%|×|x\b|times\b|K\b|ms\b|[MGT]B\b|seconds?\b|minutes?\b)/g)) {
      need(s.quote?.includes(figure), `${at}: "${figure}" stands in no quote; say it in words, or make it the fact with its source`);
    }
  }
  return wrong;
}
