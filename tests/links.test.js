import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { readPasted } from '../src/phone/pasted.js';
import { readLook } from '../src/settings.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const LINK = 'https://pulsrviz.app/look#preset=bathtime&filter=vhs';

test('a shared link is read by the site, the desktop and the phone page alike', () => {
  expect(readLook(LINK).values).toMatchObject({ preset: 'bathtime', filter: 'vhs' });
  expect(readPasted(LINK)).toEqual({ look: 'preset=bathtime&filter=vhs' });
});

test('the Android app makes the links it opens, and the site has a page there for everyone else', () => {
  expect(read('android/app/src/main/kotlin/app/pulsrviz/pulsr/Choices.kt')).toContain('"https://pulsrviz.app/look#$text"');
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  for (const part of ['scheme="https"', 'host="pulsrviz.app"', 'path="/look"']) expect(manifest).toContain(`<data android:${part} />`);
  expect(read('public/look.html')).toContain("location.replace('/' + location.search + location.hash)");
});

test('the site says which Android app its links are for, and a deploy carries that', () => {
  const [{ target }] = JSON.parse(read('public/.well-known/assetlinks.json'));
  expect(read('android/app/build.gradle.kts')).toContain(`applicationId = "${target.package_name}"`);
  expect(target.sha256_cert_fingerprints[0]).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  expect(read('.github/workflows/deploy.yml')).toContain('include-hidden-files: true');
});

test('the site says which iPhone app its links are for', () => {
  const { details } = JSON.parse(read('public/.well-known/apple-app-site-association')).applinks;
  expect(details[0].appIDs[0]).toMatch(/^[A-Z0-9]{10}\.app\.pulsrviz\.pulsr$/);
  expect(details[0].components).toEqual([{ '/': '/look' }]);
});
