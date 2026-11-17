# The site

loop.localix.ai (not published yet): the landing page and the docs of localix-loop, as a folder of
the plugin's repository. It was made from the [llx-sitekit](https://github.com/rsaryev/llx-sitekit)
template (its commit `49bf15a`, `sitekit.synced` in `package.json`) and keeps the template's
layout, so [AGENTS.md](AGENTS.md) here holds for every change in this folder.

```sh
cd site
npm install
npm run dev          # http://localhost:5173
npm run check        # the layers, the types, the build, the docs' standard
```

## What is whose

| Path | Owner | |
| --- | --- | --- |
| `content/` | the site | `site.ts` (name, address, install, structured data), `landing.ts` (the landing's words and its terminals), `docs/` (the pages and `nav.ts`), `theme.css` |
| `public/` | the site | the icons, the link-preview picture, the demo recording, `llms.txt`, `robots.txt` |
| `scripts/RECORDING.md`, `record-demo.exp`, `polish-cast.py` | the site | how the demo is recorded: a real session, never a staged one |
| `scripts/og-card.html`, `og.mjs` | the site | the link-preview picture, `public/og.png` |
| `src/`, the other `scripts/`, the configs | the template | change one only where the site cannot say it in `content/` |

## Keep in step

- **The docs are the README's reference**, arranged to be read. A change of a command, a field or
  a number in the plugin's README changes its page here too.
- **The numbers** come from `bench/results/` and the plugin's README: the Measured card in
  `landing.ts` and `docs/quality.md` say the same thing. Quality only: no minutes or dollars.
- **The terminals** show what localix-loop printed when it ran (the comment at the top of
  `landing.ts` says which run).

## Publishing

Not published yet. To publish: a Cloudflare Pages project, the DNS name, and a workflow at the
repository's root (`.github/workflows/site.yml`, as tokendoctor's) that runs `npm run check` in
`site/` and deploys `dist/`.
