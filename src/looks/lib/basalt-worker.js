// Works out parts of the causeway away from the page and hands them back: the maps of the
// site, or some of the columns' pieces cut into meshlets.
import { columnPiece } from './basalt.js';
import { siteMaps } from './fionnsway-site.js';
import { meshletLevels, ready } from './meshlet-levels.js';

self.onmessage = async ({ data: { part, pieces, detail } }) => {
  if (part === 'maps') {
    const maps = siteMaps();
    self.postMessage({ part, maps }, [maps.buffer]);
    return;
  }
  await ready;
  for (const { kind, shape } of pieces) {
    const began = performance.now();
    const made = meshletLevels(columnPiece(kind, shape, detail));
    self.postMessage({ part, kind, shape, made, took: performance.now() - began }, [made.vertexArray.buffer, made.indexArray.buffer, made.chunkArray.buffer]);
  }
};
