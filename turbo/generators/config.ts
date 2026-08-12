import type { PlopTypes } from '@turbo/gen';

import { registerActions } from './lib/actions';
import { parseVariantSpec, shadowedNativeProps } from './lib/variants';

/**
 * The repo's conventions, made executable.
 *
 * Every generator lays down *structure* — file locations, the `#` alias, the
 * barrel entry, the export map, the router mount — and nothing else. None of
 * them invents a Tailwind class, a database query or a piece of wording: those
 * are the parts a human or an agent is supposed to think about, and a plausible
 * guess there is worse than an obvious TODO.
 *
 * All prompts are plain and ordered, so every generator also runs headless:
 * `turbo gen <name> --args <answer> <answer> …`.
 */

const KEBAB = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const DOTTED_KEY = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9][a-zA-Z0-9-]*)+$/;
const TAG_NAME = /^[a-z][a-z0-9]*$/;

/** Elements that take no children, so their stories cannot render a label. */
const VOID_ELEMENTS = new Set(['br', 'hr', 'img', 'input']);

const PLACEHOLDER = /\{\{([^}]*)\}\}/g;

export default function generator(plop: PlopTypes.NodePlopAPI): void {
  registerActions(plop);

  // The same helpers the templates use, so a name renders identically on both
  // sides of the generator.
  const helper = (name: string) =>
    plop.getHelper(name) as (input: string) => string;
  const camelCase = helper('camelCase');
  const pascalCase = helper('pascalCase');
  const kebabCase = helper('kebabCase');
  const constantCase = helper('constantCase');

  const template = (file: string) => `templates/${file}`;
  const at = (path: string) => `{{ turbo.paths.root }}/${path}`;

  // ------------------------------------------------------------------------

  plop.setGenerator('ui-component', {
    description:
      'A @repo/ui component: the component, its story, and the barrel entry',
    prompts: [
      {
        type: 'input',
        name: 'name',
        message: 'Component name, kebab-case (e.g. alert-dialog)',
        validate: (input: string) =>
          KEBAB.test(input.trim()) || 'kebab-case, letters and digits only.',
      },
      {
        type: 'input',
        name: 'element',
        message: 'HTML element it renders (div, span, button, input…)',
        default: 'div',
        // An empty answer falls through to the default, so the slot can be left
        // blank in `--args <name> "" "<variants>"` the way it can with a TTY.
        validate: (input: string) =>
          input.trim() === '' ||
          TAG_NAME.test(input.trim()) ||
          'An HTML tag name.',
      },
      {
        type: 'input',
        name: 'variants',
        message:
          'Variant axes, e.g. variant=solid|outline,size=sm|md (optional)',
        default: '',
      },
    ],
    actions: (answers = {}) => {
      const kebab = kebabCase(String(answers.name).trim());
      const pascal = pascalCase(kebab);
      const camel = camelCase(kebab);
      const element = String(answers.element || 'div').trim();
      const axes = parseVariantSpec(String(answers.variants ?? ''));
      const shadowed = shadowedNativeProps(axes);

      Object.assign(answers, {
        kebab,
        pascal,
        camel,
        element,
        selfClosing: VOID_ELEMENTS.has(element),
        hasVariants: axes.length > 0,
        // A boolean axis is left out of `defaultVariants`, so a component whose
        // axes are all boolean has no `defaultVariants` block at all.
        hasDefaults: axes.some((axis) => !axis.boolean),
        // A variant named after a native prop shadows it, so the prop has to go
        // — the way `input.tsx` drops `size`.
        elementProps: shadowed.length
          ? `Omit<ComponentProps<'${element}'>, ${shadowed
              .map((prop) => `'${prop}'`)
              .join(' | ')}>`
          : `ComponentProps<'${element}'>`,
        hasArgTypes: axes.some((axis) => !axis.boolean),
        axes: axes.map((axis) => ({
          name: axis.name,
          pascal: pascalCase(axis.name),
          first: axis.first,
          values: axis.values,
          boolean: axis.boolean,
          options: axis.values.map((value) => `'${value}'`).join(', '),
          // Only the string axes get a side-by-side story; a boolean one is
          // shown by flipping it in `args`, the way select.stories.tsx does.
          cases: axis.values.map((value) => ({
            attr: `${axis.name}="${value}"`,
            label: value,
          })),
        })),
      });

      // One folder per component: helpers and sub-components live next to it,
      // and `#components/<name>` still resolves through the `index.tsx` entry
      // of the package's `imports` map.
      const dir = `packages/ui/src/components/${kebab}`;
      const component = `${dir}/index.tsx`;
      const story = `${dir}/${kebab}.stories.tsx`;

      return [
        {
          type: 'add',
          path: at(component),
          templateFile: template('ui-component.tsx.hbs'),
        },
        {
          type: 'add',
          path: at(story),
          templateFile: template('ui-component.stories.tsx.hbs'),
        },
        {
          type: 'ui-barrel',
          component: kebab,
          pascal,
          camel,
          hasVariants: axes.length > 0,
        },
        {
          type: 'format',
          paths: [component, story, 'packages/ui/src/index.ts'],
        },
        () =>
          `Next: fill in the Tailwind classes in ${component}, then \`pnpm storybook\`.`,
      ];
    },
  });

  // ------------------------------------------------------------------------

  plop.setGenerator('translation-key', {
    description: 'A wording key in @repo/i18n, added to every locale',
    prompts: [
      {
        type: 'input',
        name: 'key',
        message: 'Dotted key (e.g. sprite.form.title)',
        validate: (input: string) =>
          DOTTED_KEY.test(input.trim()) ||
          'A dotted key, e.g. `sprite.form.title`.',
      },
      {
        type: 'input',
        name: 'value',
        message: 'French wording — {{name}} for a placeholder',
        validate: (input: string) => input.trim().length > 0 || 'Required.',
      },
    ],
    actions: (answers = {}) => {
      const key = String(answers.key).trim();
      const value = String(answers.value ?? '');

      // `interpolate()` in translate.ts only replaces `\w+` placeholders; a
      // dotted or dashed one would be rendered verbatim in the UI.
      const unusable = [...value.matchAll(PLACEHOLDER)]
        .map(([, name]) => name ?? '')
        .filter((name) => !/^\w+$/.test(name));

      return [
        { type: 'i18n-key', key, value },
        { type: 'format', paths: ['packages/i18n/src/locales'] },
        ...(unusable.length > 0
          ? [
              () =>
                `Warning: {{${unusable.join('}}, {{')}}} will not be interpolated — placeholders must match \\w+.`,
            ]
          : []),
      ];
    },
  });

  // ------------------------------------------------------------------------

  plop.setGenerator('package', {
    description: 'A new workspace package under packages/',
    prompts: [
      {
        type: 'input',
        name: 'name',
        message: 'Package name, without the scope (becomes @repo/<name>)',
        validate: (input: string) =>
          KEBAB.test(input.trim()) || 'kebab-case, letters and digits only.',
      },
      {
        type: 'input',
        name: 'description',
        message: 'One line: what the package is for',
        validate: (input: string) => input.trim().length > 0 || 'Required.',
      },
      {
        type: 'list',
        name: 'runtime',
        message: 'Where does it run?',
        choices: ['isomorphic', 'node', 'react'],
        default: 'isomorphic',
      },
    ],
    actions: (answers = {}) => {
      const kebab = kebabCase(String(answers.name).trim());
      const runtime = String(answers.runtime ?? 'isomorphic');
      const isReact = runtime === 'react';

      Object.assign(answers, {
        kebab,
        isNode: runtime === 'node',
        isReact,
        tsconfigBase: isReact ? 'react-library.json' : 'base.json',
        eslintBase: isReact ? 'react-internal' : 'base',
      });

      const dir = `packages/${kebab}`;
      const files = [
        ['package.json', 'package.package.json.hbs'],
        ['tsconfig.json', 'package.tsconfig.json.hbs'],
        ['eslint.config.mjs', 'package.eslint.config.mjs.hbs'],
        ['README.md', 'package.README.md.hbs'],
        ['src/index.ts', 'package.index.ts.hbs'],
      ] as const;

      return [
        ...files.map(([file, source]) => ({
          type: 'add',
          path: at(`${dir}/${file}`),
          templateFile: template(source),
        })),
        // Only the files `pnpm format` itself covers: the JSON is emitted in
        // its final shape, and .mjs is outside prettier's scope in this repo.
        { type: 'format', paths: [`${dir}/README.md`, `${dir}/src/index.ts`] },
        () =>
          `Next: \`pnpm install\`, then add "@repo/${kebab}": "workspace:*" to whoever consumes it.`,
      ];
    },
  });

  // ------------------------------------------------------------------------

  plop.setGenerator('feature', {
    // Stops at the server: what apps/web does with the feature — one query, an
    // infinite list, a mutation and its invalidations — has too many shapes to
    // guess. A dedicated generator can come later.
    description:
      'A server slice: @repo/contract input, tRPC router and service',
    prompts: [
      {
        type: 'input',
        name: 'name',
        message: 'Feature name, singular and kebab-case (e.g. sprite)',
        validate: (input: string) =>
          KEBAB.test(input.trim()) || 'kebab-case, letters and digits only.',
      },
      {
        type: 'input',
        name: 'plural',
        message: 'Its plural — asked rather than guessed',
        default: (previous: PlopTypes.Answers) => `${previous.name}s`,
        validate: (input: string) =>
          KEBAB.test(input.trim()) || 'kebab-case, letters and digits only.',
      },
    ],
    actions: (answers = {}) => {
      const kebab = kebabCase(String(answers.name).trim());
      const plural = kebabCase(String(answers.plural).trim());
      const camel = camelCase(kebab);

      Object.assign(answers, {
        kebab,
        camel,
        pascal: pascalCase(kebab),
        pluralKebab: plural,
        pluralPascal: pascalCase(plural),
        constant: constantCase(kebab),
      });

      const schema = `packages/contract/src/${kebab}.ts`;
      const service = `packages/api/src/features/${kebab}/service.ts`;
      const router = `packages/api/src/features/${kebab}/router.ts`;

      return [
        {
          type: 'add',
          path: at(schema),
          templateFile: template('feature.schema.ts.hbs'),
        },
        {
          type: 'pkg-export',
          packageJson: 'packages/contract/package.json',
          subpath: `./${kebab}`,
          target: `./src/${kebab}.ts`,
        },
        {
          type: 'add',
          path: at(service),
          templateFile: template('feature.service.ts.hbs'),
        },
        {
          type: 'add',
          path: at(router),
          templateFile: template('feature.router.ts.hbs'),
        },
        { type: 'mount-router', feature: kebab, camel },
        {
          type: 'format',
          paths: [schema, service, router, 'packages/api/src/root.ts'],
        },
        () =>
          `Next: the drizzle table in @repo/db, then \`pnpm db:generate && pnpm db:migrate\`, then the real query in ${service}.`,
      ];
    },
  });
}
