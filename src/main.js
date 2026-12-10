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
// Leaving: fade the branded loader in, then navigate. Arriving: the same loader is
// already up (inline script in <head>) and fades out once the new page is ready.
if (!reducedMotion) {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || a.target === '_blank' || a.hasAttribute('download')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || /^(mailto|tel):/.test(a.href)) return;
    if (url.pathname === location.pathname && url.hash) return; // same-page anchor
    e.preventDefault();
    document.documentElement.classList.add('is-leaving');
    setTimeout(() => (location.href = url.href), 320);
  });
}
// Back/forward cache can restore the page with the loader still showing.
window.addEventListener('pageshow', (e) => e.persisted && document.documentElement.classList.remove('is-leaving', 'is-preloading'));

/* ---------------------------------------------------------- gesture hints */
// Icon-only "drag me" hints on 3D scenes; they disappear after the first interaction.
document.querySelectorAll('.gesture-hint').forEach((hint) => {
  const area = hint.parentElement;
  const done = () => hint.classList.add('is-done');
  ['pointerdown', 'wheel', 'touchstart'].forEach((ev) => area.addEventListener(ev, done, { once: true, passive: true }));
  if (hint.dataset.keys) addEventListener('keydown', (e) => e.key.startsWith('Arrow') && area.getBoundingClientRect().top < innerHeight && done());
});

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
// No backend: the enquiry is handed to WhatsApp (works on any phone or PC with
// WhatsApp / WhatsApp Web) or to the visitor's email app.
const form = document.querySelector('#quote-form');
if (form) {
  const params = new URLSearchParams(location.search);
  if (params.get('config')) {
    form.querySelector('[name="message"]').value = `Configured in 3D: ${params.get('config')}\n`;
    form.querySelector('[name="product"]').value = params.get('product') || '';
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const via = e.submitter?.value || 'whatsapp';
    const data = Object.fromEntries(new FormData(form));
    const select = form.querySelector('[name="product"]');
    const product = data.product ? select.options[select.selectedIndex].text : 'General enquiry';
    const lines = [
      'New enquiry from the VISA Associates website',
      '',
      `Name: ${data.name}`,
      `Phone: ${data.phone}`,
      data.email && `Email: ${data.email}`,
      `Interested in: ${product}`,
      data.message && `\nMessage:\n${data.message.trim()}`,
    ].filter(Boolean);
    const text = lines.join('\n');
    const status = form.querySelector('.form-status');
    if (via === 'email') {
      location.href = `mailto:${form.dataset.to}?subject=${encodeURIComponent('Website enquiry – ' + product)}&body=${encodeURIComponent(text)}`;
      status.textContent = "Your email app should open with the enquiry ready to send. If nothing happens, use WhatsApp or call us.";
    } else {
      window.open(`https://wa.me/${form.dataset.wa}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      status.textContent = 'WhatsApp opened in a new tab with your enquiry. Just press send.';
    }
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

/* -------------------------------------------------------------- slideshows */
// Product slideshows: arrows, dots and a gentle auto-advance that pauses on
// hover/focus, when off-screen, and entirely for reduced-motion users.
document.querySelectorAll('[data-slideshow]').forEach((show) => {
  const track = show.querySelector('.slides');
  const slides = [...track.children];
  const prev = show.querySelector('.slide-btn.prev');
  const next = show.querySelector('.slide-btn.next');
  const dotsWrap = show.querySelector('.slide-dots');
  const step = () => slides[1] ? slides[1].offsetLeft - slides[0].offsetLeft : track.clientWidth;
  const last = () => Math.max(0, Math.round((track.scrollWidth - track.clientWidth) / step()));
  const index = () => Math.round(track.scrollLeft / step());
  const go = (i) => track.scrollTo({ left: Math.max(0, Math.min(i, last())) * step(), behavior: reducedMotion ? 'auto' : 'smooth' });

  let dots = [];
  const buildDots = () => {
    dotsWrap.replaceChildren();
    dots = Array.from({ length: last() + 1 }, (_, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.tabIndex = -1;
      b.addEventListener('click', () => go(i));
      dotsWrap.append(b);
      return b;
    });
    sync();
  };
  const sync = () => {
    const i = index();
    dots.forEach((d, j) => d.classList.toggle('is-active', j === i));
    prev.disabled = i <= 0;
    next.disabled = i >= last();
  };

  prev.addEventListener('click', () => go(index() - 1));
  next.addEventListener('click', () => go(index() + 1));
  track.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
  addEventListener('resize', buildDots);
  buildDots();

  if (reducedMotion) return;
  let paused = false, visible = false;
  const hold = (v) => () => { paused = v; };
  show.addEventListener('pointerenter', hold(true));
  show.addEventListener('pointerleave', hold(false));
  show.addEventListener('focusin', hold(true));
  show.addEventListener('focusout', hold(false));
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.4 }).observe(show);
  setInterval(() => { if (visible && !paused && !document.hidden) go(index() >= last() ? 0 : index() + 1); }, 3500);
});
