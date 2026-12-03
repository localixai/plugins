import type { LandingContent } from '@/shared/config';

// The hub's landing: what it is, the plugins as a row (their cards are content/products), and how
// to start. Each plugin's own page carries its proof and its docs.
const landing: LandingContent = {
  hero: {
    title: { before: 'Plugins for', chip: 'Claude Code', rest: 'from Localix Lab' },
    lede: 'Spend less on the same work, keep the computer awake while the agent runs, and call a change done only when it is checked. Add the marketplace once, then install the plugins you want.',
    under: 'Then `claude plugin install <name>@localix-lab`. Free and MIT-licensed.',
  },
  products: { title: 'The plugins', aside: 'Each one on its own page' },
  closing: {
    title: 'Start in a minute',
    aside: 'Free · MIT license',
    steps: [
      { title: 'Add the marketplace', text: '`claude plugin marketplace add localixai/plugins` in a terminal.' },
      { title: 'Install a plugin', text: '`claude plugin install tokendoctor@localix-lab`, or `awake`, or `localix-loop`, then restart Claude Code.' },
      { title: 'Keep them current', text: '`claude plugin marketplace update localix-lab` brings every plugin’s new version.' },
    ],
    links: [
      { label: 'Read the docs', href: '/docs' },
      { label: 'Source on GitHub', href: 'https://github.com/localixai/plugins' },
    ],
  },
};

export default landing;
