// A faint bloom on the very hottest light alone: only what is brighter than white, a lamp or
// its reflection in polished metal, spills a little over what is round it, as it does in a
// lens. Everything else is left exactly as it is, so blacks stay black.
import { float, max, min, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

// The most of a highlight that counts, over white, so that one hot pixel does not flare.
const MOST = 1.6;
// How strong the spill is, how much a beat adds to it, and how far it reaches (0 to 1).
const STRENGTH = 0.3;
const ON_BEAT = 0.14;
const REACH = 0.45;

export default {
  name: 'gleam',
  build: ({ colour, signals }) => {
    const over = min(max(colour.rgb.sub(1), vec3(0)), vec3(MOST));
    const spill = bloom(vec4(over, 1), float(STRENGTH).add(signals.beat.mul(ON_BEAT)), REACH, 0);
    return { output: vec4(colour.rgb.add(spill.rgb), 1), dispose: () => spill.dispose() };
  },
};
