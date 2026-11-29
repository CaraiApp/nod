import { errorMessage } from './api';

export function keepDownloadsInInstalledApp() {
  if (
    (navigator as Navigator & { standalone?: boolean }).standalone !== true ||
    typeof navigator.share !== 'function'
  )
    return;
  const ready = new Map<string, File>();
  const notice = (detail: string) =>
    window.dispatchEvent(new CustomEvent('nod:file-notice', { detail }));
  async function share(link: HTMLAnchorElement) {
    try {
      let file = ready.get(link.href);
      if (!file) {
        const response = await fetch(link.href);
        if (!response.ok)
          throw new Error(`The file could not be downloaded. HTTP ${response.status}.`);
        const blob = await response.blob();
        file = new File([blob], link.download || 'file', { type: blob.type });
      }
      try {
        await navigator.share({ files: [file] });
        ready.delete(link.href);
      } catch (cause) {
        const name = cause instanceof Error ? cause.name : '';
        if (name === 'AbortError') return;
        if (name !== 'NotAllowedError') throw cause;
        ready.clear();
        ready.set(link.href, file);
        notice('The file is ready. Tap download again to save it.');
      }
    } catch (cause) {
      notice(errorMessage(cause));
    }
  }
  document.addEventListener('click', (event) => {
    const link =
      event.target instanceof Element
        ? event.target.closest<HTMLAnchorElement>('a[download][href]')
        : null;
    if (!link || event.defaultPrevented || new URL(link.href).origin !== location.origin) return;
    event.preventDefault();
    void share(link);
  });
}
