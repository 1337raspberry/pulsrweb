// The ridge as one sheet of clear plastic, seen through where it is thin. What shines in it
// and what it is lit by are the scene's to work out (see scene/minidisc.js); with no such
// scene it is a plain sheet in the row's own colour.
import { InstancedMesh, MeshBasicNodeMaterial, DoubleSide, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, SrcColorFactor, ZeroFactor } from 'three/webgpu';
import { Discard, Fn, mix, vec4 } from 'three/tsl';
import { SHEET_SURFACE, sheetSkin } from '../lib/line-sheet.js';

// How many points apart the levels a point is smoothed with are along its row.
const STEP = 2;
// When the sheet is drawn, after everything solid: its depth first, so that only its nearest
// face is seen, then its colour. What it lies on may be drawn between the two, and is then not
// drawn where the sheet hides it, which the scene says (`clear.hides`). A scene lit from behind
// may have what is seen through the sheet dyed by it as well (`clear.dyes`, how much of each
// colour gets through one face): that is drawn before either, for every face there is.
const DRAWN = 6;

export default {
  name: 'polycarb',
  home: true,
  build: (c) => {
    const clear = c.scene?.clear;
    let at = null;
    const skin = sheetSkin(c, (sheet) => {
      at = sheet;
      return { colour: clear ? clear(sheet) : vec4(mix(c.ground, sheet.tint, sheet.fade), 1), curtain: false };
    }, { step: STEP, inside: true });
    const [sheet] = skin.extras?.slice(-1) ?? [];
    if (!clear || !sheet) return skin;
    const { material, object } = sheet;
    // The colour comes ready multiplied by how much it covers.
    Object.assign(material, { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor });
    const depth = new MeshBasicNodeMaterial({ side: DoubleSide, colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 2 });
    depth.positionNode = material.positionNode;
    depth.colorNode = Fn(() => {
      Discard(clear.hides(at).not());
      return vec4(0);
    })();
    let dye = null;
    if (clear.dyes) {
      dye = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
      dye.positionNode = material.positionNode;
      dye.colorNode = vec4(clear.dyes(at), 1);
    }
    const under = [];
    for (const face of [...object.children]) {
      face.renderOrder = DRAWN + 1;
      for (const [made, order] of [[depth, DRAWN], [dye, DRAWN - 0.5]]) {
        if (!made) continue;
        const first = new InstancedMesh(face.geometry, made, face.count);
        first.frustumCulled = false;
        first.userData.copy = face.userData.copy;
        first.renderOrder = order;
        object.add(first);
        under.push(first);
      }
    }
    const { dispose } = sheet;
    sheet.dispose = () => {
      dispose();
      for (const first of under) first.dispose();
      depth.dispose();
      dye?.dispose();
    };
    return skin;
  },
  surface: { ...SHEET_SURFACE, step: STEP },
};
