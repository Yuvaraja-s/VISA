import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Tiny partials plugin: <!-- @include header --> pulls in src/partials/header.html
// so every page ships real, crawlable HTML for its navigation and footer.
const partials = () => ({
  name: 'html-partials',
  transformIndexHtml: {
    order: 'pre',
    handler(html) {
      return html.replace(/<!--\s*@include\s+([\w-]+)\s*-->/g, (_, name) =>
        readFileSync(resolve(__dirname, `src/partials/${name}.html`), 'utf8'),
      );
    },
  },
  handleHotUpdate({ file, server }) {
    if (file.includes('partials')) server.ws.send({ type: 'full-reload' });
  },
});

export default defineConfig({
  // Served from a sub-folder on GitHub Pages (/VISA/); root everywhere else.
  base: process.env.BASE_PATH || '/',
  plugins: [partials()],
  build: {
    target: 'es2020',
    // three.js core is ~155 KB gzipped and only loaded lazily with the first 3D scene.
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        products: resolve(__dirname, 'products.html'),
        water: resolve(__dirname, 'water.html'),
        safety: resolve(__dirname, 'safety.html'),
        configurator: resolve(__dirname, 'configurator.html'),
        about: resolve(__dirname, 'about.html'),
        contact: resolve(__dirname, 'contact.html'),
      },
    },
  },
});
