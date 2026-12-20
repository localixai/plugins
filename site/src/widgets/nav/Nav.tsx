import type { ReactNode } from 'react';
import { DOCS, SITE, onSite, usePage } from '@/shared/config';
import { Action, Coffee } from '@/shared/ui';
import './Nav.css';

/** The bar over every page: `Localix / Plugins` (plus `/ <plugin>` on a plugin's page) on the
 *  left, the site's links and action on the right. */
export function Nav({ at = 'home', tools }: { at?: 'home' | 'docs' | 'elsewhere'; tools?: ReactNode }) {
  const { brand, links, action } = SITE.bar;
  const { support } = SITE;
  const { product } = usePage();
  return (
    <>
      <a className="skip" href="#main">
        Skip to the content
      </a>
      <header className={at === 'home' ? 'nav nav-over' : 'nav'}>
        <div className="nav-bar wrap">
          {brand && (
            <div className="nav-brand">
              {brand.parent && (
                <>
                  <a className="nav-parent" href={onSite(brand.parent.href)}>
                    {brand.parent.label}
                  </a>
                  <span className="nav-sep" aria-hidden="true">
                    /
                  </span>
                </>
              )}
              <a
                className={product ? 'nav-parent' : 'nav-current'}
                href={at === 'home' && !product ? '#top' : onSite('/')}
                aria-current={at === 'home' && !product ? 'page' : undefined}
              >
                {brand.label}
              </a>
              {product && (
                <>
                  <span className="nav-sep" aria-hidden="true">
                    /
                  </span>
                  <a className="nav-current" href="#top" aria-current="page">
                    {product.name}
                  </a>
                </>
              )}
            </div>
          )}
          <nav className="nav-links" aria-label="Site">
            {tools}
            {!brand && at !== 'home' && (
              <a className="label" href={onSite('/')}>
                Home
              </a>
            )}
            {links.map((link) => (
              <a key={link.href} className="label" href={onSite(link.href)} aria-current={at === 'docs' && link.href === DOCS ? 'page' : undefined}>
                {link.label}
              </a>
            ))}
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
