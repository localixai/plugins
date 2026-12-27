import { PLUGINS } from '@/entities/doc';
import { onSite } from '@/shared/config';
import { ChevronRight } from '@/shared/ui';

/** Every page, a branch a plugin: the rail beside the text. The branch of the page shown is open; the
 *  others, and all of them on the index, whose cards list the pages already, open on a press, with no
 *  script. */
export function Sidebar({ active }: { active?: string | undefined }) {
  return (
    <nav className="docs-nav" aria-label="Docs">
      {PLUGINS.map(({ name, pages }) => (
        <details key={name} open={pages.some((page) => page.slug === active)}>
          <summary>
            <ChevronRight />
            {name}
          </summary>
          <ul>
            {pages.map((page) => (
              <li key={page.slug}>
                <a href={onSite(page.route)} aria-current={page.slug === active ? 'page' : undefined}>
                  {page.title}
                </a>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </nav>
  );
}
