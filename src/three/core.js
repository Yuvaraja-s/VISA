// Renderer + on-demand render loop shared by every WebGL scene.
//
// The loop only runs requestAnimationFrame while there is something to draw:
//  - tick() returns true (an animation/damping is still settling), or
//  - wake(ms) was called recently (pointer moved, scroll, UI change).
// It also stops completely while the canvas is off-screen or the tab is hidden,
// so idle pages cost ~0 GPU.

import * as THREE from 'three';
import { maxDPR, lowPower } from '../lib/perf.js';

export function createRenderer(canvas, { alpha = true, antialias = !lowPower } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha, antialias, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDPR));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  return renderer;
}

export class Loop {
  constructor(el, tick) {
    this.el = el;
    this.tick = tick;
    this.raf = 0;
    this.awakeUntil = 0;
    this.inView = true;
    this.last = performance.now();
    this.frame = this.frame.bind(this);

    this.io = new IntersectionObserver(([e]) => {
      this.inView = e.isIntersecting;
      if (this.inView) this.wake(300);
    });
    this.io.observe(el);

    this.onVis = () => !document.hidden && this.wake(300);
    document.addEventListener('visibilitychange', this.onVis);
  }

  wake(ms = 0) {
    this.awakeUntil = Math.max(this.awakeUntil, performance.now() + ms);
    if (!this.raf && this.inView && !document.hidden) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  frame(now) {
    // Keep `raf` truthy while ticking so wake() calls made from inside tick()
    // (e.g. OrbitControls 'change' events) only extend awakeUntil instead of
    // starting a second rAF chain.
    this.raf = -1;
    // rAF timestamps can predate the performance.now() taken in wake(), so clamp at 0
    const dt = Math.min(Math.max((now - this.last) / 1000, 0), 1 / 20);
    this.last = now;
    const busy = this.tick(dt, now / 1000);
    this.raf = 0;
    if ((busy || performance.now() < this.awakeUntil) && this.inView && !document.hidden) {
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.io.disconnect();
    document.removeEventListener('visibilitychange', this.onVis);
  }
}

// Keeps renderer + camera in sync with the canvas' CSS size.
export function autoResize(renderer, camera, el, onResize) {
  const ro = new ResizeObserver(() => {
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    if (camera.isPerspectiveCamera) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    onResize?.(w, h);
  });
  ro.observe(el);
  return ro;
}

export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
