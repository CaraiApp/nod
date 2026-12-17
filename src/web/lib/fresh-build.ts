import { desktopSettingsAvailable } from './desktop';

const entry = 'script[type="module"][src]';

async function servedBuild() {
  const response = await fetch('/', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
  if (!response.ok) return null;
  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  return page.querySelector(entry)?.getAttribute('src') ?? null;
}

export function reloadOnNewBuild() {
  if (import.meta.env?.DEV === true || desktopSettingsAvailable()) return;
  let current: string | null = null;
  let checking = false;
  const check = async () => {
    if (document.visibilityState !== 'visible' || checking) return;
    checking = true;
    try {
      const latest = await servedBuild();
      if (!latest) return;
      if (!current) current = latest;
      else if (latest !== current) window.location.reload();
    } catch {
    } finally {
      checking = false;
    }
  };
  void check();
  document.addEventListener('visibilitychange', () => void check());
  window.addEventListener('pageshow', () => void check());
}
