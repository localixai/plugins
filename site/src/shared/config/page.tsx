import { createContext, type ReactNode, useContext } from 'react';
import landing from '@content/landing';
import type { LandingContent, ProductPage } from './types';

/** The page being drawn: the site's own landing, or a product's page with its landing. Every
 *  widget of a landing reads its words from here, so one set of widgets draws them all. */
export type Page = { landing: LandingContent; product?: ProductPage };

const Current = createContext<Page>({ landing });

export function PageProvider({ page, children }: { page: Page; children: ReactNode }) {
  return <Current.Provider value={page}>{children}</Current.Provider>;
}

export const usePage = (): Page => useContext(Current);
