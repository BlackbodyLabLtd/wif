import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BRAND_COLORS } from '../game/types.js';
import { DIE_SIZE } from './Layout.js';

/**
 * Exact opposite-face mapping on BoxGeometry / RoundedBoxGeometry material slots:
 *   0: +X -> Face 5 (Trailing)
 *   1: -X -> Face 6 (Knowledge)  [opposite 5]
 *   2: +Y -> Face 1 (Focus +2)
 *   3: -Y -> Face 3 (Focus -1)   [opposite 1]
 *   4: +Z -> Face 2 (Focus +1)
 *   5: -Z -> Face 4 (Waiting)    [opposite 2]
 */
const MATERIAL_SLOT_FACES = [5, 6, 1, 3, 2, 4];

// Target Euler angles [x, y, z] so the given face points straight UP (+Y) toward camera
export const FACE_TOP_EULER = {
  1: [0, 0, 0],
  2: [-Math.PI / 2, 0, 0],
  3: [Math.PI, 0, 0],
  4: [Math.PI / 2, 0, 0],
  5: [0, 0, Math.PI / 2],
  6: [0, 0, -Math.PI / 2],
};

const textureCache = new Map();
let sharedDieGeo = null;
let sharedGlowGeo = null;
let sharedVeilMat = null;

function loadSvgFaceTexture(color, faceNum) {
  const key = `${color}-${faceNum}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const prefix = color === 'green' ? 'G' : 'Y';
  const url = `./dice/${prefix}${faceNum}.svg`;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = BRAND_COLORS.ivory;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.fillStyle = BRAND_COLORS.ivory;
    ctx.fillRect(0, 0, 256, 256);
    // Enlarged by 10% compared to previous pad=16 (224px -> 246px)
    const pad = 5;
    ctx.drawImage(img, pad, pad, 256 - pad * 2, 256 - pad * 2);
    tex.needsUpdate = true;
  };
  img.src = url;

  textureCache.set(key, tex);
  return tex;
}

function getSharedGeometries() {
  if (!sharedDieGeo) {
    sharedDieGeo = new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 4, DIE_SIZE * 0.14);
  }
  if (!sharedGlowGeo) {
    const s = DIE_SIZE * 1.15;
    sharedGlowGeo = new RoundedBoxGeometry(s, s, s, 3, s * 0.14);
  }
  if (!sharedVeilMat) {
    // Concealed dark forest cover for "A Pitch-dark Night" on computer dice
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#243430';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#c0a55c';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 108, 108);
    // Subtle crescent moon icon
    ctx.fillStyle = '#c0a55c';
    ctx.beginPath();
    ctx.arc(64, 64, 24, 0.3, Math.PI * 1.75);
    ctx.arc(74, 58, 19, Math.PI * 1.75, 0.3, true);
    ctx.fill();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    sharedVeilMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.75,
      metalness: 0.05,
    });
  }
  return { sharedDieGeo, sharedGlowGeo, sharedVeilMat };
}

export class DieMesh {
  constructor(dieData) {
    this.dieId = dieData.id;
    this.owner = dieData.owner;
    this.color = dieData.color;

    const { sharedDieGeo: geo, sharedGlowGeo: glowGeo } = getSharedGeometries();

    this.normalMaterials = MATERIAL_SLOT_FACES.map((faceNum) => {
      const tex = loadSvgFaceTexture(dieData.color, faceNum);
      return new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.42,
        metalness: 0.04,
      });
    });

    this.group = new THREE.Group();
    this.group.userData = { kind: 'die', dieId: dieData.id, owner: dieData.owner };

    this.mesh = new THREE.Mesh(geo, this.normalMaterials);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.userData = this.group.userData;
    this.group.add(this.mesh);

    // White glowing outline shell for both player and AI dice
    this.glowMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.glowMesh = new THREE.Mesh(glowGeo, this.glowMat);
    this.glowMesh.visible = false;
    this.group.add(this.glowMesh);

    this.setFaceInstant(dieData.face);
  }

  setFaceInstant(face) {
    const [rx, ry, rz] = FACE_TOP_EULER[face];
    this.group.rotation.set(rx, ry, rz);
  }

  setSelected(selected) {
    this.glowMesh.visible = selected;
  }

  setUsedForEvent(used) {
    for (const mat of this.normalMaterials) {
      if (used) {
        mat.color.setHex(0x8a8c8a);
        mat.opacity = 0.65;
        mat.transparent = true;
      } else {
        mat.color.setHex(0xffffff);
        mat.opacity = 1.0;
        mat.transparent = false;
      }
      mat.needsUpdate = true;
    }
  }

  setConcealed(concealed) {
    const { sharedVeilMat: veilMat } = getSharedGeometries();
    this.mesh.material = concealed ? veilMat : this.normalMaterials;
  }

  pulseGlow(timeSec) {
    if (!this.glowMesh.visible) return;
    const pulse = 0.62 + 0.30 * Math.sin(timeSec * 6.0);
    this.glowMat.opacity = pulse;
  }
}
