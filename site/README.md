# The site

localix.ai/plugins: the page of Localix Lab's Claude Code plugins, a page for each of them and
their docs, as a folder of the plugins' repository. It was made from the
llx-sitekit template and keeps the template's layout, so
[AGENTS.md](AGENTS.md) here holds for every change in this folder. The pages AGENTS.md points to
(`structure.md`, `writing-docs.md` and the rest) are the template's own docs, in its repository.

```sh
cd site
npm install
npm run dev          # http://localhost:5173
npm run check        # the layers, the types, the build, the docs' standard
```

## Pages

| Address | What it is | From |
| --- | --- | --- |
| `/` | The hub: what it is, the plugins as a row that runs sideways, how to start | `content/landing.ts`, the cards from `content/products/` |
| `/tokendoctor`, `/awake`, `/localix-loop` | A plugin's own landing: its claims, its docs' list, its releases | `content/products/<plugin>.ts` |
| `/docs/<plugin>/<page>` | A plugin's docs | `content/docs/<plugin>/`, listed in `content/docs/nav.ts` with the group's `product` |
| `/kit` | The UI kit, for the people who build the site | `src/pages/kit` |

A plugin's releases are read from `plugins/<plugin>/CHANGELOG.md` at the repository's root.

## What is whose

| Path | Owner | |
| --- | --- | --- |
| `content/` | the site | `site.ts` (the hub's name, address, install, structured data), `landing.ts` (the hub), `products/` (each plugin's page and card), `docs/` (the pages and `nav.ts`), `theme.css` |
| `public/` | the site | the icons, the link-preview pictures (`og.png`, `og-<plugin>.png`), the recordings (`films/`; demo-anything's is the plugin's own film of its `examples/notes`), awake's and test-anything's pictures, tokendoctor's dashboard and context chart, `llms.txt`, `robots.txt` |
| `scripts/RECORDING.md`, `record-tokendoctor.exp`, `polish-cast.py`, `demo.raw.cast` | the site | how tokendoctor's recording is made: a real session with real data, never a staged one |
| `scripts/localix-loop/` | the site | how localix-loop's recording is made |
| `scripts/og-cards.mjs`, `og.mjs` | the site | the link-preview pictures: the words of each, and `node scripts/og.mjs [plugin]` to draw them |
| `scripts/chart.mjs` | the site | tokendoctor's context chart, `public/context-chart.svg` and its copy in its docs' `assets/` |
| `src/`, the other `scripts/`, the configs | the template, changed | see below |

## What differs from a site cloned from the template

- **Several landings.** The template has one landing; here `src/shared/config/page.tsx` gives each
  widget the page being drawn (the hub's, or a plugin's from `content/products/`),
  `src/app/entry-server.tsx` and `scripts/prerender.mjs` write one HTML file per landing, and
  `src/app/entry-client.tsx` picks the page by its address. `head.ts` gives a plugin's page its own
  title, card and structured data.
- **The products row** (`src/widgets/products`) is localix.ai's, its cards a plugin's page.
- **Docs one folder deep**, `<plugin>/<page>` (`src/entities/doc/content.ts`); a page's title names
  its plugin's docs, so two plugins' "Limits" have titles of their own.
- **It has no repository of its own.** `content/site.ts` says so with `sourceDir: 'site'`.
- **The install box takes several commands**, one per line.
- **The link-preview pictures are 2400×1260**, and `image.width` and `image.height` say so.
- **Its workflow is the repository's**, `.github/workflows/site.yml`.
- **`npm run sync`** takes the template's changes since `sitekit.synced` in `package.json` as a
  patch. Where one meets the files above, it is merged by hand.

## Keep in step

- **The docs are each README's reference**, arranged to be read. A change of a command, a setting
  or a number in a plugin's README changes its page here too.
- **tokendoctor's numbers** are measured (its `bench/`): the slide's in `products/tokendoctor.ts`,
  `docs/tokendoctor/slide.md` and the plugin's README are one run's, and the six weeks' in the proof
  card, `docs/tokendoctor/proof.md` and `scripts/chart.mjs` say the same thing.

## Publishing

A push to `main` that touches `site/` or a plugin's changelog runs `site.yml`: the check, then
`dist/` to the Cloudflare Pages project `localix-plugins` (localix.ai/plugins; plugins.localix.ai redirects there), when the
repository has the two secrets the workflow names.
