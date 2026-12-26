import { expect, test } from 'vitest';
import { InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three/webgpu';
import { vec3 } from 'three/tsl';
import tubecube from '../src/looks/object/tubecube.js';

// The corner of the pipe where it runs twice along each edge, and an edge that meets it.
const NEAR = new Vector3(1, -1, 1).normalize();
const EDGE = new Vector3(0, 1, 0);

test('the tubecube always appears as the emblem, whoever looks and however often', () => {
  const material = new MeshBasicMaterial();
  const cube = tubecube.build({ coat: () => ({ material, plain: material }), stops: [vec3(0), vec3(0.5), vec3(1)] });
  let mesh = null;
  cube.object.traverse((part) => { if (part instanceof InstancedMesh) mesh ??= part; });
  const [at, turn, size, matrix] = [new Vector3(), new Quaternion(), new Vector3(), new Matrix4()];
  // How squarely each cube shows the camera that corner, 1 when it does, and how far to the
  // side the edge under the corner leans.
  const seen = (camera, i) => {
    mesh.getMatrixAt(i, matrix);
    matrix.decompose(at, turn, size);
    const eye = camera.position.clone().sub(at).normalize();
    const side = new Vector3().crossVectors(new Vector3(0, 1, 0), eye).normalize();
    const edge = EDGE.clone().applyQuaternion(turn);
    expect(edge.y).toBeLessThan(0);
    return { square: NEAR.clone().applyQuaternion(turn).dot(eye), leans: Math.abs(edge.dot(side)) };
  };
  for (const position of [new Vector3(0, 3, 17), new Vector3(-14, 9, 6), new Vector3(5, 1, 12)]) {
    const camera = { position };
    cube.setCount(2);
    cube.frame({ dt: 1 / 60, camera });
    for (const i of [0, 1]) {
      const { square, leans } = seen(camera, i);
      expect(square).toBeGreaterThan(0.9999);
      expect(leans).toBeLessThan(0.01);
    }
    // It turns from there, and is taken out part of the way round.
    for (let n = 0; n < 700; n++) cube.frame({ dt: 1 / 60, camera });
    expect(seen(camera, 0).square).toBeLessThan(0.9);
    cube.setCount(0);
    for (let n = 0; n < 400; n++) cube.frame({ dt: 1 / 60, camera });
    expect(cube.leaving()).toBe(false);
  }
});
