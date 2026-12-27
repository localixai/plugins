# AGENTS.md

Instructions for an agent working on the docs' site. [README.md](README.md) says what it is and where things are;
the repository's rules are in its root `AGENTS.md`.

## Rules

- **The docs are not here.** A word of a page is changed in its plugin's `docs/` (H3); this folder only draws them.
- **Know whose file it is.** `content/`, `public/` and `README.md` are this site's. `src/`, `scripts/` and the
  configs come from the llx-sitekit template: change them only when the site needs it, since a file both sides
  changed is a conflict at the next `npm run sync`.
- **Feature-Sliced Design, strictly.** Layers: `app` → `pages` → `widgets` → `features` → `entities` → `shared`.
  Import only downward, never between slices of one layer, and only through a slice's `index.ts`. `npm run lint`
  checks it; never work around it.
- **Tokens only.** A colour, a font and the radius are custom properties of `src/shared/styles/global.css` and
  `syntax.css`; the lint refuses a hex colour in any other stylesheet. Styles are plain CSS beside the component,
  with class names that start with the component's own.
- **The pages stay static.** Nothing a browser loads may import `entities/doc`. A page gets only
  `src/app/entry-docs.ts`.
- **Never by hand:** the menu, the index, the search, the sitemap and `llms.txt` are made from `content/nav.ts` and
  the pages.
- **Accessible by construction.** Text at least 4.5:1 on its ground, everything pressable a link or a button with
  the one focus ring, targets at least 36 px, nothing moving under `prefers-reduced-motion`, no sideways scroll at
  390 px.
- **Google's tag** is named only in `src/shared/analytics/google-tag.ts`, and runs only after a visitor's yes.
- No file over 300 lines. Comments say why. English only.

## Before you say it is done

```sh
npm run check
```

A failure names the file and the rule; fix what it names, never the check. Then look at a page at a phone's width
(390 px) and a laptop's with `npm run dev`: the checks do not see the page.
