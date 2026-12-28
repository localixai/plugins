// Reads a story file into a plain model. The format is lines a person could have written on paper:
//
//   title Why a long chat costs more
//   plan                        a floor plan, the back row first; a name over several cells spans them, . is empty
//     .    board
//     chat model
//   things                      id: kind and its options | Name. What it does.
//     model: chip "model" | The model. It starts from nothing each time.
//   step Read | To answer, the model reads the whole stack.      the lines under it are what happens, in order;
//     scan chat                                                  a line that starts with + happens with the one above
//     + send chat -> model x4

const HEADS = ['title', 'intro', 'hook', 'mark', 'bends', 'fact', 'source', 'quote', 'slider', 'turn', 'links'];

export function words(line) {
  return [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => (m[1] !== undefined ? { quoted: m[1] } : m[2]));
}

export function readStory(text) {
  const story = { plans: {}, things: [], steps: [], problems: [] };
  let block = null;
  text.split(/\r?\n/).forEach((raw, n) => {
    const line = raw.replace(/\s+$/, '');
    const at = `line ${n + 1}`;
    if (!line.trim() || line.trim().startsWith('#')) return;
    if (!/^\s/.test(line)) {
      const [head, ...rest] = line.split(/\s+/);
      const said = line.slice(head.length).trim();
      block = null;
      if (HEADS.includes(head)) story[head] = said;
      else if (head === 'plan') block = { kind: 'plan', rows: (story.plans[said || ''] = []) };
      else if (head === 'things') block = { kind: 'things' };
      else if (head === 'step') {
        const [first, caption = '', close = ''] = said.split('|').map((s) => s.trim());
        const time = first.match(/\s(\d+(?:\.\d+)?)s$/);
        const step = { name: time ? first.slice(0, time.index) : first, time: time && Number(time[1]), caption, close, acts: [], at };
        story.steps.push(step);
        block = { kind: 'step', step };
      } else story.problems.push(`${at}: "${head}" is no heading; there are ${HEADS.join(', ')}, plan, things and step (${rest.length ? 'an indented line belongs to the block above it' : 'indent it?'})`);
      return;
    }
    const said = line.trim();
    if (!block) story.problems.push(`${at}: an indented line with no block above it`);
    else if (block.kind === 'plan') block.rows.push(said.split(/\s+/));
    else if (block.kind === 'things') {
      const m = said.match(/^([a-z][\w-]*):\s*([^|]*?)\s*(?:\|\s*(.*))?$/);
      if (!m) return void story.problems.push(`${at}: write "id: kind options | Name. What it does."`);
      const [kind, ...options] = words(m[2]);
      const label = (m[3] || '').match(/^(.*?[^.])(?:\.\s+(.+))?$/);
      story.things.push({ id: m[1], kind, options, name: label?.[1].replace(/\.$/, '') || '', text: label?.[2] || '', at });
    } else {
      const together = said.startsWith('+');
      const [verb, ...rest] = words(together ? said.slice(1).trim() : said);
      block.step.acts.push({ verb, words: rest, together, at });
    }
  });
  return story;
}
