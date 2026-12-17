type Template = { regex: RegExp; order: number[]; target: string; weight: number };

let strings = new Map<string, string>();
let templates: Template[] = [];
let loaded = false;
const listeners = new Set<() => void>();

export function loadTranslation(dictionary: {
  strings: Record<string, string>;
  templates: Record<string, string>;
}) {
  strings = new Map(Object.entries(dictionary.strings));
  templates = Object.entries(dictionary.templates)
    .map(([source, target]) => {
      const order: number[] = [];
      const pattern = source
        .split(/(\{\d\})/)
        .map((part) => {
          const slot = /^\{(\d)\}$/.exec(part);
          if (!slot) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          order.push(Number(slot[1]));
          return '(.+?)';
        })
        .join('');
      return { regex: new RegExp(`^${pattern}$`), order, target, weight: source.length };
    })
    .sort((a, b) => b.weight - a.weight);
  loaded = true;
  for (const listener of listeners) listener();
}

export function subscribeTranslation(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function translationReady() {
  return loaded;
}

const attributes = ['placeholder', 'title', 'aria-label', 'aria-description', 'alt'];
const skip = [
  '.message-text',
  '.message-excerpt',
  '.message-reply-quote',
  '.composer-editor',
  '.trace-body',
  '.trace-json',
  '.trace-text',
  '.trace-message',
  '.memory-row-text',
  '.memory-text',
  '.memory-skill-body',
  '.memory-import-prompt',
  'pre',
  'code',
  'textarea',
  'script',
  'style',
  '[contenteditable]:not([contenteditable="false"])',
  '[data-i18n-skip]',
].join(',');

export const languageEnabled = (() => {
  if (typeof navigator !== 'undefined' && /jsdom|Node\.js/.test(navigator.userAgent)) return false;
  try {
    return localStorage.getItem('nod-language') !== 'en';
  } catch {
    return true;
  }
})();

export function interfaceLocale(locale: string) {
  return languageEnabled ? locale.replace(/^en-/, 'es-') : locale;
}

export function translate(value: string): string | null {
  const core = value.replace(/\s+/g, ' ').trim();
  if (!core || !/[A-Za-z]/.test(core)) return null;
  const direct = strings.get(core);
  if (direct) return direct;
  for (const template of templates) {
    const match = template.regex.exec(core);
    if (!match) continue;
    return template.target.replace(/\{(\d)\}/g, (_, index: string) => {
      const captured = match[template.order.indexOf(Number(index)) + 1] ?? '';
      return strings.get(captured) ?? captured;
    });
  }
  return null;
}

export function interfaceText(value: string) {
  return (languageEnabled && translate(value)) || value;
}

function keepSpacing(original: string, translated: string) {
  const lead = /^\s*/.exec(original)?.[0] ?? '';
  const trail = /\s*$/.exec(original)?.[0] ?? '';
  return lead + translated + trail;
}

function skipped(element: Element | null) {
  return !!element?.closest(skip);
}

const written = new WeakMap<Text, string>();

function translateText(node: Text) {
  if (written.get(node) === node.data || skipped(node.parentElement)) return;
  const translated = translate(node.data);
  if (!translated) return;
  node.data = keepSpacing(node.data, translated);
  written.set(node, node.data);
}

function translateAttributes(element: Element) {
  if (element.closest('[data-i18n-skip]')) return;
  for (const name of attributes) {
    const value = element.getAttribute(name);
    if (!value) continue;
    const translated = translate(value);
    if (translated && translated !== value) element.setAttribute(name, translated);
  }
}

function translateTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    translateText(root as Text);
    return;
  }
  if (!(root instanceof Element)) return;
  translateAttributes(root);
  if (skipped(root)) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node instanceof Element && node.matches(skip)
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) translateText(node as Text);
    else translateAttributes(node as Element);
  }
}

export async function startInterfaceTranslation() {
  if (!languageEnabled) return;
  document.documentElement.lang = 'es';
  loadTranslation((await import('./es.json')).default);
  translateTree(document.body);
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'characterData') translateText(record.target as Text);
      else if (record.type === 'attributes') translateAttributes(record.target as Element);
      else record.addedNodes.forEach(translateTree);
    }
  }).observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: attributes,
  });
}
