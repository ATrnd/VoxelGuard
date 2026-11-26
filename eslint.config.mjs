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

const THREE_MODULES = ['three', 'three/*', 'three/**'];

const SHARED_TYPES_MODULES = ['@voxel-guard/shared-types', '@voxel-guard/shared-types/*'];

/**
 * External packages. `checkAllOrigins` brings non-local imports under the same
 * rule, where `default: 'disallow'` would otherwise reject every npm package —
 * so open externals up first, then carve `three` back out. Written as
 * deny-then-allow rather than by listing the forbidden layers, so a layer added
 * later is denied `three` until it is named here explicitly. Later policies win.
 */
const externalPolicies = [
  { allow: { to: { module: { origin: ['external', 'core'] } } } },
  {
    disallow: { to: { module: { source: THREE_MODULES } } },
    message: 'Only `scene` and `assets` may import three',
  },
  {
    from: { element: { types: ['scene', 'assets'] } },
    allow: { to: { module: { source: THREE_MODULES } } },
  },
  /**
   * The shared vocabulary is a workspace package, so the blanket external
   * allowance above would let every layer import it — which would quietly undo
   * the layer discipline: `ui` could reach for a payment result directly.
   * Denied, then allowed back only where a shared answer legitimately belongs.
   * A layer added later is refused until it is named here deliberately.
   */
  {
    disallow: { to: { module: { source: SHARED_TYPES_MODULES } } },
    message: 'Only `game`, `services` and `dev` may import the shared types',
  },
  {
    from: { element: { types: ['game', 'services', 'dev'] } },
    allow: { to: { module: { source: SHARED_TYPES_MODULES } } },
  },
];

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
      // boundaries resolves import specifiers through eslint-module-utils; its
      // default node resolver only knows .js, so every TypeScript import would
      // come back "unknown". Resolve against web's tsconfig instead.
      'import/resolver': { typescript: { project: 'web/tsconfig.json' } },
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
        {
          default: 'disallow',
          checkAllOrigins: true,
          policies: [entryPolicy, ...layerPolicies, ...externalPolicies],
        },
      ],
      'boundaries/no-unknown-dependencies': 'error',
      'boundaries/no-unknown-files': 'error',
    },
  },

  /**
   * The developer round page reaches the game only through the runtime
   * interface, exactly as the real UI will.
   *
   * The layer boundaries above cannot enforce this: the page and the stand-in
   * services are both `dev`, so they are free to import each other. Building
   * the runtime is `round-session.ts`'s job alone — it is the exemption, which
   * is why this rule names one file rather than the layer.
   */
  {
    files: ['web/src/dev/round-page.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/fake-services', '**/services', '**/services/*'],
              message:
                'The round page talks to the game only through RoundRuntime. Build the runtime in round-session.ts.',
            },
          ],
        },
      ],
    },
  },

  {
    files: ['server/src/**/*.ts'],
    languageOptions: { globals: globals.node },
  },

  prettierConfig,
]);
