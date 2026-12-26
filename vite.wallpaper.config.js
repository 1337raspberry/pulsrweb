// Builds pulsr as a desktop wallpaper: a folder with a page and a project.json, for the
// programs that show web pages as wallpapers. It is apart from vite.config.js so that the
// site does not carry it.
import { defineConfig } from 'vite';
import { shipLicences } from './scripts/ship-licences.mjs';
import { wallpaperProject } from './scripts/wallpaper-project.mjs';

export default defineConfig({
  // The page is opened from a folder, so every address in it is relative.
  base: './',
  // The site's icons and audio worklets are of no use here: the sound comes from outside.
  publicDir: false,
  plugins: [shipLicences(), wallpaperProject()],
  build: {
    outDir: 'release/wallpaper/pulsr',
    emptyOutDir: true,
    rolldownOptions: { input: 'wallpaper.html' },
  },
});
