// The baked paths of the goo that bursts out of the lava lamp on a drop, read once from
// lavalamp-goo.bin and kept. They are fetched with the first look that has the lamp in it, and
// until they are here a drop goes without its goo.
//
// The file holds how many lumps and how many frames there are (whole numbers of four bytes), the
// frames a second, the furthest any lump goes and the fattest one's radius, both in world units
// (floats of four bytes), and which lump each hangs from (a byte each). Then come the lumps'
// middles, frame by frame, as three whole numbers of two bytes each, from -32767 to 32767 for
// as far as the furthest goes, and their radii in the same order, a byte each.
const PATHS = new URL('./lavalamp-goo.bin', import.meta.url);
const HEAD = 20;

// How many lumps there are, for the shaders, which are written before the file is here.
export const LUMPS = 48;

// What the file holds, once it is here.
export const burst = { paths: null };

export function readPaths(file) {
  const [lumps, frames] = new Uint32Array(file, 0, 2);
  const [fps, reach, fat] = new Float32Array(file, 8, 3);
  if (lumps !== LUMPS) throw new Error(`the goo has ${lumps} lumps, not ${LUMPS}`);
  const middles = HEAD + lumps;
  const radii = middles + frames * lumps * 6;
  return { frames, fps, reach, fat, hangs: new Uint8Array(file, HEAD, lumps), middles: new Int16Array(file, middles, frames * lumps * 3), radii: new Uint8Array(file, radii, frames * lumps) };
}

let arriving = null;
export function fetchBurst() {
  arriving ??= fetch(PATHS)
    .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(`${response.status}`))))
    .then((file) => { burst.paths = readPaths(file); })
    .catch(() => {
      // Asked for again by the next look with the lamp in it.
      arriving = null;
    });
  return arriving;
}
