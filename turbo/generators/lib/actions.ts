import { readdirSync } from 'node:fs';
import type { PlopTypes } from '@turbo/gen';

import { formatFiles, readFile, repoRoot, writeFile } from './repo';

/**
 * The insertions Plop's `append` cannot express.
 *
 * Every one of them edits a file that already has a shape the repo relies on —
 * the sorted barrel, the grouped wording map, the mounted routers. They all
 * bail with an explicit message when that shape is gone, rather than writing
 * something plausible in the wrong place: a generator that silently corrupts a
 * hand-maintained file is worse than no generator.
 */
/**
 * Plop types a custom action's config as its own `CustomActionConfig`, while
 * what actually arrives is whatever the generator wrote next to `type` — so
 * every action below has to state the shape it expects. The two types share no
 * property, which is why this goes through `unknown`.
 */
const configOf = <T>(config: PlopTypes.CustomActionConfig<string>): T =>
  config as unknown as T;

export function registerActions(plop: PlopTypes.NodePlopAPI): void {
  plop.setActionType('ui-barrel', uiBarrel);
  plop.setActionType('i18n-key', i18nKey);
  plop.setActionType('pkg-export', pkgExport);
  plop.setActionType('mount-router', mountRouter);
  plop.setActionType('format', format);
}

// ---------------------------------------------------------------- ui-barrel

const UI_BARREL = 'packages/ui/src/index.ts';

const componentOf = (block: string) =>
  /from '#components\/([a-z0-9-]+)'/.exec(block)?.[1];

/**
 * Adds a component to `@repo/ui`'s single barrel, alphabetically, keeping the
 * `#lib/tv` re-export last where it belongs.
 */
const uiBarrel: PlopTypes.CustomActionFunction = (answers, config) => {
  const root = repoRoot(answers);
  const { component, pascal, camel, hasVariants } = configOf<{
    component: string;
    pascal: string;
    camel: string;
    hasVariants: boolean;
  }>(config);

  // Blank-line separated blocks: one per component, plus the `#lib/tv` tail.
  const blocks = readFile(root, UI_BARREL)
    .trim()
    .split(/\n{2,}/);

  const tail = blocks.findIndex((block) => block.includes("from '#lib/tv'"));
  if (tail === -1) {
    throw new Error(
      `${UI_BARREL} no longer ends with the '#lib/tv' re-export — add the export by hand.`,
    );
  }

  if (blocks.some((block) => componentOf(block) === component)) {
    throw new Error(`${pascal} is already exported from ${UI_BARREL}.`);
  }

  // No axes means no `tv` object to export — the `Field` shape.
  const values = hasVariants ? `${pascal}, ${camel}Variants` : pascal;
  const block = [
    `export { ${values} } from '#components/${component}';`,
    `export type { ${pascal}Props } from '#components/${component}';`,
  ].join('\n');

  const next = blocks.findIndex((existing) => {
    const key = componentOf(existing);
    return key !== undefined && key.localeCompare(component) > 0;
  });

  blocks.splice(next === -1 ? tail : next, 0, block);
  writeFile(root, UI_BARREL, `${blocks.join('\n\n')}\n`);

  return `${UI_BARREL} — exported ${pascal}`;
};

// ----------------------------------------------------------------- i18n-key

const LOCALES_DIR = 'packages/i18n/src/locales';

const entryKey = (line: string) => /^\s*['"]([^'"]+)['"]\s*:/.exec(line)?.[1];

/** A wording entry can wrap onto several lines; it ends on the trailing comma. */
function entryEnd(lines: string[], start: number): number {
  for (let i = start; i < lines.length; i++) {
    if (lines[i]!.trimEnd().endsWith(',')) return i;
  }
  return start;
}

/**
 * Where the new key belongs: right after the last key sharing the longest
 * dotted prefix. `fr.ts` groups its keys by screen rather than sorting them, so
 * following the prefix is what keeps `sprite.form.*` together without asking the
 * caller to name a section.
 */
function insertionPoint(lines: string[], key: string, file: string): number {
  const segments = key.split('.');

  for (let depth = segments.length - 1; depth > 0; depth--) {
    const prefix = `${segments.slice(0, depth).join('.')}.`;

    let last = -1;
    for (let i = 0; i < lines.length; i++) {
      if (entryKey(lines[i]!)?.startsWith(prefix)) last = i;
    }

    if (last !== -1) return entryEnd(lines, last) + 1;
  }

  const close = lines.findIndex((line) => /^\}\s*as const;/.test(line));
  if (close === -1) {
    throw new Error(`${file} no longer ends with \`} as const;\`.`);
  }

  return close;
}

/**
 * Adds one key to every locale. All of them, because `Dictionary` is a
 * `Record<TranslationKey, string>` — a locale left behind is a type error, not
 * a runtime fallback.
 */
const i18nKey: PlopTypes.CustomActionFunction = (answers, config) => {
  const root = repoRoot(answers);
  const { key, value } = configOf<{ key: string; value: string }>(config);

  const locales = readdirSync(`${root}/${LOCALES_DIR}`)
    .filter((file) => file.endsWith('.ts'))
    .sort();

  if (locales.length === 0) {
    throw new Error(`No locale file found in ${LOCALES_DIR}.`);
  }

  for (const locale of locales) {
    const file = `${LOCALES_DIR}/${locale}`;
    const lines = readFile(root, file).split('\n');

    if (lines.some((line) => entryKey(line) === key)) {
      throw new Error(`"${key}" already exists in ${file}.`);
    }

    // `JSON.stringify` rather than string concatenation: French wording is full
    // of apostrophes, and prettier picks the final quote style anyway.
    const entry = `  ${JSON.stringify(key)}: ${JSON.stringify(value)},`;
    lines.splice(insertionPoint(lines, key, file), 0, entry);
    writeFile(root, file, lines.join('\n'));
  }

  return `${locales.join(', ')} — added "${key}"`;
};

// --------------------------------------------------------------- pkg-export

/** Adds a subpath to a package's `exports` map, keeping `.` first. */
const pkgExport: PlopTypes.CustomActionFunction = (answers, config) => {
  const root = repoRoot(answers);
  const { packageJson, subpath, target } = configOf<{
    packageJson: string;
    subpath: string;
    target: string;
  }>(config);

  const manifest = JSON.parse(readFile(root, packageJson)) as {
    exports?: Record<string, string>;
  };

  if (!manifest.exports) {
    throw new Error(`${packageJson} has no \`exports\` map.`);
  }
  if (subpath in manifest.exports) {
    throw new Error(`${packageJson} already exports "${subpath}".`);
  }

  manifest.exports = Object.fromEntries(
    Object.entries({ ...manifest.exports, [subpath]: target }).sort(
      ([a], [b]) => (a === '.' ? -1 : b === '.' ? 1 : a.localeCompare(b)),
    ),
  );

  writeFile(root, packageJson, `${JSON.stringify(manifest, null, 2)}\n`);

  return `${packageJson} — exported "${subpath}"`;
};

// ------------------------------------------------------------- mount-router

const ROOT_ROUTER = 'packages/api/src/root.ts';

const FEATURE_IMPORT =
  /^import \{ \w+Router \} from '#features\/[a-z0-9-]+\/router';$/;

const importedFeature = (line: string) =>
  /'#features\/([a-z0-9-]+)\/router'/.exec(line)?.[1];

/** Wires a feature router into `appRouter`: the import, then the entry. */
const mountRouter: PlopTypes.CustomActionFunction = (answers, config) => {
  const root = repoRoot(answers);
  const { feature, camel } = configOf<{ feature: string; camel: string }>(
    config,
  );

  const lines = readFile(root, ROOT_ROUTER).split('\n');
  const importLine = `import { ${camel}Router } from '#features/${feature}/router';`;

  if (lines.includes(importLine)) {
    throw new Error(`${camel}Router is already mounted in ${ROOT_ROUTER}.`);
  }

  const lastImport = lines.reduce(
    (found, line, index) => (FEATURE_IMPORT.test(line) ? index : found),
    -1,
  );
  if (lastImport === -1) {
    throw new Error(`No '#features/*/router' import found in ${ROOT_ROUTER}.`);
  }

  const nextImport = lines.findIndex(
    (line) =>
      FEATURE_IMPORT.test(line) &&
      importedFeature(line)!.localeCompare(feature) > 0,
  );
  lines.splice(nextImport === -1 ? lastImport + 1 : nextImport, 0, importLine);

  const open = lines.findIndex((line) =>
    /^export const appRouter = router\(\{/.test(line),
  );
  if (open === -1) {
    throw new Error(
      `\`export const appRouter = router({\` not found in ${ROOT_ROUTER}.`,
    );
  }

  const close = lines.findIndex(
    (line, index) => index > open && /^\}\);/.test(line),
  );
  if (close === -1) {
    throw new Error(`The \`appRouter\` call is not closed in ${ROOT_ROUTER}.`);
  }

  let entry = close;
  for (let i = open + 1; i < close; i++) {
    const key = /^\s*(\w+):/.exec(lines[i]!)?.[1];
    if (key && key.localeCompare(camel) > 0) {
      entry = i;
      break;
    }
  }

  lines.splice(entry, 0, `  ${camel}: ${camel}Router,`);
  writeFile(root, ROOT_ROUTER, lines.join('\n'));

  return `${ROOT_ROUTER} — mounted ${camel}Router`;
};

// ------------------------------------------------------------------- format

const format: PlopTypes.CustomActionFunction = (answers, config) => {
  const { paths } = configOf<{ paths: string[] }>(config);

  formatFiles(repoRoot(answers), paths);

  return `prettier — ${paths.length} file(s)`;
};
