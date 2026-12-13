import type { DocsConfig } from '@/shared/config';

// The docs' table of contents. Every markdown file under content/docs is a page listed here, in
// a group, or is named under `unlisted` with why: a file in neither fails the build. Each plugin's
// docs are its folder (/docs/<plugin>/<page>), its groups marked with its id, so its own page
// lists them; they are its README's reference, arranged to be read: keep the two saying the same.
const docs: DocsConfig = {
  index: {
    title: 'Localix Lab plugins docs',
    description:
      'Install the plugins from the localix-lab marketplace, then everything about each: tokendoctor, awake, localix-loop and dispatch.',
  },
  groups: [
    {
      title: 'tokendoctor: Start',
      blurb: 'Install it, and see your own number first.',
      pages: ['tokendoctor/getting-started', 'tokendoctor/sessions'],
      product: 'tokendoctor',
    },
    {
      title: 'tokendoctor: Fix',
      blurb: 'The checks, the settings, the slide, the cache keepalive, and the way back.',
      pages: ['tokendoctor/audit', 'tokendoctor/settings', 'tokendoctor/slide', 'tokendoctor/keepalive', 'tokendoctor/undo'],
      product: 'tokendoctor',
    },
    {
      title: 'tokendoctor: Reference',
      blurb: 'Every command, the measurements, and what it does not do.',
      pages: ['tokendoctor/commands', 'tokendoctor/proof', 'tokendoctor/limits'],
      product: 'tokendoctor',
    },
    {
      title: 'awake',
      blurb: 'Install it, see what it holds, and what it does not.',
      pages: ['awake/getting-started', 'awake/settings', 'awake/limits'],
      product: 'awake',
    },
    {
      title: 'localix-loop: Start',
      blurb: 'Install it, and start a loop.',
      pages: ['localix-loop/getting-started', 'localix-loop/definition'],
      product: 'localix-loop',
    },
    {
      title: 'localix-loop: Inside',
      blurb: 'The judge, the guard, the examiner, the hidden checks.',
      pages: ['localix-loop/how-it-works', 'localix-loop/commands'],
      product: 'localix-loop',
    },
    {
      title: 'localix-loop: Measured',
      blurb: 'Quality, not minutes: what reaches you, and what it does not do.',
      pages: ['localix-loop/quality', 'localix-loop/limits'],
      product: 'localix-loop',
    },
    {
      title: 'dispatch',
      blurb: 'Install it, how Claude finds the agent that knows the work, and the settings.',
      pages: ['dispatch/getting-started', 'dispatch/how-it-finds', 'dispatch/settings'],
      product: 'dispatch',
    },
  ],
  unlisted: {},
};

export default docs;
