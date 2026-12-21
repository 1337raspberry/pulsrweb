#!/usr/bin/env node
// Runs what CI runs before it deploys the page or packs a release: the tests, then a build
// of the page. The build goes into a temporary folder, so dist/ is left as it was.
//
//   node scripts/check.mjs           (or npm run check)
//   node scripts/check.mjs --quick   the tests alone
//
// Prints one line per check, PASS or FAIL, and exits 1 if any failed.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const quick = process.argv.includes('--quick');

// Each tool is run by its own script under node, not through npx, so that nothing here
// needs a shell (Windows will not start a .cmd without one).
const bin = (path) => join(root, 'node_modules', ...path.split('/'));
const run = (args) =>
  spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env: { ...process.env, NO_COLOR: '1' } });

if (!existsSync(bin('vitest/vitest.mjs'))) {
  console.log('node_modules is missing: installing with npm ci');
  const installed = spawnSync('npm', ['ci'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (installed.status !== 0) {
    console.log('FAIL npm ci');
    process.exit(1);
  }
}

const checks = [['tests', () => run([bin('vitest/vitest.mjs'), 'run'])]];
if (!quick) {
  checks.push([
    'build',
    () => {
      const out = mkdtempSync(join(tmpdir(), 'pulsr-check-'));
      try {
        return run([bin('vite/bin/vite.js'), 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
      } finally {
        rmSync(out, { recursive: true, force: true });
      }
    },
  ]);
}

const failed = [];
for (const [name, check] of checks) {
  const result = check();
  if (result.status !== 0) failed.push(name);
}

console.log('');
for (const [name] of checks) console.log(`${failed.includes(name) ? 'FAIL' : 'PASS'} ${name}`);
process.exit(failed.length ? 1 : 0);
