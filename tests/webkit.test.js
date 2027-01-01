import { describe, expect, test } from 'vitest';
import { freshShaders, isWebKit, keepMemory, losesMemoryless } from '../src/scene/webkit.js';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';

describe('which browsers lose the device over a memoryless texture', () => {
  test('WebKit before 28, whatever is built on it', () => {
    expect(losesMemoryless(`${MAC}/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15`)).toBe(true);
    expect(losesMemoryless(`${IPHONE} Version/27.10 Mobile/15E148 Safari/604.1`)).toBe(true);
    expect(losesMemoryless(`${IPHONE} CriOS/150.0.0.0 Mobile/15E148 Safari/604.1`)).toBe(true);
    // A web view gives no version.
    expect(losesMemoryless(`${MAC}/605.1.15 (KHTML, like Gecko)`)).toBe(true);
  });

  test('a later WebKit is still told from Chromium, which says AppleWebKit too', () => {
    expect(isWebKit(`${MAC}/605.1.15 (KHTML, like Gecko) Version/28.0 Safari/605.1.15`)).toBe(true);
    expect(isWebKit(`${MAC}/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36`)).toBe(false);
  });

  test('not WebKit from 28 on, nor any other engine', () => {
    expect(losesMemoryless(`${MAC}/605.1.15 (KHTML, like Gecko) Version/28.0 Safari/605.1.15`)).toBe(false);
    expect(losesMemoryless(`${MAC}/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36`)).toBe(false);
    expect(losesMemoryless('Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:150.0) Gecko/20100101 Firefox/150.0')).toBe(false);
    expect(losesMemoryless('')).toBe(false);
  });
});

test('a device kept from memoryless textures makes the same textures with memory', () => {
  const made = [];
  const device = {
    createTexture(descriptor) {
      made.push(descriptor);
      return this;
    },
  };
  keepMemory(device, 32);
  const asked = { label: 'samples', sampleCount: 4, usage: 16 | 32 };
  expect(device.createTexture(asked)).toBe(device);
  device.createTexture({ label: 'plain', usage: 16 | 4 });
  expect(made).toEqual([
    { label: 'samples', sampleCount: 4, usage: 16 },
    { label: 'plain', usage: 16 | 4 },
  ]);
  expect(asked.usage).toBe(16 | 32);
});

test('no copy of a shader goes into more than a few pipelines', () => {
  let shaders = 0;
  const pipelines = [];
  const make = (descriptor) => {
    pipelines.push(descriptor);
    return descriptor;
  };
  const device = {
    createShaderModule: ({ code }) => ({ code, number: shaders++ }),
    createRenderPipeline: make,
    createRenderPipelineAsync: make,
    createComputePipeline: make,
    createComputePipelineAsync: make,
  };
  freshShaders(device);
  // three describes every shader in the same object, and empties it after each.
  const described = {};
  const shaderOf = (code) => {
    described.code = code;
    const shader = device.createShaderModule(described);
    described.code = '';
    return shader;
  };
  const shared = shaderOf('shared');
  const asked = { label: 'pass', vertex: { module: shared, entryPoint: 'main' } };
  for (let i = 0; i < 100; i++) {
    const fragment = { module: shaderOf(`own ${i}`), entryPoint: 'main' };
    device[i % 2 ? 'createRenderPipeline' : 'createRenderPipelineAsync']({ ...asked, fragment });
  }
  const uses = new Map();
  for (const { label, vertex, fragment } of pipelines) {
    expect(label).toBe('pass');
    expect([vertex.module.code, vertex.entryPoint]).toEqual(['shared', 'main']);
    uses.set(vertex.module, (uses.get(vertex.module) ?? 0) + 1);
    uses.set(fragment.module, (uses.get(fragment.module) ?? 0) + 1);
  }
  expect(Math.max(...uses.values())).toBeLessThanOrEqual(16);
  expect(pipelines.map(({ fragment }) => fragment.module.code)).toEqual(Array.from({ length: 100 }, (_, i) => `own ${i}`));
  expect(asked.vertex.module).toBe(shared);
  // One made some other way is left as it is.
  const other = { compute: { module: { code: 'other' }, entryPoint: 'main' } };
  expect(device.createComputePipeline(other)).toEqual(other);
});
