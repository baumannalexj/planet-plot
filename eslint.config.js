import noCrossPackageRelative from './eslint-rules/no-cross-package-relative.js';

export default [
  {
    ignores: ['node_modules/**', 'dist/**', 'log/**', '.yarn/**', '.worktrees/**', '.claude/**'],
  },
  {
    // Only package code: root tooling (vite.config.js, eslint-rules/, scripts/)
    // is loaded by plain Node, which doesn't know the @ aliases.
    files: ['packages/**/*.{js,mjs}', 'app/**/*.{js,mjs}'],
    plugins: {
      'planet-plot': { rules: { 'no-cross-package-relative': noCrossPackageRelative } },
    },
    rules: {
      'planet-plot/no-cross-package-relative': 'error',
    },
  },
];
