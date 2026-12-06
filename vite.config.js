import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import { simCsvLoggerPlugin } from './app/server/simCsvLoggerPlugin.js';

// Layout (issue #4): library packages in packages/<name>, the deployable app
// (composition root, index.html, public/) in app/. One root package.json.
//
// Aliases are the only way to import across packages; relative imports must
// stay inside a package (enforced by eslint-rules/no-cross-package-relative.js).
// Intended dependency direction: api ← core ← view ← app (see issue #4).
const repoPath = (rel) => fileURLToPath(new URL(`./${rel}`, import.meta.url));

export default defineConfig({
  root: repoPath('app'),
  plugins: [simCsvLoggerPlugin()],
  resolve: {
    alias: {
      '@api': repoPath('packages/api'),
      '@core': repoPath('packages/core'),
      '@view': repoPath('packages/view'),
      '@app': repoPath('app'),
    },
  },
  build: {
    outDir: repoPath('dist'),
    emptyOutDir: true,
  },
  server: {
    // Vite root is app/, but app imports from packages/ — allow serving the
    // whole repo.
    fs: { allow: [repoPath('.')] },
    // Nested git worktrees under .worktrees/ and .claude/worktrees/ are full
    // checkouts of this same project. Without excluding them, Vite's watcher
    // walks into them too — confusing its module graph and burning through OS
    // file watcher limits with every worktree that gets created.
    watch: {
      ignored: ['**/.worktrees/**', '**/.claude/**'],
    },
  },
  test: {
    // Vite's root is app/; tests live in every package, so scan from the repo root.
    root: repoPath('.'),
    // Exclude nested git worktrees — each is a full checkout with its own copy
    // of every test, which would silently multiply the reported pass count.
    exclude: ['**/node_modules/**', '**/.worktrees/**', '**/.claude/**'],
  },
});
