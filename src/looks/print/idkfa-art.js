// The corridor game's sprites, as scripts/idkfa/bake.mjs photographed and packed them in
// idkfa-art.bin. The file is a length (4 bytes, low first), a list of that length as JSON, and
// then every sprite's pixels one after another, squeezed. The list has a line to each sprite:
// [name, width, height, foot x, foot y].

// Unpacks the file's bytes. Gives the sprites by name, each { w, h, ox, oy, data }, its pixels a
// column at a time.
export async function readArt(buffer) {
  const long = new DataView(buffer).getUint32(0, true);
  const list = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, long)));
  const squeezed = new Blob([new Uint8Array(buffer, 4 + long)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const pixels = new Uint8Array(await new Response(squeezed).arrayBuffer());
  const art = {};
  let at = 0;
  for (const [name, w, h, ox, oy] of list) {
    art[name] = { w, h, ox, oy, data: pixels.subarray(at, at + w * h) };
    at += w * h;
  }
  return art;
}

let coming = null;

// The sprites, fetched the first time they are asked for and kept.
export function fetchArt() {
  coming ??= fetch(new URL('./idkfa-art.bin', import.meta.url))
    .then((answer) => {
      if (!answer.ok) throw new Error(`the sprites did not come: ${answer.status}`);
      return answer.arrayBuffer();
    })
    .then(readArt)
    .catch((error) => {
      coming = null;
      throw error;
    });
  return coming;
}
