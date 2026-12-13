// Works out a part of the noise tables away from the page (see noise.js) and hands it back:
// some layers of the 3D table, or the 2D tables.
import { bakeNoise2, bakeNoise3, bakeWorley2, NOISE3 } from './noise-tables.js';

self.onmessage = ({ data: { part, from, to } }) => {
  if (part === 'layers') {
    const layers = bakeNoise3(NOISE3, from, to);
    self.postMessage({ part, from, layers }, [layers.buffer]);
  } else {
    const noise2 = bakeNoise2();
    const worley = bakeWorley2();
    self.postMessage({ part, noise2, worley }, [noise2.buffer, worley.buffer]);
  }
};
