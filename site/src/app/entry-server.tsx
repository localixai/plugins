import { StrictMode } from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { PAGES, SOLO_PAGES } from '@/entities/doc';
import { DocsLayout, SoloLayout } from '@/pages/docs';
import { KitPage } from '@/pages/kit';
import { LandingPage } from '@/pages/landing';
import { DOCS, DOCS_NAV, PRODUCTS, PageProvider, SITE, pageAt } from '@/shared/config';
import { head } from './head';

const HEAD = '<!--docs:head-->';
const BODY = '<!--docs:body-->';

/** The landings: the site's at `/`, then each product's page. */
export const LANDING_ROUTES = ['/', ...PRODUCTS.map((product) => product.route)];

/** The landing at `route` as HTML, for the build to put into its page (dist/index.html for `/`,
 *  dist/<product>.html for a product's). */
export function render(route = '/'): string {
  const page = pageAt(route);
  if (!page) throw new Error(`No landing at ${route}`);
  return renderToString(
    <StrictMode>
      <PageProvider page={page}>
        <LandingPage />
      </PageProvider>
    </StrictMode>,
  );
}

/** Every docs route the build writes: the index, then each page. */
export const DOCS_ROUTES = [DOCS, ...PAGES.map((page) => page.route)];
/** The pages of content/pages, each at the site's root. */
export const SOLO_ROUTES = SOLO_PAGES.map((page) => page.route);

/** 404.html: the docs' template around the 404, kept out of search results. */
export function renderNotFound(template: string): string {
  const meta = [`<title>Page not found · ${SITE.name}</title>`, '<meta name="robots" content="noindex">'].join('\n  ');
  const body = renderToStaticMarkup(<DocsLayout missing />);
  return template.replace(HEAD, () => meta).replace(BODY, () => body);
}

/** Where the UI kit is. It is for the people who build the site: kept out of search results and
 *  the sitemap. */
export const KIT = '/kit';

/** /kit as a whole document: `template` is kit.html. */
export function renderKit(template: string): string {
  const meta = [`<title>UI kit · ${SITE.name}</title>`, '<meta name="robots" content="noindex">'].join('\n  ');
  const body = renderToStaticMarkup(<KitPage />);
  return template.replace(HEAD, () => meta).replace(BODY, () => body);
}

/** Whose docs a page is part of, for its title: its group's product, else the site. Two products'
 *  pages of one name ("Limits") then have titles of their own. */
const owner = (group: string) => DOCS_NAV.groups.find((one) => one.title === group)?.product ?? SITE.name;

/** A docs route, or a page of content/pages, as a whole document: `template` (docs.html, as
 *  built or as written) with the page's head and body in its two marks. Undefined for a route that
 *  is no page. */
export function renderDocsPage(route: string, template: string): string | undefined {
  const solo = SOLO_PAGES.find((candidate) => candidate.route === route);
  if (solo) {
    const meta = { title: `${solo.title} · ${SITE.name}`, headline: solo.title, description: solo.description, route };
    const body = renderToStaticMarkup(<SoloLayout page={solo} />);
    return template.replace(HEAD, () => head({ ...meta, kind: 'article' })).replace(BODY, () => body);
  }
  const page = PAGES.find((candidate) => candidate.route === route);
  if (!page && route !== DOCS) return undefined;
  for (const mark of [HEAD, BODY]) {
    if (!template.includes(mark)) throw new Error(`${mark} is missing from docs.html`);
  }
  const index = DOCS_NAV.index;
  const meta = page
    ? { title: `${page.title} · ${owner(page.group)} docs`, headline: page.title, description: page.description, route, markdown: `${route}.md` }
    : { title: index.title, headline: index.title, description: index.description, route };
  const body = renderToStaticMarkup(<DocsLayout page={page} />);
  // Replaced by functions: a `$&` in a page is text, not a pattern.
  return template.replace(HEAD, () => head({ ...meta, kind: 'article' })).replace(BODY, () => body);
}

export { landingHead } from './head';
export { indexNowKey, llmsDocs, llmsFull, llmsMaker, markdownPages, searchIndex, sitemap } from './files';
export { SEARCH_INDEX } from '@/pages/docs';
export { BASE } from '@/shared/config';
export { IMAGES, REPO_FILES } from '@/entities/doc';
