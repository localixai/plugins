// What the landing shows of the repository's files, read as the site is built (vite.config.ts
// serves it to the pages as `virtual:site-data`).

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A changelog as releases, newest first: a `## 1.2.0` heading (a date after it, `- 2026-01-31`
 *  or in brackets, is read when there), its first paragraph, and how many entries it lists. */
export function releases(text) {
  return text
    .split(/^## /m)
    .slice(1)
    .flatMap((part) => {
      const [head = '', ...lines] = part.split('\n');
      const version = /^\[?v?(\d+\.\d+[\w.-]*)\]?/.exec(head)?.[1];
      if (!version) return [];
      const body = lines.join('\n');
      const summary =
        body
          .split(/\n\s*\n/)
          .map((block) => block.trim())
          .find((block) => block && !/^([-*#]|\*\*)/.test(block)) ?? '';
      return [
        {
          version,
          date: /\d{4}-\d{2}-\d{2}/.exec(head)?.[0] ?? '',
          summary: summary.replace(/[`*]/g, '').replace(/\s+/g, ' '),
          changes: (body.match(/^[-*] /gm) ?? []).length,
        },
      ];
    });
}

/** The markdown files under `dir`, at any depth, as paths relative to it. */
const markdown = (dir, under = '') =>
  readdirSync(join(dir, under), { withFileTypes: true }).flatMap((entry) => {
    const path = under ? `${under}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return markdown(dir, path);
    return entry.name.endsWith('.md') ? [path] : [];
  });

/** Under `root` (the site): each docs page's title (its first heading) by its path under
 *  content/docs without `.md`, each product's five latest releases from the changelog of its
 *  folder under the repository's plugins/, and the files read, for the dev server to watch. */
export function siteData(root) {
  const docs = join(root, 'content/docs');
  const plugins = join(root, '../plugins');
  const names = markdown(docs);
  const titles = {};
  for (const name of names) {
    titles[name.slice(0, -3)] = /^#\s+(.+)$/m.exec(readFileSync(join(docs, name), 'utf8'))?.[1]?.replace(/`/g, '').trim() ?? name;
  }
  const changelogs = existsSync(plugins)
    ? readdirSync(plugins)
        .map((id) => [id, join(plugins, id, 'CHANGELOG.md')])
        .filter(([, file]) => existsSync(file))
    : [];
  return {
    files: [...names.map((name) => join(docs, name)), ...changelogs.map(([, file]) => file)],
    titles,
    releases: Object.fromEntries(changelogs.map(([id, file]) => [id, releases(readFileSync(file, 'utf8')).slice(0, 5)])),
  };
}
