import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettierConfig from 'eslint-config-prettier';
import boundaries from 'eslint-plugin-boundaries';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const ALL_LAYERS = ['game', 'services', 'assets', 'shared', 'scene', 'ui', 'dev'];

/**
 * Layer policies for web/src. Every layer may import itself; anything not listed
 * is denied by `default: 'disallow'`. Note that `dev` appears in no layer's allow
 * list — the only module permitted to import it is the entry file (web/src/main.ts),
 * which loads it behind import.meta.env.DEV via the `entryPolicy` below.
 */
const layerPolicies = [
  ['shared', ['shared']],
  ['game', ['game', 'shared']],
  ['assets', ['assets', 'shared']],
  ['services', ['services', 'game', 'shared']],
  ['scene', ['scene', 'game', 'assets', 'shared']],
  ['ui', ['ui', 'game', 'assets', 'shared']],
  ['dev', ['dev', 'game', 'services', 'assets', 'shared', 'scene', 'ui']],
].map(([from, types]) => ({
  from: { element: { type: from } },
  allow: { to: { element: { types } } },
}));

/** web/src/main.ts: the sole sanctioned importer of every layer, `dev` included. */
const entryPolicy = {
  from: { file: { categories: ['entry'] } },
  allow: { to: { element: { types: ALL_LAYERS } } },
};

export default defineConfig([
  globalIgnores(['**/dist/**', '**/coverage/**', '**/node_modules/**']),

  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
  },

  {
    files: ['web/src/**/*.ts'],
    plugins: { boundaries },
    languageOptions: { globals: globals.browser },
    settings: {
      // boundaries resolves import specifiers through eslint-module-utils, whose
      // default node resolver only knows .js — teach it the TypeScript extensions
      // so `../shared/index` resolves to a real file instead of "unknown".
      'import/resolver': { node: { extensions: ['.ts', '.d.ts', '.js', '.json'] } },
      'boundaries/include': ['web/src/**/*.ts'],
      'boundaries/files': [{ pattern: 'web/src/*.ts', category: 'entry' }],
      'boundaries/elements': [
        { type: 'game', pattern: 'web/src/game' },
        { type: 'services', pattern: 'web/src/services' },
        { type: 'assets', pattern: 'web/src/assets' },
        { type: 'shared', pattern: 'web/src/shared' },
        { type: 'scene', pattern: 'web/src/scene' },
        { type: 'ui', pattern: 'web/src/ui' },
        { type: 'dev', pattern: 'web/src/dev' },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        { default: 'disallow', policies: [entryPolicy, ...layerPolicies] },
      ],
      'boundaries/no-unknown-dependencies': 'error',
      'boundaries/no-unknown-files': 'error',
    },
  },

  {
    files: ['server/src/**/*.ts'],
    languageOptions: { globals: globals.node },
  },

  prettierConfig,
]);
