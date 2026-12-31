import * as THREE from 'three';
import { ALL_CARDS, CARD_BACK_IMAGE } from '../data/cards.js';
import { BRAND_COLORS } from '../game/types.js';
import { CARD_H, CARD_THICKNESS, CARD_W } from './Layout.js';

const cardTexCache = new Map();
let forbiddenTex = null;
let whiteGlowTex = null;
let sharedCardGeo = null;
let sharedEdgeMat = null;

/**
 * Reliable iOS Safari + desktop WebGL texture loader:
 * Renders each JPEG into an offscreen 512x672 canvas pre-filled with warm ivory
 * (so it never renders black while loading) with LinearFilter & generateMipmaps=false
 * to avoid mobile NPOT/mipmap black-texture bugs.
 */
function getCardTexture(url, rotate180 = false) {
  const key = `${url}|${rotate180 ? '180' : '0'}`;
  if (cardTexCache.has(key)) return cardTexCache.get(key);

  const W = 512;
  const H = 672;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = BRAND_COLORS.paper;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;

  const loadImg = (attempt = 0) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.save();
      ctx.fillStyle = BRAND_COLORS.paper;
      ctx.fillRect(0, 0, W, H);
      if (rotate180) {
        ctx.translate(W / 2, H / 2);
        ctx.rotate(Math.PI);
        ctx.drawImage(img, -W / 2, -H / 2, W, H);
      } else {
        ctx.drawImage(img, 0, 0, W, H);
      }
      ctx.restore();
      tex.needsUpdate = true;
    };
    img.onerror = () => {
      if (attempt < 2) {
        setTimeout(() => loadImg(attempt + 1), 350 * (attempt + 1));
      }
    };
    img.src = attempt === 0 ? url : `${url}?retry=${attempt}`;
  };

  loadImg(0);
  cardTexCache.set(key, tex);
  return tex;
}

export function preloadAllCardTextures() {
  getCardTexture(CARD_BACK_IMAGE, true);
  for (const card of ALL_CARDS) {
    getCardTexture(card.image, false);
  }
}

function getWhiteGlowTexture() {
  if (whiteGlowTex) return whiteGlowTex;
  const W = 256;
  const H = 336;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Outer soft white glow + crisp bright white outline
  ctx.clearRect(0, 0, W, H);
  ctx.shadowColor = 'rgba(255, 255, 255, 0.98)';
  ctx.shadowBlur = 18;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 12;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  // Second pass for crisp inner white edge
  ctx.shadowBlur = 6;
  ctx.lineWidth = 7;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  whiteGlowTex = new THREE.CanvasTexture(canvas);
  whiteGlowTex.colorSpace = THREE.SRGBColorSpace;
  whiteGlowTex.generateMipmaps = false;
  whiteGlowTex.minFilter = THREE.LinearFilter;
  whiteGlowTex.magFilter = THREE.LinearFilter;
  return whiteGlowTex;
}

function getForbiddenTexture() {
  if (forbiddenTex) return forbiddenTex;
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(30, 33, 32, 0.72)';
  ctx.beginPath();
  ctx.arc(96, 96, 76, 0, Math.PI * 2);
  ctx.fill();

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
  forbiddenTex.generateMipmaps = false;
  forbiddenTex.minFilter = THREE.LinearFilter;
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
      map: getCardTexture(cardData.image, false),
      roughness: 0.55,
      metalness: 0.02,
    });
    // Rotate deck back image 180 degrees so it is right-side-up when face-down (rotation.z = Math.PI)
    const backMat = new THREE.MeshStandardMaterial({
      map: getCardTexture(CARD_BACK_IMAGE, true),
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

    // White glowing outline highlight around the card
    const ringGeo = new THREE.PlaneGeometry(CARD_W + 0.34, CARD_H + 0.34);
    ringGeo.rotateX(-Math.PI / 2);
    this.highlightMat = new THREE.MeshBasicMaterial({
      map: getWhiteGlowTexture(),
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.highlightMesh = new THREE.Mesh(ringGeo, this.highlightMat);
    this.highlightMesh.position.y = CARD_THICKNESS * 0.65;
    this.highlightMesh.renderOrder = 10;
    this.highlightMesh.visible = false;
    this.group.add(this.highlightMesh);

    // Floating "forbidden" icon on top of card
    const forbidGeo = new THREE.PlaneGeometry(1.3, 1.3);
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

  setHighlighted(show) {
    this.highlightMesh.visible = show;
  }

  pulseGlow(timeSec) {
    if (!this.highlightMesh.visible) return;
    this.highlightMat.opacity = 0.68 + 0.28 * Math.sin(timeSec * 5.5);
  }
}
