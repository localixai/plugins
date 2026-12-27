import { PLUGINS } from '@/entities/doc';
import { DOCS_NAV, onSite } from '@/shared/config';
import { ReadingBar } from './ReadingBar';

const INDEX = DOCS_NAV.index;

/** /docs: what the docs cover, each plugin with its pages as cards. */
export function DocsIndex() {
  return (
    <div className="docs-index">
      <ReadingBar />
      <header className="docs-head">
        <p className="docs-label">Documentation</p>
        <h1>{INDEX.title}</h1>
        <p className="docs-lede">{INDEX.description}</p>
      </header>
      {PLUGINS.map(({ name, blurb, pages }) => (
        <section key={name} className="docs-group" aria-labelledby={name}>
          <div>
            <h2 id={name}>{name}</h2>
            <p>{blurb}</p>
          </div>
          <ul className="docs-cards">
            {pages.map((page) => (
              <li key={page.slug}>
                <a href={onSite(page.route)}>
                  <span className="docs-card-title">{page.title}</span>
                  <span className="docs-card-text">{page.description}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
