// Device / preference detection shared by every scene.
//
//   reducedMotion – user asked the OS for less motion: no auto-animation,
//                   no cursor-follow easing, no page transition animation.
//   lowPower      – phones / low-memory devices get the "lite" path: fewer
//                   particles, capped pixel ratio, no shader background.
//   webgl         – false → scenes are skipped and the HTML fallbacks stay.
//
// Override for testing with ?quality=high | ?quality=low | ?motion=reduce

const params = new URLSearchParams(location.search);
const mq = (q) => window.matchMedia(q).matches;

export const reducedMotion = params.get('motion') === 'reduce' || mq('(prefers-reduced-motion: reduce)');

const smallTouch = mq('(pointer: coarse)') && Math.min(screen.width, screen.height) < 820;
const weakHardware = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
const saveData = navigator.connection?.saveData === true;

export const lowPower =
  params.get('quality') === 'high' ? false : params.get('quality') === 'low' || smallTouch || weakHardware || saveData;

export const finePointer = mq('(pointer: fine)');

export const webgl = (() => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
})();

export const maxDPR = lowPower ? 1.25 : 2;

const root = document.documentElement;
root.classList.toggle('is-reduced-motion', reducedMotion);
root.classList.toggle('is-low-power', lowPower);
root.classList.toggle('no-webgl', !webgl);
