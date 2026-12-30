import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { saveRolls } from './scripts/save-rolls.mjs';
import { shipLicences } from './scripts/ship-licences.mjs';

const takes = process.env.PULSR_TAKES === '1';
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  base: '/',
  // The page, and the desktop app's output-mode desk and projector, each a page of its own.
  input: {
    index: 'index.html',
    desk: 'desk.html',
    projector: 'projector.html',
  },
  // The tests are all in tests/. Vitest's own default looks everywhere but node_modules and
  // .git, which takes in copies of the tests in git worktrees and packed apps as well.
  test: { include: ['tests/**/*.test.js'] },
  server: { port: 8137, strictPort: true },
  // The dev server bundles the libraries it finds from the page, and does not look inside
  // workers. One first asked for by a worker is bundled there and then, which reloads the page
  // in the middle of whatever it was drawing, so what only a worker uses is named here.
  optimizeDeps: { include: ['three/addons/libs/meshopt_clusterizer.module.js', 'three/addons/libs/meshopt_simplifier.module.js'] },
  // The dev server keeps the rolls the Y key saves (scripts/save-rolls.mjs), and a build
  // carries the licences of other people's code (scripts/ship-licences.mjs).
  plugins: [saveRolls(), shipLicences()],
  preview: { port: 8138, strictPort: true },
  // Each entry of a look is fetched by itself when it is first needed (src/looks/entries.js).
  // The helpers the entries share are small and many, so they go in one file with the page
  // rather than each in a file of its own beside every entry that uses it. three.js is in a
  // file of its own, which stays the same from one release of the page to the next; the few
  // extras of its examples that single entries use stay with those entries.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]build[\\/]/, priority: 2 },
            // The basalt is large and one scene's alone, so it stays with that scene, and so do
            // the parts of the lava lamp's room, of the reactor chamber and of the rolling cube with
            // their shapes.
            { name: 'kit', test: /src[\\/]looks[\\/]lib[\\/](?!basalt|fionnsway-site|meshlet-levels|lavalamp|duke|indigo)/, priority: 1 },
            // What the flat pictures share is fetched with the first of them to be opened, not
            // with the page, and what only one of them uses stays with that one.
            { name: 'print', test: /src[\\/]looks[\\/]print[\\/]/, minShareCount: 2, includeDependenciesRecursively: false },
          ],
        },
      },
    },
  },
  // The page says which pulsr it is at the foot of its control list. PULSR_TAKES=1 builds
  // it with portrait and take recording on (the C and shift+C keys); without it they are left out.
  define: {
    __PULSR_VERSION__: JSON.stringify(takes ? `${version}+takes` : version),
    __PULSR_TAKES__: JSON.stringify(takes),
  },
});
