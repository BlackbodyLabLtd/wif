import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CUBE_SIZE } from './Layout.js';

let sharedCubeGeo = null;
let sharedCubeGlowGeo = null;

function getSharedCubeGeo() {
  if (!sharedCubeGeo) {
    sharedCubeGeo = new RoundedBoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE, 3, CUBE_SIZE * 0.14);
  }
  if (!sharedCubeGlowGeo) {
    const s = CUBE_SIZE * 1.24;
    sharedCubeGlowGeo = new RoundedBoxGeometry(s, s, s, 3, s * 0.14);
  }
  return { sharedCubeGeo, sharedCubeGlowGeo };
}

export class CubeMesh {
  constructor(cubeIndex) {
    this.cubeIndex = cubeIndex;
    const { sharedCubeGeo: geo, sharedCubeGlowGeo: glowGeo } = getSharedCubeGeo();

    this.group = new THREE.Group();
    this.group.userData = { kind: 'cube', cubeIndex };

    const mat = new THREE.MeshStandardMaterial({
      color: 0x1a1c1b,
      roughness: 0.35,
      metalness: 0.18,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.userData = this.group.userData;
    this.group.add(this.mesh);

    this.glowMat = new THREE.MeshBasicMaterial({
      color: 0xc0a55c, // Exact gold from Y1.svg
      transparent: true,
      opacity: 0.65,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.glowMesh = new THREE.Mesh(glowGeo, this.glowMat);
    this.glowMesh.visible = false;
    this.group.add(this.glowMesh);
  }

  setSelected(selected) {
    this.glowMesh.visible = selected;
  }

  pulseGlow(timeSec) {
    if (!this.glowMesh.visible) return;
    this.glowMat.opacity = 0.5 + 0.25 * Math.sin(timeSec * 6.0);
  }
}
