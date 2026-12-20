import { DOCS, DOCS_NAV, DOC_TITLES, onSite, usePage } from '@/shared/config';
import { SectionHead } from '@/shared/ui';
import './Roster.css';

const count = (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`;

/** The docs as an index: a column for each group of content/docs/nav.ts, a row for each of its
 *  pages, numbered; on a product's page, its own groups only. Drawn when the landing's content
 *  has `docs`. */
export function Roster() {
  const { landing, product } = usePage();
  const docs = landing.docs;
  const groups = DOCS_NAV.groups.filter((group) => !product || group.product === product.id);
  if (!docs || groups.length === 0) return null;
  const total = groups.reduce((sum, group) => sum + group.pages.length, 0);
  return (
    <section className="roster wrap" aria-labelledby="roster-title">
      <SectionHead
        id="roster-title"
        title={docs.title}
        aside={
          <a className="label" href={onSite(DOCS)}>
            {count(total)} →
          </a>
        }
      />
      <div className="roster-columns">
        {groups.map((group) => (
          <div key={group.title} className="reveal">
            <h3 className="label">{group.title}</h3>
            <ul>
              {group.pages.map((page, at) => (
                <li key={page}>
                  <a className="roster-row" href={onSite(`${DOCS}/${page}`)}>
                    <span className="roster-name">{DOC_TITLES[page] ?? page}</span>
                    <span className="roster-no" aria-hidden="true">
                      {String(at + 1).padStart(2, '0')}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
