import type { DocsConfig } from '@/shared/config';

// The docs' table of contents. Every markdown file under content/docs is a page listed here, in
// a group, or is named under `unlisted` with why: a file in neither fails the build. The pages
// are the README's reference, arranged to be read: keep the two saying the same.
const docs: DocsConfig = {
  index: {
    title: 'localix-loop docs',
    description:
      'Install localix-loop, give it a goal, and get a done that is proven: checked by the loop with tests the agent cannot edit.',
  },
  groups: [
    {
      title: 'Start',
      blurb: 'Install it, and start a loop.',
      pages: ['getting-started', 'definition'],
    },
    {
      title: 'Inside',
      blurb: 'The judge, the guard, the examiner, the hidden checks.',
      pages: ['how-it-works', 'commands'],
    },
    {
      title: 'Measured',
      blurb: 'Quality, not minutes: what reaches you, and what it does not do.',
      pages: ['quality', 'limits'],
    },
  ],
  unlisted: {},
};

export default docs;
