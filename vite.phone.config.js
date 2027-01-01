// Builds the page for an app on a phone, into release/phone: the same page, whose sound comes
// from the app (src/phone/sound.js) and whose controls are the app's own (src/phone/controls.js),
// so that only its canvas shows. An app's build takes this file and adds to it.
import { fileURLToPath } from 'node:url';
import site from './vite.config.js';
import { shipLicences } from './scripts/ship-licences.mjs';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// What main.js imports that an app has its own of.
export const SWAPPED = { './audio/capture.js': './src/phone/sound.js', './ui/controls.js': './src/phone/controls.js' };

// The screen is all the page's, cut-outs too, and a finger on it only ever moves the camera.
const VIEWPORT = '<meta name="viewport" content="';
const BARE = '<style>body > :not(canvas) { display: none !important; } canvas { touch-action: none; -webkit-user-select: none; -webkit-touch-callout: none; }</style>';

const phonePage = () => ({
  name: 'phone-page',
  enforce: 'pre',
  resolveId: (id, from) => (from === here('./src/main.js') && Object.hasOwn(SWAPPED, id) ? here(SWAPPED[id]) : null),
  transformIndexHtml: (html) => html
    .replace(/<link rel="(icon|apple-touch-icon)"[^>]*>/g, '')
    .replace(VIEWPORT, `${VIEWPORT}viewport-fit=cover, user-scalable=no, `)
    .replace('</head>', `${BARE}</head>`),
});

export default {
  ...site,
  // The page is opened from inside the app, so every address in it is relative.
  base: './',
  // The site's icons, worklets and pictures of looks are not the page's here: an app has its own.
  publicDir: false,
  plugins: [shipLicences(), phonePage()],
  build: {
    ...site.build,
    outDir: 'release/phone',
    emptyOutDir: true,
    rolldownOptions: { ...site.build.rolldownOptions, input: here('./index.html') },
  },
};
