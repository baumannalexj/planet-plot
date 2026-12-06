// Package-boundary rule: a relative import ('./x', '../x') may only point at a
// file inside the importer's own package. Anything crossing into another
// package must use that package's name ('@core/...'), so the dependency is
// visible in the import line and can be enforced by package.json `exports`.
//
// A file's package is `packages/<name>/` (library packages) or `app/` (the
// composition root), per issue #4. Files outside those (vite.config.js,
// eslint-rules/**, scripts/**) belong to no package, so every relative import
// they make into a package is cross-package.
//
// Auto-fix rewrites '../../core/simulation/Body.js' to
// '@core/simulation/Body.js', matching the Vite aliases in vite.config.js.

import path from 'node:path';

const PACKAGE_DIR = /^packages\/([^/]+)\/(.*)$/;
const APP_DIR = /^app\/(.*)$/;

function locate(absPath, root) {
  const rel = path.relative(root, absPath).split(path.sep).join('/');
  let m = PACKAGE_DIR.exec(rel);
  if (m) return { name: m[1], rest: m[2] };
  m = APP_DIR.exec(rel);
  return m ? { name: 'app', rest: m[1] } : null;
}

export default {
  meta: {
    type: 'problem',
    fixable: 'code',
    docs: { description: 'Disallow relative imports that cross package boundaries' },
    messages: {
      crossPackage:
        "'{{source}}' reaches into package '{{target}}' with a relative path. Import it as '{{suggestion}}'.",
      outsidePackage: "'{{source}}' reaches outside package '{{importer}}' with a relative path.",
    },
    schema: [],
  },

  create(context) {
    const root = context.cwd;
    const filename = context.filename;
    const importer = locate(filename, root);

    function check(sourceNode) {
      if (!sourceNode || sourceNode.type !== 'Literal' || typeof sourceNode.value !== 'string') return;
      const source = sourceNode.value;
      if (!source.startsWith('./') && !source.startsWith('../')) return;

      const target = locate(path.resolve(path.dirname(filename), source), root);
      if (target && importer && target.name === importer.name) return; // same package: fine
      if (!target && !importer) return; // neither side is a package (e.g. test helper → test helper)

      if (!target) {
        context.report({ node: sourceNode, messageId: 'outsidePackage', data: { source, importer: importer.name } });
        return;
      }

      const suggestion = `@${target.name}/${target.rest}`;
      context.report({
        node: sourceNode,
        messageId: 'crossPackage',
        data: { source, target: target.name, suggestion },
        fix: (fixer) => fixer.replaceText(sourceNode, `'${suggestion}'`),
      });
    }

    return {
      ImportDeclaration: (node) => check(node.source),
      ExportNamedDeclaration: (node) => check(node.source),
      ExportAllDeclaration: (node) => check(node.source),
      ImportExpression: (node) => check(node.source),
    };
  },
};
