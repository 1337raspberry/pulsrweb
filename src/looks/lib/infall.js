// How the music is laid out on the disk round a black hole, for everything that draws it. The
// live row is the disk's rim, the spectrum running from the bass at the front round both
// sides to the treble at the back, its levels standing up out of the disk's plane. Older rows
// lie further in, so a sound falls towards the hole as it is forgotten, and turns further the
// nearer it gets, which winds its peaks out into spirals.
//
// Lengths are in units of the hole's radius, the hole at the world's origin.
import { Fn, clamp, cos, float, floor, fract, int, ivec2, max, min, mix, normalize, pow, select, sin, smoothstep, sqrt, textureLoad, vec3 } from 'three/tsl';
import { PLACES } from './crests.js';

// The disk's rim, and where what falls is lost to sight.
export const RIM = 12;
export const LOST = 1.75;
// The last orbit that holds: inside it what is on the disk drops straight in.
export const LAST_ORBIT = 3;
// Rows run into their neighbours as they age: how many rows back it begins and is complete,
// and how many rows to either side it reaches.
const BLENDS = [3, 45];
const BLEND = 2.6;
// How a row's place in time is laid along the way in: over 1, slow at the rim and fast within.
const HASTE = 1.12;
// How far round a row has turned at the last orbit, in radians.
const WOUND = 3.1;
// A peak at the rim stands this share of what it would on the flat ridge.
const RISES = 0.5;
// The height setting is taken as it is up to EASED, and comes to no more than TALLEST.
const EASED = 0.5;
const TALLEST = 0.64;
// A peak keeps this share of its height at the rim, falling with distance to none at LEVEL.
const LEVEL = 2.8;
const SINKS = 1.7;
const SINKS_ABOVE = 0.6;
// The skirt outside the rim, up which matter streams to the live row's crest: how far out it
// reaches, and how its height falls off across it.
export const SKIRT = 1.9;
const SKIRT_FALL = 2.4;

// `ridge` is the ridge's data (see src/looks/shared.js), and `crested` a texture of its rows in the
// same order, each laid round one side of the disk (lib/crests.js).
// `above` is how high over the disk the eye is, 0 to 1: from up there the old peaks are the
// picture, so they keep more of their height.
export function createInfall(ridge, crested, above) {
  const { newest, capacity, phase, u, HEIGHT } = ridge;
  const span = max(u.rows.sub(1), 1);

  // A row's distance from the hole, `d` rows back from the live one, and how far round it is.
  const radiusAt = (d) => mix(float(RIM), float(LOST), pow(clamp(d.div(span), 0, 1), HASTE));
  const woundAt = (r) => sqrt(float(RIM).div(r)).sub(1).mul(WOUND / (Math.sqrt(RIM / LAST_ORBIT) - 1));
  // The share of its height a peak has kept, that far out.
  const keptAt = (r) => pow(clamp(r.sub(LEVEL).div(RIM - LEVEL), 0, 1), mix(float(SINKS), float(SINKS_ABOVE), above));

  // The row of the history texture that holds row `k` (an int, 0 live).
  const textureRow = (k) => k.lessThanEqual(0).select(int(0), newest.sub(k.sub(1)).add(capacity).mod(capacity).add(1));
  // Row `k`'s place in time, in rows back from the live one.
  const depthOf = (k) => k.lessThanEqual(0).select(float(0), float(k).sub(1).add(phase));

  // The level of the texture's row `row` at `turn`, turns round from the front.
  const levelIn = (turn, row) => {
    const round = fract(turn).mul(2).sub(1).abs().oneMinus();
    const x = round.mul(PLACES - 1).toVar();
    const i = int(floor(x.add(0.5))).toVar();
    const t = x.sub(float(i)).toVar();
    // A smooth curve drawn among the three nearest places.
    const [a, b, e] = [-1, 0, 1].map((o) => textureLoad(crested, ivec2(clamp(i.add(o), 0, PLACES - 1), row)).x);
    const [before, after] = [t.oneMinus(), t.add(1)].map((s) => s.sub(0.5));
    return a.mul(before.mul(before)).add(e.mul(after.mul(after))).mul(0.5).add(b.mul(float(0.75).sub(t.mul(t))));
  };
  // Turns round from the front for an even `share` of the way, 0 to 1: closer together at the
  // front, among the bass's peaks and nearest the eye.
  const gathered = (share) => {
    const side = share.sub(0.5).mul(2);
    return side.mul(side.abs().mul(0.75).add(0.25)).mul(0.5);
  };
  // The level at `turn` as it was heard, `d` rows back from the live one, between two rows
  // where it falls between them.
  const heardAt = (turn, d) => {
    const past = d.sub(phase).toVar();
    const k = int(floor(max(past, 0))).add(1).toVar();
    const young = past.lessThan(0).toVar();
    const t = select(young, d.div(max(phase, 1e-3)), fract(max(past, 0)));
    return mix(levelIn(turn, textureRow(select(young, int(0), k))), levelIn(turn, textureRow(select(young, int(1), k.add(1)))), clamp(t, 0, 1));
  };
  // And as it lies on the disk by then: what is new stands exactly as it was heard, and the
  // older it is the more the rows either side have run into it.
  const levelAt = Fn(([turn, d]) => {
    const run = smoothstep(BLENDS[0], BLENDS[1], d).toVar();
    const sides = heardAt(turn, max(d.sub(run.mul(BLEND)), 0)).add(heardAt(turn, d.add(run.mul(BLEND))));
    return mix(heardAt(turn, d), sides.mul(0.5), run.mul(0.7));
  }).setLayout({ name: 'levelOnDisk', type: 'float', inputs: [{ name: 'turn', type: 'float' }, { name: 'd', type: 'float' }] });
  // World height of a level of 1 at the rim.
  // Past EASED the setting tells less and less, so that from beside the disk the loudest crest
  // stays within the picture; from above there is room for all of it.
  const room = mix(float(TALLEST - EASED), float(2), above);
  const over = max(u.peak.sub(EASED), 0);
  const rise = min(u.peak, EASED).add(over.div(room).negate().exp().oneMinus().mul(room)).mul(HEIGHT * RISES);

  const onDisk = (r, turn, height) => {
    const angle = turn.mul(Math.PI * 2);
    return vec3(sin(angle).mul(r), height, cos(angle).mul(r));
  };

  // The skirt, `x` of the way out from the rim (0 to 1): the share of the live height there.
  const skirtAt = (x) => pow(x.oneMinus().max(0), SKIRT_FALL);

  // How much brighter matter at `p` is, going round as it does there, for coming at the eye
  // or going away from it: over 1 on the side that comes. Gentler than it truly is, so that
  // the side going away can still be read.
  const beamed = (p, eye) => {
    const r = max(p.xz.length(), 1);
    const going = vec3(p.z, 0, p.x.negate()).div(r);
    const pace = sqrt(float(LAST_ORBIT).div(max(r, LAST_ORBIT))).mul(0.4);
    return pow(float(1).sub(pace.mul(going.dot(normalize(eye.sub(p))))), -2.4);
  };

  return { radiusAt, woundAt, keptAt, textureRow, depthOf, levelIn, rise, onDisk, skirtAt, beamed, levelAt, gathered };
}
