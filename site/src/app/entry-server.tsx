// What the build renders (scripts/prerender.mjs): every docs page as a whole document, the 404, and
// the files that list them.
import { renderToStaticMarkup } from 'react-dom/server';
import { PAGES } from '@/entities/doc';
import { DocsLayout } from '@/pages/docs';
import { DOCS, DOCS_NAV, SITE } from '@/shared/config';
import { head } from './head';

const HEAD = '<!--docs:head-->';
const BODY = '<!--docs:body-->';

/** Every route the build writes: the index, then each page. */
export const ROUTES = [DOCS, ...PAGES.map((page) => page.route)];

/** 404.html: the docs' template around the 404, kept out of search results. */
export function renderNotFound(template: string): string {
  const meta = [`<title>Page not found · ${SITE.name}</title>`, '<meta name="robots" content="noindex">'].join('\n  ');
  const body = renderToStaticMarkup(<DocsLayout missing />);
  return template.replace(HEAD, () => meta).replace(BODY, () => body);
}

/** A docs route as a whole document: `template` (docs.html, as built or as written) with the page's
 *  head and body in its two marks. Undefined for a route that is no page. A page's title names its
 *  plugin, so two plugins' "Limits" have titles of their own. */
export function renderPage(route: string, template: string): string | undefined {
  const page = PAGES.find((candidate) => candidate.route === route);
  if (!page && route !== DOCS) return undefined;
  for (const mark of [HEAD, BODY]) {
    if (!template.includes(mark)) throw new Error(`${mark} is missing from docs.html`);
  }
  const index = DOCS_NAV.index;
  const meta = page
    ? { title: `${page.title} · ${page.plugin} docs`, headline: page.title, description: page.description, route, markdown: `${route}.md` }
    : { title: index.title, headline: index.title, description: index.description, route };
  const body = renderToStaticMarkup(<DocsLayout page={page} />);
  // Replaced by functions: a `$&` in a page is text, not a pattern.
  return template.replace(HEAD, () => head(meta)).replace(BODY, () => body);
}

export { indexNowKey, llms, llmsFull, markdownPages, searchIndex, sitemap } from './files';
export { SEARCH_INDEX } from '@/pages/docs';
export { BASE } from '@/shared/config';
export { IMAGES, REPO_FILES } from '@/entities/doc';
