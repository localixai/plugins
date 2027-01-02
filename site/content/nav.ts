import type { DocsConfig } from '@/shared/config';

// The docs' table of contents: each plugin with its pages, in the order they are read. A page is a
// Markdown file of the plugin's own folder (`settings` of dispatch is plugins/dispatch/docs/settings.md).
// Every file there is a page listed here, or is named under `unlisted` with why: a file in neither
// fails the build.
const docs: DocsConfig = {
  index: {
    title: 'Localix Lab plugins docs',
    description: 'How to install each of our Claude Code plugins, every command and setting, and what each does not do.',
  },
  plugins: [
    {
      name: 'tokendoctor',
      blurb: 'See where your tokens go, change only what your sessions show pays, and put any of it back.',
      pages: ['getting-started', 'sessions', 'audit', 'settings', 'slide', 'keepalive', 'undo', 'commands', 'proof', 'limits'],
    },
    {
      name: 'dispatch',
      blurb: 'Send each task to the agent that already did the work.',
      pages: ['getting-started', 'how-it-finds', 'settings'],
    },
    {
      name: 'test-anything',
      blurb: 'Have your agent test an app, on every system and on many screens.',
      pages: ['getting-started', 'systems', 'device-matrix'],
    },
    {
      name: 'localix-loop',
      blurb: 'Experimental. Let an agent work until the tests prove it is done.',
      pages: ['getting-started', 'definition', 'how-it-works', 'commands', 'quality', 'limits'],
    },
    {
      name: 'rethink-anything',
      blurb: 'Experimental. Find what limits a system and what others have tried, and let a judge decide which redesign is better.',
      pages: ['getting-started', 'definition', 'how-it-judges'],
    },
    {
      name: 'demo-anything',
      blurb: 'Experimental. Have your agent film a demo of your app.',
      pages: ['getting-started', 'scenario'],
    },
    {
      name: 'explain-anything',
      blurb: 'Experimental. Show how something works, as a page you can play, on a desktop and a phone.',
      pages: ['getting-started', 'story'],
    },
    {
      name: 'computer-use',
      blurb: 'Experimental. Have your agent work the apps of your Mac, and answer its questions in a window of your own.',
      pages: ['getting-started', 'programs', 'questions'],
    },
  ],
  unlisted: {},
};

export default docs;
