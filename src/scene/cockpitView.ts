import * as THREE from 'three';
import { mergeStaticMeshes } from './mergeStaticMeshes';

export type CockpitView = {
  render: (renderer: THREE.WebGLRenderer) => void;
  resize: (aspect: number) => void;
};

/** Camera-fixed cockpit frame drawn over the space scene in the internal view. */
export function createCockpitView(aspect: number): CockpitView {
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xb9d3ff, 1.2));
  const light = new THREE.DirectionalLight(0xffead5, 2.4);
  light.position.set(-4, 7, 5);
  scene.add(light);

  const camera = new THREE.PerspectiveCamera(50, aspect, 0.05, 100);
  camera.lookAt(0, 0, -1);
  const cockpit = new THREE.Group();
  scene.add(cockpit);

  const frameMaterial = new THREE.MeshStandardMaterial({ color: '#172b3b', metalness: 0.55, roughness: 0.5 });
  for (const side of [-1, 1]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.13, 3.8, 0.18), frameMaterial);
    frame.position.set(side * 2.35, 0, -3);
    frame.rotation.z = side * -0.12;
    cockpit.add(frame);
  }
  mergeStaticMeshes(cockpit);
  cockpit.scale.x = aspect / (16 / 9);

  return {
    render: (renderer) => {
      renderer.clearDepth();
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = autoClear;
    },
    resize: (newAspect) => {
      camera.aspect = newAspect;
      camera.updateProjectionMatrix();
      cockpit.scale.x = newAspect / (16 / 9);
    },
  };
}
