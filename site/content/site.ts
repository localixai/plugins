import type { SiteConfig } from '@/shared/config';

// What the docs' site knows about itself: its name, where it is published, the repository. The
// plugins have no landing here: localix.ai/plugins and /plugins/<plugin> lead to the repository.
const GITHUB = 'https://github.com/localixai/plugins';

const site: SiteConfig = {
  name: 'Localix Lab plugins',
  url: 'https://localix.ai/plugins',
  github: GITHUB,
  // The repository's own picture, which the build copies (scripts/prerender.mjs).
  image: {
    path: '/og.png',
    width: 2400,
    height: 1260,
    alt: 'Plugins for Claude Code from Localix Lab: one line installs any of them',
  },
  bar: {
    parent: { label: 'Localix', href: 'https://localix.ai' },
    label: 'Plugins',
    action: { label: 'GitHub', href: GITHUB },
  },
  maker: { label: 'Localix Lab', href: 'https://localix.ai' },
  support: { label: 'Buy us a coffee', href: 'https://buymeacoffee.com/localix' },
  footer: {
    note: 'Every plugin here is MIT-licensed and open source.',
    links: [
      { label: 'Docs', href: '/docs' },
      { label: 'GitHub', href: GITHUB },
      { label: 'Issues', href: `${GITHUB}/issues/new/choose` },
    ],
    ecosystem: {
      label: 'Localix Lab',
      links: [
        { label: 'All projects', href: 'https://localix.ai' },
        { label: 'Code', href: 'https://localix.ai/code' },
        { label: 'CLI', href: 'https://localix.ai/cli' },
        { label: 'Twin', href: 'https://localix.ai/twin' },
        { label: 'flowdown', href: 'https://localix.ai/flowdown' },
        { label: 'flowschema', href: 'https://localix.ai/flowschema/docs' },
        { label: 'flowapi', href: 'https://localix.ai/flowapi/docs' },
        { label: 'Privacy', href: 'https://localix.ai/privacy' },
        { label: 'X', href: 'https://x.com/localixai' },
      ],
    },
  },
  // Usage statistics: Google Analytics 4, only after a visitor's yes (the lab's one property).
  analytics: {
    ga4: 'G-Q8WCW7ZLDD',
    notice: 'We count visits with Google Analytics, only with your yes, to see which pages help.',
    privacy: 'https://localix.ai/privacy',
  },
  // IndexNow: the lab's one key, on every site (lab-seo indexnow announces their pages).
  indexnow: '11254c49281269eef603b4537b75fb4c',
};

export default site;
