import { describe, expect, test } from 'vitest';
import { isWebKit, keepMemory, losesMemoryless } from '../src/scene/webkit.js';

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
