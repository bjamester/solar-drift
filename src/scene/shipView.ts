import * as THREE from 'three';
import { mergeStaticMeshes } from './mergeStaticMeshes';

type Thruster = {
  direction: THREE.Vector3;
  flames: THREE.Group;
};

export type ShipView = {
  render: (renderer: THREE.WebGLRenderer, external: boolean) => void;
  update: (localThrust: THREE.Vector3, boost: boolean, now: number) => void;
  resize: (aspect: number) => void;
};

export function createShipView(aspect: number): ShipView {
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xb9d3ff, 1.2));
  const light = new THREE.DirectionalLight(0xffead5, 2.4);
  light.position.set(-4, 7, 5);
  scene.add(light);

  const camera = new THREE.PerspectiveCamera(50, aspect, 0.05, 100);
  const ship = new THREE.Group();
  const cockpit = new THREE.Group();
  scene.add(ship, cockpit);

  const hull = new THREE.MeshStandardMaterial({ color: '#b8cbd8', metalness: 0.65, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: '#26394b', metalness: 0.72, roughness: 0.4 });
  const trim = new THREE.MeshStandardMaterial({ color: '#32b5b4', metalness: 0.5, roughness: 0.35, emissive: '#073d43' });
  const glass = new THREE.MeshStandardMaterial({ color: '#315b72', metalness: 0.7, roughness: 0.2 });

  const addBox = (parent: THREE.Object3D, size: [number, number, number], position: [number, number, number], material: THREE.Material): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    parent.add(mesh);
    return mesh;
  };

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.62, 2.7, 6), hull);
  fuselage.rotation.x = -Math.PI / 2;
  ship.add(fuselage);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 10), glass);
  canopy.scale.set(0.9, 0.48, 1.5);
  canopy.position.set(0, 0.36, -0.28);
  ship.add(canopy);

  for (const side of [-1, 1]) {
    const wing = addBox(ship, [1.4, 0.12, 1.05], [side * 0.95, -0.08, 0.3], hull);
    wing.rotation.y = side * -0.22;
    addBox(ship, [0.65, 0.1, 0.14], [side * 1.18, 0.02, 0.53], trim);
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.29, 1.15, 12), dark);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(side * 0.63, -0.16, 0.56);
    ship.add(engine);
    const nozzle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 16), trim);
    nozzle.position.set(side * 0.63, -0.16, 1.14);
    ship.add(nozzle);
    const fin = addBox(ship, [0.08, 0.5, 0.65], [side * 0.65, 0.27, 0.78], dark);
    fin.rotation.z = side * -0.18;
  }
  addBox(ship, [0.15, 0.08, 1.1], [0, 0.37, 0.6], trim);
  mergeStaticMeshes(ship);

  const thrusters: Thruster[] = [];
  const outerFlameMaterial = new THREE.MeshBasicMaterial({ color: '#3bbcff', transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false });
  const innerFlameMaterial = new THREE.MeshBasicMaterial({ color: '#dcffff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const addThruster = (position: [number, number, number], exhaust: THREE.Vector3, size: number): void => {
    const flames = new THREE.Group();
    flames.position.set(...position);
    flames.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), exhaust);
    const outer = new THREE.Mesh(
      new THREE.ConeGeometry(size, size * 4.5, 12),
      outerFlameMaterial,
    );
    outer.position.y = size * 2.25;
    const inner = new THREE.Mesh(
      new THREE.ConeGeometry(size * 0.5, size * 3, 10),
      innerFlameMaterial,
    );
    inner.position.y = size * 1.5;
    flames.add(outer, inner);
    flames.visible = false;
    ship.add(flames);
    thrusters.push({ direction: exhaust.clone().negate(), flames });
  };

  for (const side of [-1, 1]) {
    addThruster([side * 0.63, -0.16, 1.16], new THREE.Vector3(0, 0, 1), 0.2);
    addThruster([side * 0.47, 0, -0.85], new THREE.Vector3(0, 0, -1), 0.09);
    addThruster([side * 1.55, -0.05, 0.3], new THREE.Vector3(side, 0, 0), 0.1);
    addThruster([side * 0.5, -0.38, 0.4], new THREE.Vector3(0, -1, 0), 0.08);
    addThruster([side * 0.5, 0.38, 0.75], new THREE.Vector3(0, 1, 0), 0.08);
  }

  const cockpitFrame = new THREE.MeshStandardMaterial({ color: '#172b3b', metalness: 0.55, roughness: 0.5 });
  for (const side of [-1, 1]) {
    const frame = addBox(cockpit, [0.13, 3.8, 0.18], [side * 2.35, 0, -3], cockpitFrame);
    frame.rotation.z = side * -0.12;
  }
  mergeStaticMeshes(cockpit);
  cockpit.scale.x = aspect / (16 / 9);
  let previousExternal: boolean | undefined;

  return {
    render: (renderer, external) => {
      ship.visible = external;
      cockpit.visible = !external;
      if (external !== previousExternal) {
        if (external) {
          camera.position.set(0, 4.2, 10.5);
          camera.lookAt(0, 0, -0.5);
        } else {
          camera.position.set(0, 0, 0);
          camera.lookAt(0, 0, -1);
        }
        previousExternal = external;
      }
      renderer.clearDepth();
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = autoClear;
    },
    update: (localThrust, boost, now) => {
      for (const { direction, flames } of thrusters) {
        const strength = localThrust.dot(direction);
        flames.visible = strength > 0.001;
        if (flames.visible) {
          const flicker = 0.85 + 0.15 * Math.sin(now * 0.025 + flames.position.x * 7);
          flames.scale.set(1, flicker * (boost ? 1.5 : 1), 1);
        }
      }
    },
    resize: (newAspect) => {
      camera.aspect = newAspect;
      camera.updateProjectionMatrix();
      cockpit.scale.x = newAspect / (16 / 9);
    },
  };
}
