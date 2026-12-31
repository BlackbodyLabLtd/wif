import * as THREE from 'three';
import { BOARD_H, BOARD_W } from './Layout.js';

/**
 * Creates a warm walnut wood tabletop texture inspired by the Visual Identity photography.
 */
function createTabletopTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Base warm wood gradient
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#8d624c');
  grad.addColorStop(0.5, '#7c533f');
  grad.addColorStop(1, '#6c4735');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle horizontal wood grain streaks
  for (let i = 0; i < 160; i++) {
    const y = (i / 160) * 512;
    const alpha = 0.03 + Math.random() * 0.06;
    ctx.strokeStyle = i % 2 === 0 ? `rgba(48, 28, 18, ${alpha})` : `rgba(182, 138, 108, ${alpha})`;
    ctx.lineWidth = 1 + Math.random() * 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      170,
      y + (Math.random() - 0.5) * 10,
      340,
      y + (Math.random() - 0.5) * 10,
      512,
      y
    );
    ctx.stroke();
  }

  // Soft warm studio vignette
  const vig = ctx.createRadialGradient(256, 256, 120, 256, 256, 370);
  vig.addColorStop(0, 'rgba(255, 245, 230, 0.06)');
  vig.addColorStop(1, 'rgba(28, 18, 12, 0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SceneManager {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x5b3c2d);

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.5, 100);
    this.camera.up.set(0, 0, -1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    container.appendChild(this.renderer.domElement);

    this._setupLights();
    this._setupTabletop();
    this.resize();
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xfff7ea, 0x5c4234, 1.15);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xfff5e4, 1.25);
    dir.position.set(5, 18, 6);
    dir.castShadow = true;
    dir.shadow.mapSize.width = 1024;
    dir.shadow.mapSize.height = 1024;
    dir.shadow.camera.near = 4;
    dir.shadow.camera.far = 36;
    const d = 12;
    dir.shadow.camera.left = -d;
    dir.shadow.camera.right = d;
    dir.shadow.camera.top = d;
    dir.shadow.camera.bottom = -d;
    dir.shadow.bias = -0.0005;
    this.scene.add(dir);

    const fill = new THREE.DirectionalLight(0xd9ece5, 0.35);
    fill.position.set(-7, 10, -6);
    this.scene.add(fill);
  }

  _setupTabletop() {
    const tableGeo = new THREE.PlaneGeometry(42, 42);
    tableGeo.rotateX(-Math.PI / 2);
    const tableMat = new THREE.MeshStandardMaterial({
      map: createTabletopTexture(),
      roughness: 0.85,
      metalness: 0.02,
    });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.receiveShadow = true;
    this.scene.add(table);

    // Subtle botanical mat divider lines for the 3 vertical sessions
    const lineMat = new THREE.MeshBasicMaterial({
      color: 0xf4efe4,
      transparent: true,
      opacity: 0.14,
    });
    for (const z of [-3.3, 3.3]) {
      const lineGeo = new THREE.PlaneGeometry(BOARD_W * 0.94, 0.025);
      lineGeo.rotateX(-Math.PI / 2);
      const line = new THREE.Mesh(lineGeo, lineMat);
      line.position.set(0, 0.005, z);
      this.scene.add(line);
    }
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);

    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);

    // Compute camera height so the entire BOARD_W x BOARD_H fits comfortably
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const tanHalfV = Math.tan(vFovRad / 2);
    const distForH = (BOARD_H * 0.525) / tanHalfV;
    const distForW = (BOARD_W * 0.535) / (tanHalfV * aspect);
    const camY = Math.max(distForH, distForW);

    this.camera.position.set(0, camY, 0);
    this.camera.lookAt(0, 0, 0);
  }

  /**
   * Projects a 3D world point {x, y, z} to 2D CSS pixel coordinates inside container.
   */
  worldToScreen(point) {
    const v = new THREE.Vector3(point.x, point.y, point.z);
    v.project(this.camera);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
    };
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
