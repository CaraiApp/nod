import { readdir, readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import ts from 'typescript';
import dictionary from '../src/web/i18n/es.json' with { type: 'json' };
import { interfaceText, loadTranslation } from '../src/web/i18n/overlay.ts';

const root = resolve(import.meta.dirname, '..');
const webRoot = resolve(root, 'src/web');
const skippedDirectories = new Set(['i18n', 'style-guide'].map((name) => resolve(webRoot, name)));

loadTranslation(dictionary);

const textAttributes = new Set(['placeholder', 'title', 'aria-label', 'aria-description', 'alt']);
const textProperties = new Set([
  'label',
  'title',
  'description',
  'placeholder',
  'hint',
  'message',
  'heading',
  'subtitle',
  'caption',
  'empty',
  'emptyText',
  'ariaLabel',
]);
const skippedTags = new Set(['pre', 'code', 'textarea', 'script', 'style']);
const skippedClasses = [
  'message-text',
  'message-excerpt',
  'message-reply-quote',
  'composer-editor',
  'trace-body',
  'trace-json',
  'trace-text',
  'trace-message',
  'memory-row-text',
  'memory-text',
  'memory-skill-body',
  'memory-import-prompt',
];

type Finding = { text: string; file: string; line: number };

async function sourceFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) return skippedDirectories.has(path) ? [] : sourceFiles(path);
      return /\.tsx?$/.test(entry.name) ? [path] : [];
    }),
  );
  return nested.flat();
}

function normalize(value: string) {
  return value.replace(/\s+/g, ' ').trim();
}

function readable(value: string) {
  if (!/[A-Za-z]{2}/.test(value)) return false;
  if (!/\s/.test(value) && /[@_:\d]/.test(value)) return false;
  if (/^[a-z0-9]+(?:[-_.:/][a-z0-9]+)*$/.test(value)) return false;
  if (/^[a-z]+[A-Z][A-Za-z0-9]*$/.test(value)) return false;
  if (/^(?:https?:|mailto:|\/|#|\.)/.test(value)) return false;
  return true;
}

function skippedElement(element: ts.JsxOpeningLikeElement) {
  if (skippedTags.has(element.tagName.getText())) return true;
  return element.attributes.properties.some((attribute) => {
    if (!ts.isJsxAttribute(attribute)) return false;
    const name = attribute.name.getText();
    if (name === 'data-i18n-skip') return true;
    if (name === 'contentEditable') return attribute.initializer?.getText() !== '"false"';
    if (name !== 'className' || !attribute.initializer) return false;
    const value = attribute.initializer.getText();
    return skippedClasses.some((name) =>
      new RegExp(`(?:^|[\\s'"\`])${name}(?:$|[\\s'"\`])`).test(value),
    );
  });
}

function expressionTexts(node: ts.Expression): string[] {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
  if (ts.isTemplateExpression(node)) {
    let text = node.head.text;
    node.templateSpans.forEach((span, index) => {
      text += `{${index}}${span.literal.text}`;
    });
    return [text];
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) {
    return expressionTexts(node.expression);
  }
  if (ts.isConditionalExpression(node)) {
    return [...expressionTexts(node.whenTrue), ...expressionTexts(node.whenFalse)];
  }
  if (ts.isBinaryExpression(node)) {
    const operator = node.operatorToken.kind;
    if (operator === ts.SyntaxKind.AmpersandAmpersandToken) return expressionTexts(node.right);
    if (
      operator === ts.SyntaxKind.BarBarToken ||
      operator === ts.SyntaxKind.QuestionQuestionToken
    ) {
      return [...expressionTexts(node.left), ...expressionTexts(node.right)];
    }
  }
  return [];
}

const unchanged = new Set(dictionary.unchanged);

function translated(text: string) {
  if (unchanged.has(text)) return true;
  const sample = text.replace(/\{(\d)\}/g, (_, index: string) => `${7 + Number(index)}`);
  if (!/[A-Za-z]/.test(sample.replace(/\d/g, ''))) return true;
  return interfaceText(sample) !== sample;
}

function collect(file: string, source: ts.SourceFile) {
  const found: Finding[] = [];
  const add = (raw: string, node: ts.Node) => {
    const text = normalize(raw);
    if (!readable(text.replace(/\{\d\}/g, ''))) return;
    const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
    found.push({ text, file, line });
  };
  const visit = (node: ts.Node): void => {
    if (ts.isJsxElement(node) && skippedElement(node.openingElement)) return;
    if (ts.isJsxSelfClosingElement(node) && skippedElement(node)) return;
    if (ts.isJsxText(node)) add(node.text, node);
    else if (
      ts.isJsxAttribute(node) &&
      textAttributes.has(node.name.getText()) &&
      node.initializer
    ) {
      const value = node.initializer;
      if (ts.isStringLiteral(value)) add(value.text, value);
      else if (ts.isJsxExpression(value) && value.expression) {
        for (const text of expressionTexts(value.expression)) add(text, value);
      }
    } else if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
    ) {
      for (const text of expressionTexts(node.expression)) add(text, node);
    } else if (
      ts.isPropertyAssignment(node) &&
      textProperties.has(node.name.getText().replace(/['"]/g, ''))
    ) {
      for (const text of expressionTexts(node.initializer)) add(text, node);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const files = await sourceFiles(webRoot);
const candidates = (
  await Promise.all(
    files.map(async (path) => {
      const content = await readFile(path, 'utf8');
      const kind = path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
      const source = ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true, kind);
      return collect(relative(root, path), source);
    }),
  )
).flat();

const missing = new Map<string, Finding[]>();
for (const finding of candidates) {
  if (translated(finding.text)) continue;
  missing.set(finding.text, [...(missing.get(finding.text) ?? []), finding]);
}

const entries = [
  ...Object.entries(dictionary.strings).map(([source, target]) => ({
    kind: 'strings',
    source,
    target,
  })),
  ...Object.entries(dictionary.templates).map(([source, target]) => ({
    kind: 'templates',
    source,
    target,
  })),
];
const unchangedEntries = dictionary.unchanged.filter((text) =>
  entries.some(({ source }) => source === text),
);
const untranslated = entries.filter(
  ({ source, target }) => normalize(source) === normalize(target),
);
const slots = (value: string) =>
  [...value.matchAll(/\{\d\}/g)]
    .map((match) => match[0])
    .sort()
    .join();
const brokenSlots = entries.filter(
  ({ kind, source, target }) => kind === 'templates' && slots(source) !== slots(target),
);

if (missing.size) {
  console.log(`Textos de la interfaz sin entrada en es.json (${missing.size}):`);
  for (const [text, places] of [...missing].sort(([, a], [, b]) =>
    `${a[0].file}:${a[0].line}`.localeCompare(`${b[0].file}:${b[0].line}`, 'en', { numeric: true }),
  )) {
    const where = places.map((place) => `${place.file}:${place.line}`);
    const more = where.length > 3 ? ` y ${where.length - 3} más` : '';
    console.log(`  ${JSON.stringify(text)}  ${where.slice(0, 3).join(', ')}${more}`);
  }
}
if (untranslated.length) {
  console.log(`Entradas de es.json con el mismo texto que en inglés (${untranslated.length}):`);
  for (const { kind, source } of untranslated) console.log(`  ${kind}: ${JSON.stringify(source)}`);
}
if (unchangedEntries.length) {
  console.log(`Textos en "unchanged" que también tienen traducción (${unchangedEntries.length}):`);
  for (const text of unchangedEntries) console.log(`  ${JSON.stringify(text)}`);
}
if (brokenSlots.length) {
  console.log(`Plantillas de es.json con huecos {n} distintos al inglés (${brokenSlots.length}):`);
  for (const { source, target } of brokenSlots) {
    console.log(`  ${JSON.stringify(source)} → ${JSON.stringify(target)}`);
  }
}

if (missing.size || untranslated.length || unchangedEntries.length || brokenSlots.length)
  process.exitCode = 1;
else
  console.log(
    `es.json cubre los ${new Set(candidates.map((item) => item.text)).size} textos de la interfaz.`,
  );
