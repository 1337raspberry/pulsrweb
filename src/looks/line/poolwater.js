// The whole ridge as the water of a deep pool, lit from under: it mirrors the hall at a
// glance, shows the tiles of its floor head on, and its peaks glow in the row's colours.
import { liquidSkin, liquidSurface } from '../lib/line-liquid.js';

export default {
  name: 'poolwater',
  home: true,
  build: (c) => liquidSkin(c, 'water'),
  surface: liquidSurface('water'),
};
