import * as THREE from 'three';

const boneMatrixScratch = new THREE.Matrix4();
const blendedScratch = new THREE.Matrix4();
const normalMatrixScratch = new THREE.Matrix3();
const vectorScratch = new THREE.Vector3();

/**
 * Replaces every skinned mesh below `root` with a static mesh frozen in the current pose.
 * Skinning uses float32 world-space bone matrices, which lose all precision for
 * metre-sized models placed millions of kilometres from the origin.
 * Call it while `root` is still near the origin with up-to-date world matrices.
 */
export function bakeSkinnedMeshes(root: THREE.Object3D): void {
  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.SkinnedMesh) skinnedMeshes.push(object);
  });
  for (const skinned of skinnedMeshes) {
    const baked = new THREE.Mesh(bakeGeometry(skinned), skinned.material);
    baked.name = skinned.name;
    baked.position.copy(skinned.position);
    baked.quaternion.copy(skinned.quaternion);
    baked.scale.copy(skinned.scale);
    skinned.parent?.add(baked);
    skinned.removeFromParent();
  }
}

function bakeGeometry(mesh: THREE.SkinnedMesh): THREE.BufferGeometry {
  mesh.skeleton.update();
  const source = mesh.geometry;
  const position = source.getAttribute('position');
  const normal = source.getAttribute('normal');
  const tangent = source.getAttribute('tangent');
  const skinIndex = source.getAttribute('skinIndex');
  const skinWeight = source.getAttribute('skinWeight');
  const { boneMatrices } = mesh.skeleton;

  const positions = new Float32Array(position.count * 3);
  const normals = normal ? new Float32Array(position.count * 3) : null;
  const tangents = tangent ? new Float32Array(position.count * 4) : null;
  for (let index = 0; index < position.count; index += 1) {
    blendedScratch.elements.fill(0);
    for (let influence = 0; influence < 4; influence += 1) {
      const weight = skinWeight.getComponent(index, influence);
      if (weight === 0) continue;
      boneMatrixScratch.fromArray(boneMatrices!, skinIndex.getComponent(index, influence) * 16);
      for (let element = 0; element < 16; element += 1) {
        blendedScratch.elements[element] += weight * boneMatrixScratch.elements[element];
      }
    }
    blendedScratch.premultiply(mesh.bindMatrixInverse).multiply(mesh.bindMatrix);

    vectorScratch.fromBufferAttribute(position, index).applyMatrix4(blendedScratch).toArray(positions, index * 3);
    normalMatrixScratch.getNormalMatrix(blendedScratch);
    if (normal && normals) {
      vectorScratch.fromBufferAttribute(normal, index).applyMatrix3(normalMatrixScratch).normalize().toArray(normals, index * 3);
    }
    if (tangent && tangents) {
      vectorScratch.fromBufferAttribute(tangent, index).applyMatrix3(normalMatrixScratch).normalize().toArray(tangents, index * 4);
      tangents[index * 4 + 3] = tangent.getW(index);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(source.getIndex());
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (normals) geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (tangents) geometry.setAttribute('tangent', new THREE.BufferAttribute(tangents, 4));
  for (const name of ['uv', 'uv1', 'color']) {
    const attribute = source.getAttribute(name);
    if (attribute) geometry.setAttribute(name, attribute);
  }
  geometry.computeBoundingSphere();
  return geometry;
}
