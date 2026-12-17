# VISA Associates: 3D website

Website for **VISA Associates, Coimbatore**: water solutions and safety products ("Delivering Performance Beyond Products"). Content comes from the client's content document and brochure. The layout follows essexengineers.com, and the colours come from the brochure and logo:

- navy `#0b2a55`
- blue `#086ad8`
- sky `#29a8e0`
- gold accent `#e9a21b`

**Stack:** HTML, CSS and vanilla JavaScript (ES modules), [Three.js](https://threejs.org) for WebGL, GLSL shaders, and [Vite](https://vitejs.dev) for dev and build. There is no UI framework, so every page ships complete, crawlable HTML.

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
| `index.html` | Hero with a liquid shader background and a cursor-following water droplet. Intro and stats. "What we offer" (5 solution areas), followed by "Dealers for top products" (partner logos). "How it works" scroll morph. Partner logos (water and safety). Particle universe ("Every drop matters."). Why choose us. Studio CTA. Callback CTA. |
| `about.html` | Who we are, our story, mission, vision, values, commitment. |
| `products.html` | Hub for the two divisions (Water Management and Safety). Old `products.html#…` links redirect to the new pages. |
| `water.html` | Water Management: brand showroom (8 water brands), then brand tables and product ranges for purification (3M, AO Smith catalogues), heating (AO Smith catalogue, Racold), pumps (Grundfos, Mkawa) and rainwater (Wisy). |
| `safety.html` | Industrial & Workplace Safety: safety brands (3M, Bison Life, Karam, Bata, Zain Safety, Hillson, ESAB, Delta Plus, GVS, Star Safe, Ansell), product range and enquiry. |
| `configurator.html` | "Studio" configurator: RO purifier, water heater, pressure booster pump, safety helmet. **Hidden for now:** not linked from any page and marked `noindex`. To bring it back, re-add the Studio links in the header/footer partials. |
| `contact.html` | Address, phone, WhatsApp, email. Enquiry form. Google Map. |

## Logo and favicon

- The header wordmark is an inline SVG symbol (`#i-logo` in `src/partials/svgdefs.html`), redrawn as a vector from the supplied logo image. The gold triangle sits inside the open "A".
- The favicon uses just the mark: a white "Λ" with the gold triangle on a navy rounded square (`public/favicon.svg`). PNG fallbacks:
  - `favicon-32.png`
  - `apple-touch-icon.png` (180 px)
  - `icon-192.png` and `icon-512.png`, referenced from `site.webmanifest`
- If the client has the original vector artwork (AI/SVG/PDF), swap it into `#i-logo` for a pixel-exact match.

## Feature map

| Requested feature | Where |
| --- | --- |
| 360° product rotation | Studio: drag/orbit, auto-spin, rotation slider, ← → keys (`src/three/configurator.js`) |
| Interactive customisation | Per product: colour swatches + custom picker. Purifier UV/UF stages and display colour. Heater capacity (10/15/25 L) with a live label. Pump pressure tank toggle. Helmet visor, ear muffs and printed name. |
| Dynamic lighting | Studio / Site sunset / Night shift / Torch presets, light-angle slider, cursor-aimed torch |
| Material & colour switching | Matte / Gloss / Metallic / Pearl finishes |
| Exploded views | Explode button + slider, part labels, part highlighting from the list or by clicking the model |
| Scroll-based transformation | "How it works": sphere → cube → diamond → water drop (`src/three/morph.js`) |
| Liquid distortion | Cursor ripples in the hero shader. SVG displacement on card hover. |
| Custom shader background | Domain-warped noise fluid in brand colours (`src/three/hero.js`) |
| Page transitions | Three-panel wipe between pages (`src/main.js`, `.page-transition`) |
| Mouse-responsive 3D object | Hero water droplet follows the cursor and wobbles |
| Interactive particle universe | Instanced particles forming VISA / water drop / shield / globe, repelled by the cursor (`src/three/particles.js`) |
| Magnetic navigation | `[data-magnetic]` links and buttons |
| 3D project exploration | Brand showroom on the Water Management page: pavilions built from the HTML brand list (`src/three/showroom.js`) |

## Performance & accessibility

- **Draco-compressed GLB models.**
  - `scripts/build-models.mjs` builds the products from `src/models/products.js` and writes `public/models/*.glb` (30–70 KB each).
  - Part metadata (`part`, `role`, `explode`) travels in glTF node extras.
- **KTX2/Basis ready.** The loader is wired with `KTX2Loader`, so GLBs with KTX2 textures load as-is. Compress real textures with `npx @gltf-transform/cli uastc in.glb out.glb`.
- **Lazy-loaded scenes.** Three.js and each scene load only when their section nears the viewport.
- **Instanced particles.** The particle system is one draw call, and its motion runs on the GPU.
- **Idle rendering stops.** Scenes render on demand. They stop when nothing is moving, when off-screen, or when the tab is hidden.
- **Mobile / low-power path.** Phones, low-memory devices and Save-Data get:
  - a capped pixel ratio
  - a CSS gradient instead of the shader background
  - fewer particles
  - no shadows or glass transmission

  Test with `?quality=low` or `?quality=high`.
- **`prefers-reduced-motion`.** Turns off auto-rotation, drift, page transitions, the marquee and the counters, and un-pins the morph section. Test with `?motion=reduce`.
- **Accessible HTML.** All text, navigation and product data are real HTML. WebGL adds visuals and interaction only.

## To confirm with the client before launch

- [x] Years in business: 5+ years of water-treatment expertise
- [ ] Brand logos live in `public/brands/`. Safety logos are cropped from the client's brand sheet (low resolution); the AO Smith logo is a one-colour version taken from the AO Smith catalogue. Swap in original artwork when available. Racold, Kent and Wisy are the official SVGs from the brands' websites; Karam, Mkawa, Zain Safety, Bison Life, Hillson and Conway are the logo images from their official websites. Still showing a text name until a logo arrives: Grundfos (its website refuses automated downloads).
- [ ] Product photos in `public/products/` power the Water Management slideshows: 3M and AO Smith images are cut out of their catalogues; Mkawa and Wisy images are from their official websites. Grundfos has no product photos yet. Section banners in `public/scenes/` come from the 3M and AO Smith catalogues and the Mkawa and Wisy websites. Swap in high-resolution brand images when available, and confirm the AO Smith slides should link to AO Smith's website.
- [ ] Confirm the final safety brand list on `safety.html` (Delta Plus, GVS, Star Safe and Ansell are kept from the earlier brand sheet; Stematic removed)
- [ ] Business hours (placeholder comment in `contact.html`)
- [ ] Social media links
- [ ] Original logo artwork (see above)
- [ ] The enquiry form opens the visitor's email app (`sales@visaassociates.com`). Connect it to a form service if needed.

## Project structure

```
index.html, about.html, products.html, water.html, safety.html, configurator.html, contact.html
public/                      favicons, web manifest, models/*.glb (generated)
scripts/build-models.mjs     procedural models → Draco GLB
src/main.js                  nav, magnetic links, transitions, reveals, form, lazy scene loader
src/lib/perf.js              reduced-motion / low-power / WebGL detection
src/three/core.js            renderer factory + on-demand render loop
src/three/loadProduct.js     GLTF + Draco + KTX2 loader, materials, explode, canvas textures
src/three/{hero,morph,particles,configurator,showroom}.js   scenes
src/models/products.js       procedural purifier / heater / pump / helmet
src/partials/*.html          shared head, header, footer, SVG logo + icons
src/styles/main.css          design system and page styles
```
