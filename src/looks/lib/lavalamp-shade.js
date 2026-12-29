// What the goo out of the lava lamp does to what it lies on or nears: a soft dark patch under each
// lump, on the table and on the amplifier's top, with a little of the goo's own colour in it. Each
// patch is a flat square laid on top of the surface, so nothing of the room's has to know of the goo.
import { CustomBlending, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor } from 'three/webgpu';
import { Fn, abs, attribute, length, mix, positionGeometry, positionWorld, smoothstep, varying, vec2, vec3, vec4 } from 'three/tsl';
import { MOST } from './lavalamp-lumps.js';
import { AMP, TABLE } from './lavalamp-sizes.js';

// How far over each surface the patches are laid, in world units, and how high over it a lump may
// be and still be told on it.
const OVER = 0.012;
const HIGHEST = 1.7;
// How dark it is right under a lump that lies there, and how much of its light comes back.
const DARK = 0.86;
const TINT = 0.09;
const WOOD = vec3(0.6, 0.36, 0.26);
const [AX, , AZ] = AMP.at;
const [COS, SIN] = [Math.cos(AMP.turn), Math.sin(AMP.turn)];

// The patches for the look being built with the context `c`, lit by the lamp's `light` and the
// `flash` of a drop, both uniforms.
export function createShade(c, light, flash) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  // Where a patch lies and how wide it is (x, y, z, half), and how dark, how lit, how far its
  // edge is spread (0 to 1) and which tone of the palette it has.
  const laid = new InstancedBufferAttribute(new Float32Array(MOST * 8), 4).setUsage(DynamicDrawUsage);
  const told = new InstancedBufferAttribute(new Float32Array(MOST * 8), 4).setUsage(DynamicDrawUsage);
  geometry.setAttribute('laid', laid);
  geometry.setAttribute('told', told);
  geometry.instanceCount = 0;

  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  const at = attribute('laid', 'vec4');
  const to = attribute('told', 'vec4');
  material.positionNode = at.xyz.add(positionGeometry.mul(at.w));
  const [, middle, highest] = c.stops;
  const seen = Fn(() => {
    const kind = varying(to).toVar();
    const off = length(varying(positionGeometry.xz)).toVar();
    // Firm where it touches, all but nothing at the edge of the patch.
    const firm = smoothstep(mix(0.42, 0, kind.z), 1, off).oneMinus().toVar();
    // It ends where its surface does.
    const p = positionWorld.toVar();
    const inAmp = vec2(p.x.sub(AX).mul(COS).sub(p.z.sub(AZ).mul(SIN)), p.x.sub(AX).mul(SIN).add(p.z.sub(AZ).mul(COS))).toVar();
    const inTable = vec2(p.x.sub((TABLE.x[0] + TABLE.x[1]) / 2), p.z.sub((TABLE.z[0] + TABLE.z[1]) / 2)).toVar();
    const inside = (q, x, z) => smoothstep(0, 0.03, vec2(x, z).sub(abs(q)).toVar().x).mul(smoothstep(0, 0.03, vec2(x, z).sub(abs(q)).y));
    const on = mix(inside(inTable, (TABLE.x[1] - TABLE.x[0]) / 2 - 0.05, (TABLE.z[1] - TABLE.z[0]) / 2 - 0.05), inside(inAmp, AMP.size[0] / 2 - 0.05, AMP.size[2] / 2 - 0.05), smoothstep(AMP.size[1] - 0.2, AMP.size[1] - 0.1, p.y));
    const own = mix(highest, middle, smoothstep(0.25, 0.95, kind.w));
    // Light through the goo falls round it, on wood that takes the blue out of it.
    const round = smoothstep(0.35, 1, off).oneMinus();
    const warm = own.mul(round).mul(kind.y).mul(light.glow.mul(0.6).add(flash.mul(2)).add(mix(0.25, 0.7, c.light))).mul(WOOD).mul(TINT);
    return vec4(warm.mul(on), firm.mul(kind.x).mul(on).mul(mix(1, 0.7, c.light)));
  })().toVar();
  material.colorNode = seen.rgb;
  material.opacityNode = seen.a;
  material.premultipliedAlpha = true;
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;

  function put(n, x, y, z, half, dark, lit, soft, tone) {
    laid.array.set([x, y, z, half], n * 4);
    told.array.set([dark, lit, soft, tone], n * 4);
  }
  // Lays a patch for each lump near the table, and near the amplifier's top.
  function lay({ heads, spans, lumps }) {
    let n = 0;
    for (let i = 0; i < lumps; i++) {
      const h = heads[i];
      const [dx, dz] = [h.x - AX, h.z - AZ];
      const [ix, iz] = [Math.abs(dx * COS - dz * SIN) - AMP.size[0] / 2, Math.abs(dx * SIN + dz * COS) - AMP.size[2] / 2];
      const tone = (Math.floor(spans[i].w) * 0.618) % 1;
      for (const y of [0, AMP.size[1]]) {
        // Clear of the edge by more than its own width, it can throw nothing on that surface.
        if (y ? Math.max(ix, iz) > 0.6 || h.y < y - 0.15 : Math.max(ix, iz) < -0.1 && h.y > 1) continue;
        const gap = Math.max(h.y - h.w * 0.6 - y, 0);
        if (gap > HIGHEST) continue;
        // One that has all but sunk in, as it is drawn away, darkens nothing.
        const stands = Math.min(Math.max((h.y + h.w - y) / (h.w * 0.4), 0), 1);
        const near = 1 - gap / HIGHEST;
        // The higher it is the wider and the fainter its patch, and the further from the lamp.
        const half = h.w * (1.8 + gap * 1.2) + 0.12;
        const out = 1 + 0.12 * gap + (0.3 * h.w) / Math.max(Math.hypot(h.x, h.z), 0.3);
        put(n++, h.x * out, y + OVER, h.z * out, half, DARK * near * near * near * stands, near * near * stands, Math.min(0.25 + gap * 1.2, 1), tone);
      }
    }
    geometry.instanceCount = Math.max(n, 1);
    if (!n) put(0, 0, -50, 0, 0.01, 0, 0, 0, 0);
    laid.needsUpdate = told.needsUpdate = true;
  }
  return { mesh, lay };
}
