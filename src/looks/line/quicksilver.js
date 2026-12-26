// The whole ridge as liquid metal in a pool, poured as smooth as glass: every peak shows the
// hall, the balls and every other peak, and what they show in their turn.
import { liquidSkin, liquidSurface } from '../lib/line-liquid.js';

export default {
  name: 'quicksilver',
  build: (c) => liquidSkin(c, 'metal'),
  surface: liquidSurface('metal'),
};
