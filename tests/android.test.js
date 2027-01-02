import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('android/app/src/main/kotlin/app/pulsrviz/pulsr/Show.kt');
const panel = read('android/app/src/main/kotlin/app/pulsrviz/pulsr/Tweak.kt');
const page = read('src/phone/controls.js');

test('the Android app listens only for what the page tells', () => {
  const heard = [...app.matchAll(/^ {12}"(\w+)" ->/gm)].map(([, part]) => part);
  expect(heard).toEqual(expect.arrayContaining(['ready', 'parts', 'locked']));
  for (const part of heard) expect(page).toMatch(new RegExp(`tell\\('${part}'|post\\(\\{ ${part}:`));
});

test('the Android app asks the page only for what it can do', () => {
  const asked = [...app.matchAll(/(?:say\("|put\(")(\w+)/g)].map(([, name]) => name);
  expect(asked).toEqual(expect.arrayContaining(['roll', 'tweaking', 'base', 'set', 'rollPart', 'lock', 'put']));
  const offered = page.slice(page.indexOf('window.phone = {'), page.indexOf('// The rest of the page is up'));
  for (const name of asked) expect(offered).toMatch(new RegExp(`^ {8}${name}(:|\\()`, 'm'));
});

test('the parts the Android app treats in a way of their own are named as the page names them', () => {
  const called = page.match(/const CALLED = \{([^}]*)\}/)[1];
  const named = [...panel.matchAll(/(?:name == |^ +|; |\{ )"([a-z]+(?: 2)?)"(?: ->| |\))/gm)].map(([, name]) => name);
  expect(named).toEqual(expect.arrayContaining(['base', 'colours', 'sky', 'filter 2', 'things']));
  for (const name of named) expect(called).toContain(`'${name}'`);
});

test('every picture the Android app shows a part by is carried into it', () => {
  const carried = read('android/app/build.gradle.kts').match(/public\/parts"\)\) \{ include\(([^)]*)\)/)[1];
  for (const folder of ['line', 'tint', 'backdrop', 'filter']) expect(carried).toContain(`"${folder}/**"`);
});

test('the Android app is listed on a television, where there is a remote and no touching', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  expect(manifest).toContain('android.intent.category.LEANBACK_LAUNCHER');
  expect(manifest).toContain('android:banner="@drawable/banner"');
  for (const feature of ['software.leanback', 'hardware.touchscreen', 'hardware.microphone']) expect(manifest).toContain(`android:name="android.${feature}" android:required="false"`);
});

test('the picture never takes the focus from what a remote can choose', () => {
  expect(app).toContain('made.isFocusable = false');
});
