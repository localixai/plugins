// Writes each docs page as a whole HTML file (/docs/dispatch/settings is dist/docs/dispatch/settings.html,
// which Cloudflare Pages serves at that URL with no redirect), its Markdown beside it, the pictures
// it shows, and the files that list the pages. Runs after `vite build` and `vite build --ssr`, then
// removes the server bundle.
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const server = fileURLToPath(new URL('../dist-ssr/', import.meta.url));
const repo = fileURLToPath(new URL('../../', import.meta.url));

// Importing the bundle reads the docs' markdown, and fails on a link to a page or a heading that
// does not exist.
const ssr = await import(new URL('entry-server.js', `file://${server}`).href);
const missing = [...ssr.REPO_FILES, ...ssr.IMAGES.values()].filter((path) => !existsSync(repo + path));
if (missing.length > 0) {
  throw new Error(`The docs link to files the repository does not have:\n  ${missing.join('\n  ')}`);
}
const write = async (file, text) => {
  await mkdir(dirname(dist + file), { recursive: true });
  await writeFile(dist + file, text);
};
const copy = async (from, to) => {
  await mkdir(dirname(dist + to), { recursive: true });
  await cp(repo + from, dist + to);
};

const template = await readFile(`${dist}docs.html`, 'utf8');
for (const route of ssr.ROUTES) await write(`${route.slice(1)}.html`, ssr.renderPage(route, template));
// Any URL the site does not have: Pages serves 404.html with a 404 status.
await write('404.html', ssr.renderNotFound(template));
for (const { file, text } of ssr.markdownPages()) await write(file, text);
for (const [address, file] of ssr.IMAGES) await copy(file, address.slice(1));
// Every link preview's picture is the repository's own.
await copy('assets/social-dark.png', 'og.png');

await write(ssr.SEARCH_INDEX.slice(1), ssr.searchIndex());
await write('sitemap.xml', ssr.sitemap());
await write('llms.txt', ssr.llms());
await write('llms-full.txt', ssr.llmsFull());
const indexNow = ssr.indexNowKey();
if (indexNow) await write(indexNow.file, indexNow.text);
// The build's assets are named by their content's hash, so a browser keeps them for good; the
// fonts and the favicon keep their names, so they are kept a week. Everything else Pages
// revalidates on each visit, its default.
await write(
  '_headers',
  [
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '/fonts/*',
    '  Cache-Control: public, max-age=604800',
    '/favicon.png',
    '  Cache-Control: public, max-age=604800',
    // A page's markdown is for assistants: read as text, and kept out of search results, where its
    // HTML page is the one to find.
    '/docs/*.md',
    '  Content-Type: text/markdown; charset=utf-8',
    '  X-Robots-Tag: noindex',
    '',
  ].join('\n'),
);

await rm(server, { recursive: true, force: true });
console.log(`prerendered ${ssr.ROUTES.length} docs pages`);
