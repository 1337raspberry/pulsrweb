// The floor of polished tiles (see vapor.js) with its sun low behind the ridge: the peaks,
// the busts and the balls throw long soft shadows towards the eye, and the hills mirror one
// another, worked out by following rays through the ridge as it stands (see low-sun.js).
import { lowSunOf } from '../lib/low-sun.js';
import vapor, { sunlit } from './vapor.js';

export default {
  ...vapor,
  name: 'plaza',
  // Its rows are read by the rays as they flow away from the eye, and only so.
  flows: ['away'],
  build: (s) => sunlit(s, lowSunOf(s)),
};
