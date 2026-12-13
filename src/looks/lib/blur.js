// three's Gaussian blur, reading half as often. three's blur takes one texture read for
// each tap of its kernel. Where two neighbouring taps lie one texel apart, a single read
// between them, placed by their weights, gives their weighted sum at once: the texture's
// own linear filtering does the blending. The picture is the same, up to the precision of
// that filtering.
//
// That holds only where the taps are one texel apart in the texture read: the vertical
// pass, which reads the horizontal pass's picture at its own size, with a direction of 1
// downwards; and the horizontal pass with a direction of 1 across when the blur is drawn
// at the size of what it reads (a smaller blur steps over texels of a larger source), from
// a texture filtered linearly. Elsewhere the taps are read one by one, as three does.
import { LinearFilter, NodeMaterial } from 'three/webgpu';
import { Fn, context, convertToTexture, float, texture, uv, vec2, vec4 } from 'three/tsl';
import GaussianBlurNode from 'three/addons/tsl/display/GaussianBlurNode.js';

// The blur's step across and down, in texels, where it is a plain number or a constant
// pair; null where it changes as the picture is drawn.
function stepOf(direction) {
  if (direction === null || direction === undefined) return [1, 1];
  if (typeof direction === 'number') return [direction, direction];
  const value = direction.isConstNode ? direction.value : null;
  if (typeof value === 'number') return [value, value];
  if (value?.isVector2) return [value.x, value.y];
  return null;
}

// A kernel's taps on one side of its middle (offset in texels and weight, the middle at
// 0) folded into reads between neighbours: each pair taken at the point between them that
// their weights give, with the weight of both.
export function pairTaps(weights) {
  const reads = [[0, weights[0]]];
  for (let i = 1; i < weights.length; i += 2) {
    const a = weights[i];
    const b = i + 1 < weights.length ? weights[i + 1] : 0;
    reads.push([(i * a + (i + 1) * b) / (a + b), a + b]);
  }
  return reads;
}

class PairedBlurNode extends GaussianBlurNode {
  static get type() {
    return 'PairedBlurNode';
  }

  setup(builder) {
    const step = stepOf(this.directionNode);
    const source = this.textureNode.value;
    const linear = source?.magFilter === LinearFilter && source?.minFilter !== undefined;
    const pairAcross = !!step && step[0] === 1 && this.resolutionScale === 1 && linear && !this.premultipliedAlpha;
    const pairDown = !!step && step[1] === 1 && !this.premultipliedAlpha;
    if (!pairAcross && !pairDown) return super.setup(builder);

    const uvNode = uv();
    const directionNode = vec2(this.directionNode || 1);
    const kernelSize = 3 + 2 * this.sigma;
    const weights = this._getCoefficients(kernelSize);
    const invSize = this._invSize;
    const blur = (paired) => Fn(([textureNode, passDirection]) => {
      const direction = directionNode.mul(passDirection);
      const reads = paired ? pairTaps(weights) : weights.map((w, i) => [i, w]);
      const sum = vec4(textureNode.sample(uvNode).mul(reads[0][1])).toVar();
      for (let i = 1; i < reads.length; i++) {
        const [at, w] = reads[i];
        const offset = vec2(direction.mul(invSize.mul(float(at)))).toVar();
        sum.addAssign(textureNode.sample(uvNode.add(offset)).add(textureNode.sample(uvNode.sub(offset))).mul(float(w)));
      }
      return sum;
    });

    this._hMaterial = this._hMaterial || new NodeMaterial();
    this._hMaterial.contextNode = context(builder.getSharedContext());
    this._hMaterial.fragmentNode = blur(pairAcross)(this.textureNode, vec2(1, 0));
    this._hMaterial.name = 'Gaussian_blur_horizontal';
    this._hMaterial.needsUpdate = true;

    const vTextureNode = texture(this._horizontalRT.texture, uv());
    this._vMaterial = this._vMaterial || new NodeMaterial();
    this._vMaterial.fragmentNode = blur(pairDown)(vTextureNode, vec2(0, 1));
    this._vMaterial.name = 'Gaussian_blur_vertical';
    this._vMaterial.needsUpdate = true;

    const properties = builder.getNodeProperties(this);
    properties.hTextureNode = this.textureNode;
    properties.vTextureNode = vTextureNode;
    return this._textureNode;
  }
}

// As three's `gaussianBlur(node, direction, sigma, options)`.
export const gaussianBlur = (node, directionNode, sigma, options = {}) => new PairedBlurNode(convertToTexture(node), directionNode, sigma, options);
