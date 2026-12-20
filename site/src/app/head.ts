import { DOCS, SITE, pageAt, type SiteConfig } from '@/shared/config';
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

const clean = (url: string) => url.replace(/\/+$/, '');

function imageType(path: string): string {
  if (/\.jpe?g$/i.test(path)) return 'image/jpeg';
  if (/\.webp$/i.test(path)) return 'image/webp';
  return 'image/png';
}

function attachOrgId(value: unknown, makerUrl: string, orgId: string): unknown {
  if (Array.isArray(value)) return value.map((item) => attachOrgId(item, makerUrl, orgId));
  if (!value || typeof value !== 'object') return value;
  const node = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(node)) out[key] = attachOrgId(item, makerUrl, orgId);
  if (out['@type'] === 'Organization' && typeof out.url === 'string' && clean(out.url) === makerUrl && !out['@id']) {
    out['@id'] = orgId;
  }
  return out;
}

function breadcrumbs(route: string, headline: string, url: string): Record<string, unknown> | undefined {
  const items: Array<{ name: string; item: string }> = [];
  if (SITE.maker) items.push({ name: SITE.maker.label, item: `${clean(SITE.maker.href)}/` });
  items.push({ name: SITE.name, item: `${SITE.url}/` });
  if (route === DOCS) {
    items.push({ name: 'Docs', item: `${SITE.url}${DOCS}` });
  } else if (route.startsWith(`${DOCS}/`)) {
    items.push({ name: 'Docs', item: `${SITE.url}${DOCS}` });
    items.push({ name: headline, item: url });
  } else if (route !== '/') {
    const product = pageAt(route)?.product;
    items.push({ name: product?.name ?? headline, item: url });
  }
  if (items.length < 2) return undefined;
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((entry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: entry.name,
      item: entry.item,
    })),
  };
}

/** A page's own head: its title, description, canonical URL, link previews and what it is. */
export function head({ title, headline, description, route, kind, markdown, image = SITE.image, data: own }: Meta): string {
  const url = `${SITE.url}${route}`;
  const picture = `${SITE.url}${image.path}`;
  const [t, d, alt] = [escapeHtml(title), escapeHtml(description), escapeHtml(image.alt)];
  const makerUrl = SITE.maker ? clean(SITE.maker.href) : undefined;
  const orgId = makerUrl ? `${makerUrl}/#organization` : undefined;
  const orgRef = SITE.maker && orgId ? { '@type': 'Organization', '@id': orgId, name: SITE.maker.label, url: SITE.maker.href } : undefined;
  const raw = own
    ? own
    : kind === 'website'
      ? { '@type': 'WebSite', '@id': `${SITE.url}/#website`, name: SITE.name, description, url, ...SITE.jsonLd }
      : {
          '@type': markdown ? 'TechArticle' : 'WebPage',
          headline,
          description,
          url,
          isPartOf: { '@type': 'WebSite', name: SITE.name, url: `${SITE.url}/` },
          ...(orgRef ? { publisher: orgRef } : {}),
        };
  const enriched = (makerUrl && orgId ? attachOrgId(raw, makerUrl, orgId) : raw) as Record<string, unknown>;
  if (orgRef && !enriched.publisher && !enriched.author) enriched.publisher = orgRef;
  const trail = breadcrumbs(route, headline, url);
  const data = trail ? { '@context': 'https://schema.org', '@graph': [enriched, trail] } : { '@context': 'https://schema.org', ...enriched };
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
    `<meta property="og:image:type" content="${imageType(image.path)}">`,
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

/** A landing's head: the site's at `/`, a product's at its route. */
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
