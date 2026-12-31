import * as THREE from 'three';
import { CARD_BACK_IMAGE } from '../data/cards.js';
import { BRAND_COLORS } from '../game/types.js';
import { CARD_H, CARD_THICKNESS, CARD_W } from './Layout.js';

const texLoader = new THREE.TextureLoader();
const cardTexCache = new Map();
let forbiddenTex = null;
let sharedCardGeo = null;
let sharedEdgeMat = null;

function getCardTexture(url) {
  if (cardTexCache.has(url)) return cardTexCache.get(url);
  const tex = texLoader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cardTexCache.set(url, tex);
  return tex;
}

function getForbiddenTexture() {
  if (forbiddenTex) return forbiddenTex;
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  // Subtle dark backdrop circle
  ctx.fillStyle = 'rgba(30, 33, 32, 0.72)';
  ctx.beginPath();
  ctx.arc(96, 96, 76, 0, Math.PI * 2);
  ctx.fill();

  // Crisp forbidden circle + diagonal slash
  ctx.strokeStyle = BRAND_COLORS.danger;
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(96, 96, 56, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(56, 56);
  ctx.lineTo(136, 136);
  ctx.stroke();

  forbiddenTex = new THREE.CanvasTexture(canvas);
  forbiddenTex.colorSpace = THREE.SRGBColorSpace;
  return forbiddenTex;
}

function getSharedCardResources() {
  if (!sharedCardGeo) {
    sharedCardGeo = new THREE.BoxGeometry(CARD_W, CARD_THICKNESS, CARD_H);
  }
  if (!sharedEdgeMat) {
    sharedEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xf4efe4,
      roughness: 0.7,
    });
  }
  return { sharedCardGeo, sharedEdgeMat };
}

export class CardMesh {
  constructor(cardData) {
    this.cardId = cardData.id;
    this.cardData = cardData;

    const { sharedCardGeo: geo, sharedEdgeMat: edgeMat } = getSharedCardResources();

    const frontMat = new THREE.MeshStandardMaterial({
      map: getCardTexture(cardData.image),
      roughness: 0.55,
      metalness: 0.02,
    });
    const backMat = new THREE.MeshStandardMaterial({
      map: getCardTexture(CARD_BACK_IMAGE),
      roughness: 0.6,
      metalness: 0.02,
    });

    // BoxGeometry material indices: 0:+X, 1:-X, 2:+Y (front), 3:-Y (back), 4:+Z, 5:-Z
    this.materials = [edgeMat, edgeMat, frontMat, backMat, edgeMat, edgeMat];

    this.group = new THREE.Group();
    this.group.userData = { kind: 'card', cardId: cardData.id };

    this.mesh = new THREE.Mesh(geo, this.materials);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.userData = this.group.userData;
    this.group.add(this.mesh);

    // Floating highlight border for valid placement / Camouflage selection
    const ringGeo = new THREE.PlaneGeometry(CARD_W + 0.16, CARD_H + 0.16);
    ringGeo.rotateX(-Math.PI / 2);
    this.highlightMat = new THREE.MeshBasicMaterial({
      color: 0xc0a55c,
      transparent: true,
      opacity: 0.75,
    });
    this.highlightMesh = new THREE.Mesh(ringGeo, this.highlightMat);
    this.highlightMesh.position.y = -CARD_THICKNESS * 0.4;
    this.highlightMesh.visible = false;
    this.group.add(this.highlightMesh);

    // Floating "forbidden" icon on top of card
    const forbidGeo = new THREE.PlaneGeometry(1.15, 1.15);
    forbidGeo.rotateX(-Math.PI / 2);
    const forbidMat = new THREE.MeshBasicMaterial({
      map: getForbiddenTexture(),
      transparent: true,
      depthTest: false,
    });
    this.forbiddenMesh = new THREE.Mesh(forbidGeo, forbidMat);
    this.forbiddenMesh.position.y = 0.25;
    this.forbiddenMesh.renderOrder = 20;
    this.forbiddenMesh.visible = false;
    this.group.add(this.forbiddenMesh);
  }

  setForbidden(show) {
    this.forbiddenMesh.visible = show;
  }

  setHighlighted(show, colorHex = 0xc0a55c) {
    this.highlightMesh.visible = show;
    this.highlightMat.color.setHex(colorHex);
  }
}
