export function fitAppToKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport || !window.matchMedia('(pointer: coarse)').matches) return;
  const root = document.documentElement;
  let height = '';
  const fit = () => {
    const next = viewport.scale > 1.01 ? '' : `${Math.round(viewport.height)}px`;
    if (next !== height) {
      height = next;
      if (next) root.style.setProperty('--viewport-height', next);
      else root.style.removeProperty('--viewport-height');
    }
    if (next && (window.scrollY || viewport.offsetTop)) window.scrollTo(0, 0);
  };
  fit();
  viewport.addEventListener('resize', fit);
  viewport.addEventListener('scroll', fit);
  window.addEventListener('scroll', fit, { passive: true });
}
