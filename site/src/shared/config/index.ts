// The site's content, typed: what content/ says, for every layer to read.
import docs from '@content/nav';
import site from '@content/site';

export type { DocsConfig, NavLink, SiteConfig } from './types';

export const SITE = site;
export const DOCS_NAV = docs;
/** A file of the repository on GitHub: `kind` is `blob` (read it) or `edit`. */
export function sourceUrl(kind: 'blob' | 'edit', path: string): string {
  return `${site.github}/${kind}/main/${path}`;
}
/** Where the docs live on the site. */
export const DOCS = '/docs';

/** The path the site is published under (`''` at root, `'/plugins'` under a path). */
export const BASE = new URL(SITE.url).pathname.replace(/\/+$/, '');

/** Prefix internal routes with the site's subpath. */
export function onSite(href: string): string {
  return href.startsWith('/') && !href.startsWith('//') ? `${BASE}${href}` : href;
}
