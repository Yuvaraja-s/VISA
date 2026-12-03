// Site-wide behaviour: navigation, magnetic links, page transitions, scroll
// reveals, counters, quote form and lazy-loading of the 3D scenes.

import { reducedMotion, lowPower, finePointer, webgl } from './lib/perf.js';

/* -------------------------------------------------------------- preloader */
// Hide once the page and fonts are ready (capped so a slow font CDN never blocks the site).
{
  const root = document.documentElement;
  if (root.classList.contains('is-preloading')) {
    const loaded = document.readyState === 'complete' ? Promise.resolve() : new Promise((r) => addEventListener('load', r, { once: true }));
    const ready = Promise.all([loaded, document.fonts?.ready]);
    Promise.race([ready, new Promise((r) => setTimeout(r, 2500))]).then(() => root.classList.remove('is-preloading'));
  }
}

/* ------------------------------------------------------------ nav state */
const here = location.pathname.split('/').pop() || 'index.html';
document.querySelectorAll('.nav a[href]').forEach((a) => {
  const [target, hash] = a.getAttribute('href').split('#');
  if (!hash && (target || 'index.html') === here) a.setAttribute('aria-current', 'page');
});

const header = document.querySelector('.site-header');
const onScroll = () => header?.classList.toggle('is-scrolled', window.scrollY > 24);
onScroll();
window.addEventListener('scroll', onScroll, { passive: true });

const menuBtn = document.querySelector('.menu-toggle');
menuBtn?.addEventListener('click', () => {
  const open = menuBtn.getAttribute('aria-expanded') !== 'true';
  menuBtn.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('menu-open', open);
});

/* ------------------------------------------------------- magnetic links */
if (finePointer && !reducedMotion) {
  document.querySelectorAll('[data-magnetic]').forEach((el) => {
    const strength = parseFloat(el.dataset.magnetic) || 0.35;
    const pad = 28;
    let raf = 0;
    const move = (x, y) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => (el.style.transform = `translate3d(${x}px, ${y}px, 0)`));
    };
    const area = el.closest('.nav') || el.parentElement;
    area.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const inside = e.clientX > r.left - pad && e.clientX < r.right + pad && e.clientY > r.top - pad && e.clientY < r.bottom + pad;
      if (!inside) return move(0, 0);
      move((e.clientX - (r.left + r.width / 2)) * strength, (e.clientY - (r.top + r.height / 2)) * strength);
    });
    area.addEventListener('pointerleave', () => move(0, 0));
  });
}

/* ------------------------------------------------------ page transitions */
const overlay = document.querySelector('.page-transition');
const ENTER_KEY = 'visa-transition';

if (overlay) {
  if (!reducedMotion && sessionStorage.getItem(ENTER_KEY)) {
    overlay.classList.add('is-covering');
    requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.replace('is-covering', 'is-revealing')));
    setTimeout(() => overlay.classList.remove('is-revealing'), 1100);
  }
  sessionStorage.removeItem(ENTER_KEY);

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || reducedMotion || e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || a.target === '_blank' || a.hasAttribute('download')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || /^(mailto|tel):/.test(a.href)) return;
    if (url.pathname === location.pathname && url.hash) return; // same-page anchor
    e.preventDefault();
    sessionStorage.setItem(ENTER_KEY, '1');
    overlay.classList.add('is-leaving');
    setTimeout(() => (location.href = url.href), 650);
  });

  // Back/forward cache restores the page mid-transition – clear it.
  window.addEventListener('pageshow', (e) => e.persisted && overlay.classList.remove('is-leaving', 'is-covering'));
}

/* --------------------------------------------------------- scroll reveal */
const revealIO = new IntersectionObserver(
  (entries) =>
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      revealIO.unobserve(e.target);
    }),
  { rootMargin: '0px 0px -10% 0px' },
);
document.querySelectorAll('[data-reveal]').forEach((el) => revealIO.observe(el));

/* --------------------------------------------------------------- counters */
const countIO = new IntersectionObserver((entries) =>
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    countIO.unobserve(e.target);
    const el = e.target;
    const end = parseFloat(el.dataset.count);
    const suffix = el.dataset.suffix || '';
    if (reducedMotion) return (el.textContent = end.toLocaleString('en-IN') + suffix);
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 1600);
      el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))).toLocaleString('en-IN') + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }),
);
document.querySelectorAll('[data-count]').forEach((el) => countIO.observe(el));

/* --------------------------------------------- liquid hover distortion (SVG) */
const liquid = document.querySelector('#liquid-filter feDisplacementMap');
const turb = document.querySelector('#liquid-filter feTurbulence');
if (liquid && !reducedMotion) {
  let raf = 0;
  let t0 = 0;
  const run = (now) => {
    const p = Math.min(1, (now - t0) / 900);
    liquid.setAttribute('scale', String(38 * Math.sin(p * Math.PI)));
    turb.setAttribute('baseFrequency', `${0.012 + p * 0.01} ${0.03 - p * 0.01}`);
    if (p < 1) raf = requestAnimationFrame(run);
  };
  document.querySelectorAll('[data-liquid]').forEach((card) => {
    card.addEventListener('pointerenter', () => {
      document.querySelectorAll('.is-liquid').forEach((c) => c.classList.remove('is-liquid'));
      card.classList.add('is-liquid');
      cancelAnimationFrame(raf);
      t0 = performance.now();
      raf = requestAnimationFrame(run);
    });
    card.addEventListener('pointerleave', () => card.classList.remove('is-liquid'));
  });
}

/* ------------------------------------------------------------ quote form */
const form = document.querySelector('#quote-form');
if (form) {
  const params = new URLSearchParams(location.search);
  if (params.get('config')) {
    const msg = form.querySelector('[name="message"]');
    msg.value = `Configured in 3D: ${params.get('config')}\n`;
    form.querySelector('[name="product"]').value = params.get('product') || '';
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    const body = Object.entries(data)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n');
    // No backend yet: hand off to the visitor's email client.
    location.href = `mailto:${form.dataset.to}?subject=${encodeURIComponent('Website enquiry – ' + (data.product || 'General'))}&body=${encodeURIComponent(body)}`;
    form.querySelector('.form-status').textContent = 'Thanks! Your email app should open with the request ready to send.';
  });
}

/* --------------------------------------------------- lazy-load 3D scenes */
const scenes = {
  hero: () => import('./three/hero.js'),
  morph: () => import('./three/morph.js'),
  particles: () => import('./three/particles.js'),
  configurator: () => import('./three/configurator.js'),
  showroom: () => import('./three/showroom.js'),
};

const ctx = { reducedMotion, lowPower, finePointer };

if (webgl) {
  const sceneIO = new IntersectionObserver(
    (entries) =>
      entries.forEach(async (e) => {
        if (!e.isIntersecting) return;
        sceneIO.unobserve(e.target);
        const el = e.target;
        const loader = scenes[el.dataset.scene];
        if (!loader) return;
        el.classList.add('is-loading');
        try {
          const mod = await loader();
          await mod.mount(el, ctx);
          el.classList.add('is-ready');
        } catch (err) {
          console.error(`[3D] ${el.dataset.scene} failed`, err);
          el.classList.add('is-failed');
        } finally {
          el.classList.remove('is-loading');
        }
      }),
    { rootMargin: '300px 0px' },
  );
  document.querySelectorAll('[data-scene]').forEach((el) => sceneIO.observe(el));
}
