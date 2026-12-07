import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettierConfig from 'eslint-config-prettier';
import boundaries from 'eslint-plugin-boundaries';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const ALL_LAYERS = ['game', 'services', 'assets', 'shared', 'scene', 'ui', 'dev'];

/** Every layer a page the player can reach may import: all of them but `dev`. */
const PLAYER_LAYERS = ALL_LAYERS.filter((layer) => layer !== 'dev');

/**
 * Layer policies for web/src. Every layer may import itself; anything not listed
 * is denied by `default: 'disallow'`. Note that `dev` appears in no layer's allow
 * list — the only module permitted to import it is web/src/main.ts, which loads
 * it behind import.meta.env.DEV via the `devEntryPolicy` below.
 *
 * `shared-types` is the workspace package both the browser and the server share.
 * It is an element rather than an external module on purpose: npm links it into
 * `node_modules`, so it resolves to a path *inside* the project, and the
 * external policies below never see it. Naming it here means `default:
 * 'disallow'` does the denying — so a layer added later cannot hold a shared
 * answer until somebody adds it to the list deliberately.
 */
const layerPolicies = [
  ['shared', ['shared']],
  ['game', ['game', 'shared', 'shared-types']],
  ['assets', ['assets', 'shared']],
  ['services', ['services', 'game', 'shared', 'shared-types']],
  ['scene', ['scene', 'game', 'assets', 'shared']],
  ['ui', ['ui', 'game', 'assets', 'shared']],
  ['dev', ['dev', 'game', 'services', 'assets', 'shared', 'scene', 'ui', 'shared-types']],
  ['shared-types', ['shared-types']],
].map(([from, types]) => ({
  from: { element: { type: from } },
  allow: { to: { element: { types } } },
}));

/**
 * Entry files — the top level of `web/src` — are the only place that may see
 * both a layer that draws and a layer that talks to the server, which is what
 * makes them the composition roots.
 *
 * There are two kinds, because `dev` must not be one of those layers for all of
 * them. `web/src/main.ts` hosts the development harness behind
 * import.meta.env.DEV and so keeps every layer. Every other entry — the game
 * page's root among them — gets the same list without `dev`, because
 * `openspec/specs/dev-round-page/spec.md` requires that the real interface
 * cannot reach the harness, and a second entry would otherwise be handed it by
 * default. The narrower policy is the one a file added later falls into.
 */
const devEntryPolicy = {
  from: { file: { categories: ['dev-entry'] } },
  allow: { to: { element: { types: ALL_LAYERS } } },
};

const entryPolicy = {
  from: { file: { categories: ['entry'] } },
  allow: { to: { element: { types: PLAYER_LAYERS } } },
};

const THREE_MODULES = ['three', 'three/*', 'three/**'];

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
    files: ['web/src/**/*.ts', 'packages/shared-types/src/**/*.ts'],
    plugins: { boundaries },
    languageOptions: { globals: globals.browser },
    settings: {
      // boundaries resolves import specifiers through eslint-module-utils; its
      // default node resolver only knows .js, so every TypeScript import would
      // come back "unknown". Resolve against web's tsconfig instead.
      'import/resolver': { typescript: { project: 'web/tsconfig.json' } },
      'boundaries/include': ['web/src/**/*.ts', 'packages/shared-types/src/**/*.ts'],
      // Ordered: the first pattern that matches wins, so these two are the only
      // files that land in `dev-entry`. `dev-page.ts` is the harness's own page
      // and the harness is the one thing that needs to see `dev`; `main.ts` is
      // the page the harness used to share, kept here until it goes. Every
      // other top-level file falls through to `entry`, which cannot import
      // `dev` — the game page's root among them.
      'boundaries/files': [
        { pattern: 'web/src/dev-page.ts', category: 'dev-entry' },
        { pattern: 'web/src/main.ts', category: 'dev-entry' },
        { pattern: 'web/src/*.ts', category: 'entry' },
      ],
      'boundaries/elements': [
        { type: 'game', pattern: 'web/src/game' },
        { type: 'services', pattern: 'web/src/services' },
        { type: 'assets', pattern: 'web/src/assets' },
        { type: 'shared', pattern: 'web/src/shared' },
        { type: 'scene', pattern: 'web/src/scene' },
        { type: 'ui', pattern: 'web/src/ui' },
        { type: 'dev', pattern: 'web/src/dev' },
        { type: 'shared-types', pattern: 'packages/shared-types' },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          checkAllOrigins: true,
          policies: [devEntryPolicy, entryPolicy, ...layerPolicies, ...externalPolicies],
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

  {
    files: ['agent/src/**/*.ts'],
    languageOptions: { globals: globals.node },
  },

  /**
   * The agent is an independent party, and this is the rule that makes that
   * true rather than aspirational.
   *
   * It may speak `@voxel-guard/shared-types` — the vocabulary all three
   * processes share — and npm packages, and nothing else of ours. Reaching into
   * `web` or `server` would make it a module of the game wearing a port number:
   * the whole point is that it does not take the counterparty's word for
   * whether it was paid, and code it imports from the counterparty is the
   * counterparty's word.
   *
   * `no-restricted-imports` rather than the `boundaries` block above, which is
   * scoped to `web/src` and errors on unknown files; this needs one denial, not
   * a layer graph. Note `@concordium/web-sdk` is unaffected — these patterns
   * match a path segment that is exactly `web` or `server`, and `web-sdk` is
   * not one.
   */
  {
    files: ['agent/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/web/**', '**/server/**', '@voxel-guard/web', '@voxel-guard/server'],
              message:
                'The agent is a separate party: it shares only @voxel-guard/shared-types with the game. It must not import from web or server.',
            },
          ],
        },
      ],
    },
  },

  prettierConfig,
]);
