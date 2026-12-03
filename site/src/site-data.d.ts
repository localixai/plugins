// What the build reads from the repository's files for the landing (vite.config.ts, `data`).
declare module 'virtual:site-data' {
  /** Each docs page's title by its path under content/docs without `.md` (`tokendoctor/slide`). */
  export const DOC_TITLES: Record<string, string>;
  /** Each product's latest releases, by its id (its folder under plugins/), newest first. `date` is
   *  '' when the heading has none. */
  export const RELEASES: Record<string, { version: string; date: string; summary: string; changes: number }[]>;
}
