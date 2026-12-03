# VISA Safety Solutions: 3D website

Marketing site for an industrial safety products supplier, with interactive 3D throughout. The colour theme and layout follow the reference site (essexengineers.com): primary blue `#086ad8`, deep blue `#002fa6`, soft blue `#e4e8f6`, plus a safety-amber accent.

**Stack:** HTML, CSS and vanilla JavaScript (ES modules), [Three.js](https://threejs.org) for WebGL, GLSL shaders, and [Vite](https://vitejs.dev) for dev and build. No UI framework, so every page ships complete, crawlable HTML.

## Run it

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # regenerates the GLB models, then builds to dist/
npm run preview   # serve dist/ locally
```

Upload the `dist/` folder to any static host (Netlify, Vercel, cPanel, S3 and so on).

## Pages

| Page | What's on it |
| --- | --- |
| `index.html` | Hero with liquid shader background and a cursor-following helmet, product range cards, scroll-morph section, about + counters, particle universe, why-us, brands, configurator CTA, quote form |
| `products.html` | Full catalogue in plain HTML (9 categories) with a sticky category bar |
| `configurator.html` | 3D product configurator (helmet, extinguisher, gas detector) |
| `projects.html` | 3D project exploration space plus an accessible project list |

## Feature map

| Requested feature | Where |
| --- | --- |
| 360° product rotation | Configurator: drag/orbit, auto-spin, rotation slider, ← → keys (`src/three/configurator.js`) |
| Interactive customisation | Colour swatches + custom colour picker, visor/ear muff toggles, company name printed on the helmet, extinguisher capacity, detector display theme |
| Dynamic lighting | Studio / Site sunset / Night shift / Torch presets with animated transitions, light-angle slider, cursor-aimed torch |
| Material & colour switching | Matte / Gloss / Metallic / Pearl finishes on physical materials |
| Exploded views | Explode button + slider, floating part labels, part highlighting from the list or by clicking the model |
| Scroll-based transformation | Pinned "Our approach" section: sphere → cube → diamond → helmet morph targets (`src/three/morph.js`) |
| Liquid distortion | Cursor ripples in the hero shader; SVG displacement on product card hover |
| Custom shader background | Domain-warped noise fluid in brand colours (`src/three/hero.js`) |
| Page transitions | Three-panel wipe with logo between pages (`src/main.js`, `.page-transition`) |
| Mouse-responsive 3D object | Hero helmet follows the cursor with eased motion |
| Interactive particle universe | 14,000 instanced particles forming VISA / shield / helmet / globe, repelled by the cursor (`src/three/particles.js`) |
| Magnetic navigation | `[data-magnetic]` links and buttons pull toward the cursor |
| 3D project exploration | Pavilions along a path; drag, scroll, arrow keys or click to travel (`src/three/projects.js`) |

## Performance & accessibility

- **Draco-compressed GLB models.** `scripts/build-models.mjs` builds the products from `src/models/products.js` and writes `public/models/*.glb` (30–70 KB each). Part metadata (`part`, `role`, `explode`) travels in glTF node extras.
- **KTX2/Basis ready.** The loader is wired with `KTX2Loader`, so GLBs with KTX2 textures load as-is. The current models use procedural/canvas textures only. When real product textures arrive, compress them with [gltf-transform](https://gltf-transform.dev/cli) and [KTX-Software](https://github.com/KhronosGroup/KTX-Software):
  `npx @gltf-transform/cli uastc in.glb out.glb` (or `etc1s` for smaller files).
- **Lazy-loaded scenes.** Three.js and each scene load only when their section nears the viewport.
- **Instanced particles.** The particle system is one instanced draw call, and morphing/repulsion run on the GPU.
- **Idle rendering stops.** Each scene renders on demand. It stops when nothing is moving, when it is off-screen, or when the tab is hidden.
- **Mobile / low-power path.** Phones, low-memory devices and Save-Data get a capped pixel ratio, a CSS gradient instead of the shader background, ~3,500 particles, and no shadows or glass transmission. Test with `?quality=low` or `?quality=high`.
- **`prefers-reduced-motion`.** Disables auto-rotation, drift, cursor easing, page transitions, marquee and counters, and un-pins the morph section (steps become clickable). Test with `?motion=reduce`.
- **Accessible HTML.** All text, navigation, product data and project data are real HTML. WebGL is decoration plus interaction, and pages still read correctly without it (`.no-webgl` fallbacks).

## Before launch: replace placeholder content

- [ ] Phone, email, WhatsApp number and address: `src/partials/header.html`, `src/partials/footer.html`, the quote section in `index.html`, and `data-to` on `#quote-form`
- [ ] Stats (years, clients, products, brands) in `index.html`
- [ ] **Projects in `projects.html` are sample content.** Replace them with the client's real case studies (the 3D scene reads from that list automatically).
- [ ] Brands list: confirm the client is actually authorised to supply each brand shown
- [ ] Quote form currently opens the visitor's email app (no backend). Connect it to a form service or API if needed.
- [ ] Optional: swap the procedural models for real product GLBs. Keep the node extras `part`, `role` (`shell | accent | dark | metal | glass | screen | led | decal | label`) and `explode: [x, y, z]` so the configurator features keep working.

## Project structure

```
index.html, products.html, configurator.html, projects.html
public/models/*.glb          Draco-compressed product models (generated)
scripts/build-models.mjs     procedural models → Draco GLB
src/main.js                  nav, magnetic links, transitions, reveals, form, lazy scene loader
src/lib/perf.js              reduced-motion / low-power / WebGL detection
src/three/core.js            renderer factory + on-demand render loop
src/three/loadProduct.js     GLTF + Draco + KTX2 loader, materials, explode, canvas textures
src/three/{hero,morph,particles,configurator,projects}.js   scenes
src/models/products.js       procedural helmet / extinguisher / gas detector
src/partials/*.html          shared header, footer, SVG icons (included at build time)
src/styles/main.css          design system and page styles
```
