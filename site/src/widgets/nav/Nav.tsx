import type { ReactNode } from 'react';
import { DOCS, SITE, onSite } from '@/shared/config';
import { Action, Coffee } from '@/shared/ui';
import './Nav.css';

/** The bar over every page: `Localix / Plugins` on the left, which leads to the docs' index; the
 *  page's tools, the cup and the way to the repository on the right. */
export function Nav({ tools }: { tools?: ReactNode }) {
  const { parent, label, action } = SITE.bar;
  const { support } = SITE;
  return (
    <>
      <a className="skip" href="#main">
        Skip to the content
      </a>
      <header className="nav">
        <div className="nav-bar wrap">
          <div className="nav-brand">
            {parent && (
              <>
                <a className="nav-parent" href={onSite(parent.href)}>
                  {parent.label}
                </a>
                <span className="nav-sep" aria-hidden="true">
                  /
                </span>
              </>
            )}
            <a className="nav-current" href={onSite(DOCS)}>
              {label}
            </a>
          </div>
          <nav className="nav-links" aria-label="Site">
            {tools}
            {support && (
              <a className="nav-support" href={onSite(support.href)} aria-label={support.label} title={support.label}>
                <Coffee size={18} />
              </a>
            )}
            {action && (
              <Action href={onSite(action.href)} filled small>
                {action.label}
              </Action>
            )}
          </nav>
        </div>
      </header>
    </>
  );
}
