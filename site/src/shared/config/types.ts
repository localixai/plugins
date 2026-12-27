/** A link by its words. `href` is a route of this site (`/docs`) or an address. */
export type NavLink = { label: string; href: string };

/** What the whole site knows about itself: content/site.ts. */
export type SiteConfig = {
  /** Its name: the 404's title, the structured data. */
  name: string;
  /** Where the site is published, with no trailing slash: canonical URLs, the sitemap. */
  url: string;
  /** The repository, where the docs' Markdown is too: "Edit on GitHub", links to its files. */
  github: string;
  /** The card every link preview shows: a PNG or a JPEG of 1200×630, or of the size given here
   *  when it is drawn larger (twice that, for a dense screen). */
  image: { path: string; alt: string; width?: number; height?: number };
  /** The bar over every page: whose site it is, its own name, which leads to the docs' index, and
   *  the one action, a filled pill. */
  bar: { parent?: NavLink; label: string; action?: NavLink };
  /** Under every page: one line, links, and an optional ecosystem strip. */
  footer: { note: string; links: NavLink[]; ecosystem?: { label?: string; links: NavLink[] } };
  /** Who makes the product, and the page of everything they make: signed first in the footer,
   *  before its line, and the way there from every page. */
  maker?: NavLink;
  /** Where a visitor can pay toward the work, a tip page: a cup in the bar, beside its action, and
   *  the last of the footer's links. `label` is what the footer reads and what a screen reader is
   *  told of the cup. */
  support?: NavLink;
  /** Usage statistics: Google Analytics 4, loaded only after a visitor's yes on a small card.
   *  `ga4` is the web stream's measurement id (`G-…`), `notice` the card's one sentence,
   *  `privacy` the page that says what is collected, `linker` the other domains whose sites share
   *  the measurement id, so a visitor going between them stays one visitor. Without it the site has
   *  no card, no footer link and no tag. */
  analytics?: { ga4: string; notice: string; privacy?: string; linker?: string[] };
  /** An IndexNow key (8 to 128 letters, digits and dashes): the build serves it at /<key>.txt, so
   *  the site's pages can be announced to Bing, Yandex and the other IndexNow engines the moment
   *  they change. */
  indexnow?: string;
};

/** The docs' one table of contents: content/nav.ts. The page `settings` of the plugin `dispatch` is the
 *  file plugins/dispatch/docs/settings.md, reached at /docs/dispatch/settings; its title is its first
 *  heading and its description its first paragraph. */
export type DocsConfig = {
  /** The index at /docs. */
  index: { title: string; description: string };
  /** The plugins in the menu's order, each with one line about it and its pages. */
  plugins: { name: string; blurb: string; pages: string[] }[];
  /** Markdown in a plugin's docs/ that is no page (`<plugin>/<name>`), and why: any other file
   *  there must be a page of the plugin, so a new doc is never left off the site unnoticed. */
  unlisted: Record<string, string>;
};
