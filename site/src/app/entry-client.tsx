import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { startConsent } from '@/features/consent';
import { LandingPage } from '@/pages/landing';
import { BASE, PageProvider, pageAt } from '@/shared/config';
import '@/shared/styles/global.css';
import '@/features/consent/Consent.css';
// The site's own tokens, last: they win over the template's.
import '@content/theme.css';

const container = document.getElementById('root');
if (!container) throw new Error('#root is missing from index.html');

// The page this is: the landing, or a product's, by the address it was served at.
const raw = location.pathname.replace(/\.html$/, '').replace(/(.)\/$/, '$1');
const route = BASE && (raw === BASE || raw.startsWith(`${BASE}/`)) ? raw.slice(BASE.length) || '/' : raw;
const page = pageAt(route) ?? pageAt('/');
if (!page) throw new Error('The site has no landing');

const app = (
  <StrictMode>
    <PageProvider page={page}>
      <LandingPage />
    </PageProvider>
  </StrictMode>
);

// The build prerenders the page into #root (scripts/prerender.mjs), so the text is there before any script
// runs; the dev server serves an empty #root.
if (container.hasChildNodes()) hydrateRoot(container, app);
else createRoot(container).render(app);

startConsent();
