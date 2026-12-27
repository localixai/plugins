import { DOCS, SITE } from '@/shared/config';
import { escapeHtml } from '@/shared/lib/html';

export type Meta = {
  title: string;
  /** What the structured data calls the page. */
  headline: string;
  description: string;
  route: string;
  /** The page's markdown, for a reader that would rather have it (an assistant, a crawler). */
  markdown?: string;
};

const clean = (url: string) => url.replace(/\/+$/, '');

/** Whose the docs are: the maker, by the id its own site gives it, so the two are one to a crawler. */
const maker = SITE.maker && {
  '@type': 'Organization',
  '@id': `${clean(SITE.maker.href)}/#organization`,
  name: SITE.maker.label,
  url: SITE.maker.href,
};

/** The way to the page: the maker's site, the docs' index, the page. */
function breadcrumbs(route: string, headline: string, url: string): Record<string, unknown> {
  const steps = [
    ...(SITE.maker ? [{ name: SITE.maker.label, item: `${clean(SITE.maker.href)}/` }] : []),
    { name: `${SITE.name} docs`, item: `${SITE.url}${DOCS}` },
    ...(route === DOCS ? [] : [{ name: headline, item: url }]),
  ];
  return {
    '@type': 'BreadcrumbList',
    itemListElement: steps.map((step, index) => ({ '@type': 'ListItem', position: index + 1, ...step })),
  };
}

/** A page's own head: its title, description, canonical URL, link previews and what it is. */
export function head({ title, headline, description, route, markdown }: Meta): string {
  const url = `${SITE.url}${route}`;
  const { image } = SITE;
  const picture = `${SITE.url}${image.path}`;
  const [t, d, alt] = [escapeHtml(title), escapeHtml(description), escapeHtml(image.alt)];
  const page = {
    '@type': markdown ? 'TechArticle' : 'CollectionPage',
    headline,
    description,
    url,
    inLanguage: 'en',
    isPartOf: { '@type': 'WebSite', name: `${SITE.name} docs`, url: `${SITE.url}${DOCS}` },
    ...(maker && { publisher: maker }),
  };
  const data = { '@context': 'https://schema.org', '@graph': [page, breadcrumbs(route, headline, url)] };
  return [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}">`,
    `<link rel="canonical" href="${url}">`,
    ...(markdown ? [`<link rel="alternate" type="text/markdown" href="${SITE.url}${markdown}">`] : []),
    '<meta property="og:type" content="article">',
    `<meta property="og:site_name" content="${escapeHtml(SITE.name)}">`,
    '<meta property="og:locale" content="en_US">',
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:title" content="${t}">`,
    `<meta property="og:description" content="${d}">`,
    `<meta property="og:image" content="${picture}">`,
    '<meta property="og:image:type" content="image/png">',
    `<meta property="og:image:width" content="${image.width ?? 1200}">`,
    `<meta property="og:image:height" content="${image.height ?? 630}">`,
    `<meta property="og:image:alt" content="${alt}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${t}">`,
    `<meta name="twitter:description" content="${d}">`,
    `<meta name="twitter:image" content="${picture}">`,
    `<meta name="twitter:image:alt" content="${alt}">`,
    `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`,
  ].join('\n  ');
}
