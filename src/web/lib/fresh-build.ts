import { desktopSettingsAvailable } from './desktop';

const entry = 'script[type="module"][src]';

export function reloadOnNewBuild() {
  const current = document.querySelector(entry)?.getAttribute('src');
  if (!current || import.meta.env?.DEV === true || desktopSettingsAvailable()) return;
  let checking = false;
  const check = async () => {
    if (document.visibilityState !== 'visible' || checking) return;
    checking = true;
    try {
      const response = await fetch('/', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      if (!response.ok) return;
      const page = new DOMParser().parseFromString(await response.text(), 'text/html');
      const latest = page.querySelector(entry)?.getAttribute('src');
      if (latest && latest !== current) window.location.reload();
    } catch {
    } finally {
      checking = false;
    }
  };
  document.addEventListener('visibilitychange', () => void check());
  window.addEventListener('pageshow', () => void check());
}
