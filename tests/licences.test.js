import { readFileSync, readdirSync } from 'node:fs';
import { load } from 'js-yaml';
import { expect, test } from 'vitest';
import { LICENCES_FILE, shipLicences } from '../scripts/ship-licences.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const licences = read(LICENCES_FILE);
const sources = readdirSync(new URL('../src/', import.meta.url), { recursive: true })
  .filter((file) => file.endsWith('.js'))
  .map((file) => [`src/${file.replaceAll('\\', '/')}`, read(`src/${file}`)]);

// The name each library goes by in the file, for what the page's code imports it as.
const NAMED = { three: 'three.js', tweakpane: 'Tweakpane', mediabunny: 'Mediabunny' };
// The same for the libraries of others that three.js carries among its extras.
const CARRIED = { meshopt: 'meshoptimizer' };

// The names that head the file's entries: each under a rule, with its address below it.
const entries = [...licences.matchAll(/^={80}\n(.+)\nhttps:\/\//gm)].map((match) => match[1]);

test('every library the page is built with has its licence in the file', () => {
  const imports = sources.flatMap(([, text]) => [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)'([^'./][^']*)'/g)].map((match) => match[1]));
  const libraries = new Set(imports.map((path) => path.split('/')[0]));
  expect(libraries).toContain('three');
  for (const library of libraries) expect(entries, `${library} needs an entry in ${LICENCES_FILE}`).toContain(NAMED[library]);
  const carried = new Set(imports.filter((path) => path.startsWith('three/addons/libs/')).map((path) => path.split('/')[3].split(/[_.]/)[0]));
  expect(carried).toContain('meshopt');
  for (const library of carried) expect(entries, `${library} needs an entry in ${LICENCES_FILE}`).toContain(CARRIED[library]);
});

// Code that follows someone else's says so at its top, with the licence in brackets.
test('every file that credits code under a licence is named in the file', () => {
  const credited = sources.filter(([, text]) => /\((?:MIT|BSD|Apache)\b/.test(text)).map(([file]) => file);
  expect(credited).toContain('src/looks/lib/shallows.js');
  for (const file of [...credited, 'src/looks/lib/noise-tables.js']) expect(licences, file).toContain(file);
});

test('the licences go out with the page and with the desktop app', () => {
  const sent = [];
  shipLicences().generateBundle.call({ emitFile: (file) => sent.push(file) });
  expect(sent).toEqual([{ type: 'asset', fileName: LICENCES_FILE, source: licences }]);
  expect(read('vite.config.js')).toContain('shipLicences()');
  expect(read('index.html')).toContain(`href="https://pulsrviz.app/${LICENCES_FILE}"`);
  expect(load(read('electron-builder.yml')).extraResources).toContainEqual({ from: LICENCES_FILE, to: `notices/${LICENCES_FILE}` });
});
