import type { SiteConfig } from '@/shared/config';

// What the site knows about itself: the hub's name, where it is published, the repository, how
// the marketplace is added. Each plugin's own page is content/products/<plugin>.ts.
const GITHUB = 'https://github.com/localixai/plugins';
const URL = 'https://localix.ai/plugins';
const DESCRIPTION =
  'Localix Lab’s plugins for Claude Code in one marketplace: tokendoctor, dispatch, test-anything, demo-anything, localix-loop and awake. Add it once, then install the ones you want.';

const site: SiteConfig = {
  name: 'Localix Lab plugins',
  title: 'Localix Lab plugins: one marketplace for our Claude Code plugins',
  description: DESCRIPTION,
  url: URL,
  github: GITHUB,
  // The site is a folder of the plugins' repository.
  sourceDir: 'site',
  install: [['Claude Code', 'claude plugin marketplace add localixai/plugins']],
  image: {
    path: '/og.png',
    width: 2400,
    height: 1260,
    alt: 'Plugins for Claude Code: the localix-lab marketplace added and tokendoctor, awake and localix-loop installed from it in a terminal',
  },
  bar: {
    brand: { parent: { label: 'Localix', href: 'https://localix.ai' }, label: 'Plugins' },
    links: [
      { label: 'Plugins', href: '/#products' },
      { label: 'Docs', href: '/docs' },
      { label: 'GitHub', href: GITHUB },
    ],
    action: { label: 'Install', href: '/#start' },
  },
  maker: { label: 'Localix Lab', href: 'https://localix.ai' },
  support: { label: 'Buy us a coffee', href: 'https://buymeacoffee.com/localix' },
  footer: {
    note: 'Every plugin here is MIT-licensed and open source.',
    links: [
      { label: 'tokendoctor', href: '/tokendoctor' },
      { label: 'dispatch', href: '/dispatch' },
      { label: 'test-anything', href: '/test-anything' },
      { label: 'demo-anything', href: '/demo-anything' },
      { label: 'localix-loop', href: '/localix-loop' },
      { label: 'awake', href: '/awake' },
      { label: 'Docs', href: '/docs' },
      { label: 'GitHub', href: GITHUB },
    ],
    ecosystem: {
      label: 'Localix Lab',
      links: [
        { label: 'All projects', href: 'https://localix.ai' },
        { label: 'Code', href: 'https://localix.ai/code' },
        { label: 'CLI', href: 'https://localix.ai/cli' },
        { label: 'Twin', href: 'https://localix.ai/twin' },
        { label: 'Plugins', href: 'https://localix.ai/plugins' },
        { label: 'flowdown', href: 'https://localix.ai/flowdown' },
        { label: 'flowschema', href: 'https://localix.ai/flowschema' },
        { label: 'flowapi', href: 'https://localix.ai/flowapi' },
        { label: 'Grammar', href: 'https://localix.ai/grammar' },
        { label: 'Privacy', href: 'https://localix.ai/privacy' },
        { label: 'X', href: 'https://x.com/localixai' },
      ],
    },
  },
  // The landing's WebSite gets these: who makes it, in what language.
  jsonLd: {
    publisher: { '@type': 'Organization', name: 'Localix Lab', url: 'https://localix.ai' },
    inLanguage: 'en',
  },
  // Usage statistics: Google Analytics 4, only after a visitor's yes (the lab's one property).
  analytics: {
    ga4: 'G-Q8WCW7ZLDD',
    notice: 'We count visits with Google Analytics, only with your yes, to see which pages help.',
    privacy: 'https://localix.ai/privacy',
  },
  // IndexNow: the lab's one key, on every site (lab-seo indexnow announces their pages).
  indexnow: '11254c49281269eef603b4537b75fb4c',
  llms: `> ${DESCRIPTION}`,
};

export default site;
