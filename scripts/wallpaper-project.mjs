// Puts the wallpaper's project file beside its built page. It is written from the list of
// looks the page itself reads (src/wallpaper/looks.js), so the two agree.
import { project } from '../src/wallpaper/looks.js';

export function wallpaperProject() {
  return {
    name: 'pulsr-wallpaper-project',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'project.json', source: `${JSON.stringify(project(), null, 2)}\n` });
    },
  };
}
