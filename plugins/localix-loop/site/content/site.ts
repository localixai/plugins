import type { SiteConfig } from '@/shared/config';

// What the site knows about itself: the product's name, where the site is to be published, the
// repository, how the plugin is installed.
const GITHUB = 'https://github.com/localixai/localix-loop';
const URL = 'https://loop.localix.ai';
const DESCRIPTION =
  'An agent loop for Claude Code where done means proven: the loop runs your tests itself after every change, keeps only what improves them, and checks hidden tests before it calls the work done.';

const site: SiteConfig = {
  name: 'localix-loop',
  // The family's pattern, "<Product>: <its line>".
  title: 'localix-loop: an agent loop for Claude Code where "done" means proven',
  description: DESCRIPTION,
  url: URL,
  github: GITHUB,
  // Both, one after the other: the marketplace, then the plugin from it.
  install: [['Claude Code', 'claude plugin marketplace add localixai/localix-loop\nclaude plugin install localix-loop@localix-loop']],
  image: {
    path: '/og.png',
    alt: 'localix-loop in a terminal: each iteration scored by the loop itself, kept when it beats the best, rolled back when it does not',
  },
  bar: {
    links: [
      { label: 'Docs', href: '/docs' },
      { label: 'Changelog', href: `${GITHUB}/blob/main/CHANGELOG.md` },
      { label: 'GitHub', href: GITHUB },
    ],
    action: { label: 'Install', href: '/#start' },
  },
  maker: { label: 'Localix Lab', href: 'https://localix.ai' },
  support: { label: 'Buy us a coffee', href: 'https://buymeacoffee.com/localix' },
  footer: {
    note: 'localix-loop is MIT-licensed.',
    links: [
      { label: 'Docs', href: '/docs' },
      { label: 'GitHub', href: GITHUB },
      { label: 'Changelog', href: `${GITHUB}/blob/main/CHANGELOG.md` },
    ],
  },
  // The landing's WebSite gets these: what it is, beyond a page about it.
  jsonLd: {
    mainEntity: {
      '@type': 'SoftwareApplication',
      '@id': `${URL}/#app`,
      name: 'localix-loop',
      applicationCategory: 'DeveloperApplication',
      applicationSubCategory: 'Claude Code plugin',
      operatingSystem: 'macOS, Linux',
      url: `${URL}/`,
      description: DESCRIPTION,
      image: `${URL}/og.png`,
      license: 'https://opensource.org/licenses/MIT',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      codeRepository: GITHUB,
      sameAs: [GITHUB],
      author: { '@type': 'Organization', name: 'Localix Lab', url: 'https://localix.ai' },
    },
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
