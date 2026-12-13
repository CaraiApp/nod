export function fitAppToKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport || !window.matchMedia('(pointer: coarse)').matches) return;
  const root = document.documentElement;
  const fit = () => {
    const covered = root.clientHeight - viewport.height;
    if (viewport.scale > 1.01 || covered < 120) {
      root.style.removeProperty('--viewport-height');
      return;
    }
    root.style.setProperty('--viewport-height', `${viewport.height}px`);
    if (window.scrollY || viewport.offsetTop) window.scrollTo(0, 0);
  };
  viewport.addEventListener('resize', fit);
  viewport.addEventListener('scroll', fit);
  window.addEventListener('scroll', fit, { passive: true });
}
