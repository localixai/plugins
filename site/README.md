# The docs' site

localix.ai/plugins/docs: the docs of every plugin as one site, with a menu, a search and each page as Markdown for
an assistant. The pages are not here: they are the `docs/` folder of each plugin, which reads the same on GitHub.
There is no landing: localix.ai/plugins and /plugins/&lt;name&gt; lead to the repository (`public/_redirects`).

```sh
cd site
npm install
npm run dev          # http://localhost:5173/plugins/docs
npm run check        # the layers, the types, the build, every link and anchor of the docs
```

## A page

`dispatch/settings` is the file `plugins/dispatch/docs/settings.md`, served at `/docs/dispatch/settings`; an
experiment's is under `experimental/`. To add one, write
the file and name it in `content/nav.ts`; the build refuses a file that is in neither its plugin's pages nor
`unlisted`, and makes the menu, the index, the search, the sitemap and `llms.txt` from the list.

- **Its shape:** a file named in lower-case words joined by hyphens, one `#` title, a paragraph after it (its
  description), sections `##` then `###` with no level skipped.
- **Its links are GitHub's:** another page by its file (`settings.md#variables`), a file of the repository by its path
  (`../bench/README.md`), a picture from the plugin's `assets/` (`../assets/how-it-works.gif`). The build turns each into an
  address here or on GitHub, and fails on one that leads nowhere.
- **A page that moves** keeps its old address by a line in `public/_redirects`. `/docs/<plugin>` opens
  `getting-started`, by the same file.

## What is where

| Path | |
| --- | --- |
| `content/` | `nav.ts` (the plugins and their pages), `site.ts` (the name, the bar, the footer, the statistics), `theme.css` (this site's own look) |
| `public/` | The icons, the fonts, `_redirects`, `robots.txt` |
| `src/` | The pages, by Feature-Sliced Design: `app`, `pages/docs`, `widgets` (the bar, the footer), `features/consent`, `entities/doc` (the Markdown, read and checked), `shared`. Rendered at build time; a browser gets one small script and no React |
| `scripts/` | `prerender.mjs` (writes the site), `lint.mjs` (the layers, the sizes, the colours), `sync.sh` (the template's updates), `block-font.py` (the font of the block characters) |

The pictures of link previews are the repository's `assets/social-dark.png`.

## The template

It was made from the llx-sitekit template and takes its updates by `npm run sync`: a patch of what changed since
`sitekit.synced` in `package.json`, without the parts this site does not have (`sitekit.without`: the landing, the kit
page and what only they use). It differs from the template in this: the docs lie outside the site's folder, one
folder a plugin (`src/entities/doc/content.ts`), and the menu, the index and the titles go by plugin.

## Publishing

A push to `main` that touches `site/`, a plugin's `docs/` or `assets/` runs `.github/workflows/site.yml`: the check,
then `dist/` to the Cloudflare Pages project `localix-plugins`, when the repository has the two secrets the workflow
names. localix.ai serves it under `/plugins`.
