import { SITE, pageAt, type SiteConfig } from '@/shared/config';
import { escapeHtml } from '@/shared/lib/html';

export type Meta = {
  title: string;
  /** What the structured data calls the page. */
  headline: string;
  description: string;
  route: string;
  /** The landing is a website; a docs page, an article. */
  kind: 'website' | 'article';
  /** A docs page's markdown, for a reader that would rather have it (an assistant, a crawler). */
  markdown?: string;
  /** Its link preview's card, when it is not the site's. */
  image?: SiteConfig['image'];
  /** Its structured data, when it is not the site's own or an article's. */
  data?: Record<string, unknown>;
};

/** A page's own head: its title, description, canonical URL, link previews and what it is. */
export function head({ title, headline, description, route, kind, markdown, image = SITE.image, data: own }: Meta): string {
  const url = `${SITE.url}${route}`;
  const picture = `${SITE.url}${image.path}`;
  const pictureType = /\.jpe?g$/i.test(image.path) ? 'image/jpeg' : 'image/png';
  const [t, d, alt] = [escapeHtml(title), escapeHtml(description), escapeHtml(image.alt)];
  const data = own
    ? { '@context': 'https://schema.org', ...own }
    : kind === 'website'
      ? { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE.name, description, url, ...SITE.jsonLd }
      : {
          '@context': 'https://schema.org',
          '@type': 'TechArticle',
          headline,
          description,
          url,
          isPartOf: { '@type': 'WebSite', name: SITE.name, url: `${SITE.url}/` },
        };
  return [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}">`,
    `<link rel="canonical" href="${url}">`,
    ...(markdown ? [`<link rel="alternate" type="text/markdown" href="${SITE.url}${markdown}">`] : []),
    `<meta property="og:type" content="${kind}">`,
    `<meta property="og:site_name" content="${escapeHtml(SITE.name)}">`,
    '<meta property="og:locale" content="en_US">',
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:title" content="${t}">`,
    `<meta property="og:description" content="${d}">`,
    `<meta property="og:image" content="${picture}">`,
    `<meta property="og:image:type" content="${pictureType}">`,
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

/** A landing's head: the site's at `/`, a product's at its route (a page of the site about one
 *  product, its structured data that product). */
export function landingHead(route = '/'): string {
  const product = pageAt(route)?.product;
  if (!product) return head({ title: SITE.title, headline: SITE.title, description: SITE.description, route: '/', kind: 'website' });
  const { title, description, image, jsonLd } = product;
  const url = `${SITE.url}${route}`;
  const data = {
    '@type': 'WebPage',
    name: title,
    description,
    url,
    isPartOf: { '@type': 'WebSite', name: SITE.name, url: `${SITE.url}/` },
    ...(jsonLd && { mainEntity: jsonLd }),
  };
  return head({ title, headline: title, description, route, kind: 'website', image: image ?? SITE.image, data });
}
