// The site's content, typed: what content/ says, for every layer to read.
import docs from '@content/docs/nav';
import landing from '@content/landing';
import products from '@content/products';
import site from '@content/site';

export type { Block, Cell, Line, Tone } from '@/shared/ui';
export type { Card, DocsConfig, LandingContent, Media, NavLink, ProductPage, RelatedItem, SiteConfig } from './types';
export { PageProvider, usePage } from './page';
export type { Page } from './page';
import type { Page } from './page';
export { DOC_TITLES, RELEASES } from 'virtual:site-data';

export const SITE = site;
export const LANDING = landing;
export const DOCS_NAV = docs;
/** The products, each with its page, in the order of the landing's row. */
export const PRODUCTS = products;
/** The page at `route`: the landing at `/`, a product's at its route; undefined for any other. */
export function pageAt(route: string): Page | undefined {
  if (route === '/') return { landing };
  const product = products.find((one) => one.route === route);
  return product && { landing: product.landing, product };
}
/** A file of the site in the repository its sources are in: `kind` is GitHub's `blob` (read it)
 *  or `edit`, and `path` is under the site's root, which may be a folder of that repository. */
export function sourceUrl(kind: 'blob' | 'edit', path: string): string {
  const dir = site.sourceDir ? `${site.sourceDir.replace(/^\/+|\/+$/g, '')}/` : '';
  return `${site.source ?? site.github}/${kind}/main/${dir}${path}`;
}
/** Where the docs live on the site. */
export const DOCS = '/docs';

/** The path the site is published under (`''` at root, `'/plugins'` under a path). */
export const BASE = new URL(SITE.url).pathname.replace(/\/+$/, '');

/** Prefix internal routes with the site's subpath. */
export function onSite(href: string): string {
  return href.startsWith('/') && !href.startsWith('//') ? `${BASE}${href}` : href;
}
