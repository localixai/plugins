import { defineConfig, type Plugin } from 'vite';
import site from './content/site.ts';

const dir = (path: string) => decodeURIComponent(new URL(path, import.meta.url).pathname);
const ENTRY = '/src/app/entry-server.tsx';
const BASE = new URL(site.url).pathname.replace(/\/+$/, '');

/** The site in dev: every page rendered on each request, as scripts/prerender.mjs writes them at
 *  build time; any other address is the 404 page; the page is reloaded when a doc's markdown
 *  changes. The docs are in the plugins' folders, over this one. */
function pages(): Plugin {
  return {
    name: 'sitekit-pages',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        // originalUrl: Connect sets it, and the site's types know it without Node's.
        const url: string = req.originalUrl ?? '';
        const path = url.split(/[?#]/)[0] ?? '';
        if (BASE && path !== BASE && !path.startsWith(`${BASE}/`)) return next();
        const route = (path.slice(BASE.length) || '/').replace(/(.)\/$/, '$1');
        const send = (type: string, body: string, status = 200) => {
          res.statusCode = status;
          res.setHeader('Content-Type', type);
          res.end(body);
        };
        void (async () => {
          if (route.startsWith('/@')) return next();
          const entry = await server.ssrLoadModule(ENTRY);
          if (route === entry.SEARCH_INDEX) return send('application/json; charset=utf-8', entry.searchIndex());
          const markdown = (entry.markdownPages() as Array<{ file: string; text: string }>).find((one) => `/${one.file}` === route);
          if (markdown) return send('text/markdown; charset=utf-8', markdown.text);
          // Vite's own pass over the page puts the base before a picture's address that has it already.
          const picture = (entry.IMAGES as Map<string, string>).get(route.startsWith(`${BASE}/`) ? route.slice(BASE.length) : route);
          if (picture) {
            res.statusCode = 302;
            res.setHeader('Location', `${BASE}/@fs${dir(`../${picture}`)}`);
            return res.end();
          }
          // Every file (a module, an asset, a picture) is Vite's own to serve.
          if (/\.\w+$/.test(route)) return next();
          const template = (await server.ssrLoadModule('/docs.html?raw')).default as string;
          const html: string | undefined = entry.renderPage(route === '/' ? '/docs' : route, template);
          send('text/html; charset=utf-8', await server.transformIndexHtml(route, html ?? entry.renderNotFound(template)), html === undefined ? 404 : 200);
        })().catch(next);
      });
      server.watcher.add([dir('../plugins'), dir('../experimental')]);
      server.watcher.on('change', (file) => {
        if (file.endsWith('.md')) server.ws.send({ type: 'full-reload' });
      });
    },
  };
}

// One page is built: docs.html, the shell every docs page is prerendered into. public/ keeps every
// static URL as it is.
export default defineConfig({
  plugins: [pages()],
  base: BASE ? `${BASE}/` : '/',
  // The docs and their pictures are in the plugins' folders.
  server: { fs: { allow: [dir('..')] } },
  resolve: {
    alias: { '@content': dir('./content'), '@': dir('./src') },
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    // Every browser the es2022 target reaches preloads modules itself: no polyfill.
    modulePreload: { polyfill: false },
    rolldownOptions: { input: { docs: 'docs.html' } },
  },
});
