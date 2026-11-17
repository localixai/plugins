import type { DocsConfig } from '@/shared/config';

// The docs' table of contents. Every markdown file under content/docs is a page listed here, in
// a group, or is named under `unlisted` with why: a file in neither fails the build. The pages
// are the README's reference, arranged to be read: keep the two saying the same.
const docs: DocsConfig = {
  index: {
    title: 'localix-loop docs',
    description:
      'Install localix-loop, define a goal and a scorekeeper, and let the loop keep only what improves the score.',
  },
  groups: [
    {
      title: 'Start',
      blurb: 'Install it, and start a loop.',
      pages: ['getting-started', 'definition'],
    },
    {
      title: 'Inside',
      blurb: 'The judge, the guard, the hidden checks, the designs in parallel.',
      pages: ['how-it-works', 'commands'],
    },
    {
      title: 'Measured',
      blurb: 'Four ways on the same tasks, and what it does not do.',
      pages: ['bench', 'limits'],
    },
  ],
  unlisted: {},
};

export default docs;
