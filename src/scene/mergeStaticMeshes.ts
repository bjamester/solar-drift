import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Bake direct, opaque mesh children into one draw per material. Call before adding animated parts. */
export function mergeStaticMeshes(parent: THREE.Group): void {
  const batches = new Map<THREE.Material, THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]>();
  for (const child of parent.children) {
    if (!(child instanceof THREE.Mesh) || Array.isArray(child.material) || child.material.transparent) continue;
    const meshes = batches.get(child.material) ?? [];
    meshes.push(child);
    batches.set(child.material, meshes);
  }

  for (const [material, meshes] of batches) {
    if (meshes.length < 2) continue;
    const geometries = meshes.map((mesh) => {
      mesh.updateMatrix();
      return mesh.geometry.clone().applyMatrix4(mesh.matrix);
    });
    const geometry = mergeGeometries(geometries, false);
    for (const temporary of geometries) temporary.dispose();
    if (!geometry) throw new Error('A statikus hajógeometriák nem vonhatók össze.');

    const merged = new THREE.Mesh(geometry, material);
    merged.matrixAutoUpdate = false;
    parent.add(merged);
    for (const mesh of meshes) {
      parent.remove(mesh);
      mesh.geometry.dispose();
    }
  }
}