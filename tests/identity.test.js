import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// The Windows installer upgrades an installed app in place only while the package's name and
// the app's id stay the same; with either changed it no longer finds the installed app to upgrade.
test('the package name and the app id stay as the installed apps know them', () => {
  expect(JSON.parse(read('package.json')).name).toBe('pulsrweb');
  expect(read('electron-builder.yml')).toMatch(/^appId: app\.pulsrviz\.pulsr$/m);
});
