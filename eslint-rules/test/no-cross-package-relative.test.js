import path from 'node:path';
import { RuleTester } from 'eslint';
import { describe, it } from 'vitest';
import rule from '../no-cross-package-relative.js';

// RuleTester reports through describe/it; route it into Vitest.
RuleTester.describe = describe;
RuleTester.it = it;

const root = process.cwd();
const file = (rel) => path.join(root, ...rel.split('/'));

new RuleTester().run('no-cross-package-relative', rule, {
  valid: [
    // relative import inside the same package
    { code: "import { Body } from './Body.js';", filename: file('packages/core/simulation/Simulation.js') },
    { code: "import { G } from '../simulation/Simulation.js';", filename: file('packages/core/fields/X.js') },
    // a package's own tests use relative imports
    { code: "import { m } from '../../metrics/metrics.js';", filename: file('packages/core/test/metrics/m.test.js') },
    { code: "import { store } from './store.js';", filename: file('app/main.js') },
    // cross-package by name
    { code: "import { G } from '@core/simulation/Simulation.js';", filename: file('packages/view/plots/plotPanel.js') },
    // third-party
    { code: "import * as THREE from 'three';", filename: file('packages/view/viewport/viewport.js') },
    // neither side is a package
    { code: "import rule from '../no-cross-package-relative.js';", filename: file('eslint-rules/test/x.test.js') },
  ],
  invalid: [
    {
      code: "import { G } from '../../core/simulation/Simulation.js';",
      filename: file('packages/view/plots/plotPanel.js'),
      errors: [{ messageId: 'crossPackage' }],
      output: "import { G } from '@core/simulation/Simulation.js';",
    },
    {
      // app reaching into a package
      code: "import { PRESETS } from '../packages/core/simulation/presets.js';",
      filename: file('app/main.js'),
      errors: [{ messageId: 'crossPackage' }],
      output: "import { PRESETS } from '@core/simulation/presets.js';",
    },
    {
      // package reaching into app
      code: "import { store } from '../../../app/store.js';",
      filename: file('packages/view/viewport/viewport.js'),
      errors: [{ messageId: 'crossPackage' }],
      output: "import { store } from '@app/store.js';",
    },
    {
      // dynamic import + re-export
      code: "const m = await import('../../core/metrics/metrics.js');",
      filename: file('packages/view/plots/x.js'),
      errors: [{ messageId: 'crossPackage' }],
      output: "const m = await import('@core/metrics/metrics.js');",
    },
    {
      code: "export { G } from '../core/simulation/Simulation.js';",
      filename: file('packages/view/index.js'),
      errors: [{ messageId: 'crossPackage' }],
      output: "export { G } from '@core/simulation/Simulation.js';",
    },
    {
      // leaving a package for a non-package file
      code: "import cfg from '../../../vite.config.js';",
      filename: file('packages/core/simulation/Config.js'),
      errors: [{ messageId: 'outsidePackage' }],
      output: null,
    },
  ],
});
