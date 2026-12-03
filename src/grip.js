import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { createHand, bevelDir, GRIPS, HANDLE_R } from './hand.js';
import { buildRacket } from './scene.js';

const BEVEL_COLORS = { 1: 0xff8a3d, 2: 0xf4f6fa, 8: 0x6fb6ff };

export const GRIP_VIEWS = {
  three: { pos: [0.3, 0.2, 0.2], target: [0, 0, -0.03], label: 'Knuckle side' },
  top: { pos: [0.03, 0.4, 0.16], target: [0, 0, -0.05], label: 'Top' },
  thumb: { pos: [-0.32, 0.14, 0.12], target: [0, 0, -0.03], label: 'Thumb side' },
  butt: { pos: [0.0, 0.07, 0.44], target: [0, 0, -0.03], label: 'Butt cap' },
};

// Racket placed with the handle pointing away from the camera (world -Z),
// frame edge up: bevel 1 on top, bevel 3 on the right.
export function createGripScene({ withLabels = false } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x151d2c);
  scene.add(new THREE.HemisphereLight(0xe6efff, 0x30384a, 1.3));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(0.6, 1.2, 0.8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9cc8ff, 1.0);
  rim.position.set(-0.8, 0.2, -0.6);
  scene.add(rim);

  const world = new THREE.Group();
  scene.add(world);

  const racketFrame = new THREE.Group();
  racketFrame.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0)),
  );
  world.add(racketFrame);

  const racket = buildRacket({ handle: false });
  racketFrame.add(racket);

  // Big readable octagonal handle with butt cap.
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x2b2f38, roughness: 0.85, flatShading: true });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(HANDLE_R / Math.cos(Math.PI / 8), HANDLE_R / Math.cos(Math.PI / 8), 0.21, 8), handleMat);
  handle.rotation.y = Math.PI / 8;
  handle.position.y = 0.025;
  racketFrame.add(handle);
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry((HANDLE_R + 0.002) / Math.cos(Math.PI / 8), (HANDLE_R + 0.002) / Math.cos(Math.PI / 8), 0.008, 8),
    new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.5, flatShading: true }),
  );
  cap.rotation.y = Math.PI / 8;
  cap.position.y = -0.082;
  racketFrame.add(cap);

  // Coloured strips on the three bevels we talk about + numbers on the butt cap.
  const side = 2 * HANDLE_R * Math.tan(Math.PI / 8);
  const strips = {};
  for (let b = 1; b <= 8; b++) {
    const phi = ((b - 1) * Math.PI) / 4;
    const d = bevelDir(phi);
    if (BEVEL_COLORS[b]) {
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(side * 0.82, 0.2),
        new THREE.MeshBasicMaterial({ color: BEVEL_COLORS[b], transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
      );
      strip.position.set(d.x * (HANDLE_R + 0.0006), 0.025, d.z * (HANDLE_R + 0.0006));
      strip.rotation.y = Math.atan2(d.x, d.z);
      racketFrame.add(strip);
      strips[b] = strip;
    }
    if (withLabels) {
      const el = document.createElement('div');
      el.className = `bevel-label b${b}`;
      el.textContent = b;
      const lbl = new CSS2DObject(el);
      // Numbers sit at the throat end where the hand never covers them.
      lbl.position.set(d.x * (HANDLE_R + 0.014), 0.118, d.z * (HANDLE_R + 0.014));
      racketFrame.add(lbl);
    }
  }

  const { group: hand, setOpacity } = createHand({ forearm: true, markers: true });
  racketFrame.add(hand);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 10);

  let current = 'eastern';
  let angle = 0; // radians about the handle
  function setGrip(name) {
    current = name;
    const target = GRIPS[name].bevel;
    for (const [b, s] of Object.entries(strips)) s.material.opacity = Number(b) === target ? 0.95 : 0.25;
  }
  setGrip('eastern');

  function targetAngle() {
    const b = GRIPS[current].bevel;
    let a = ((b - 1) * Math.PI) / 4;
    if (a > Math.PI) a -= Math.PI * 2; // bevel 8 = -45°
    return a;
  }

  function tick(dt) {
    angle += (targetAngle() - angle) * Math.min(1, dt * 6);
    hand.rotation.y = angle;
  }
  function snap() {
    angle = targetAngle();
    hand.rotation.y = angle;
  }

  function setLefty(l) {
    world.scale.x = l ? -1 : 1;
  }

  return { scene, camera, setGrip, tick, snap, setLefty, setHandOpacity: setOpacity, get grip() { return current; } };
}

// Full interactive viewer for the grip section.
export function mountGripViewer(container) {
  const g = createGripScene({ withLabels: true });
  const canvas = document.createElement('canvas');
  container.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'grip-labels';
  container.appendChild(labels.domElement);

  const controls = new OrbitControls(g.camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 0.15;
  controls.maxDistance = 0.8;
  controls.enableZoom = false; // keeps page scroll working on phones

  let tween = null;
  function setView(name, instant = false) {
    const v = GRIP_VIEWS[name];
    g.setHandOpacity(name === 'butt' ? 0.35 : 1);
    const mirror = g.lefty ? -1 : 1;
    const pos = new THREE.Vector3(v.pos[0] * mirror, v.pos[1], v.pos[2]);
    const tgt = new THREE.Vector3(...v.target);
    if (instant) {
      g.camera.position.copy(pos);
      controls.target.copy(tgt);
    } else tween = { a: g.camera.position.clone(), at: controls.target.clone(), pos, tgt, k: 0 };
  }
  setView('three', true);

  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(container);

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (visible) {
      const w = container.clientWidth, h = container.clientHeight;
      if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
        renderer.setSize(w, h, false);
        labels.setSize(w, h);
        g.camera.aspect = w / h;
        g.camera.updateProjectionMatrix();
      }
      if (tween) {
        tween.k = Math.min(1, tween.k + dt * 2);
        const e = 1 - Math.pow(1 - tween.k, 3);
        g.camera.position.lerpVectors(tween.a, tween.pos, e);
        controls.target.lerpVectors(tween.at, tween.tgt, e);
        if (tween.k >= 1) tween = null;
      }
      g.tick(dt);
      controls.update();
      renderer.render(g.scene, g.camera);
      labels.render(g.scene, g.camera);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    setGrip: g.setGrip,
    setView,
    debugCam(pos, target) {
      tween = null;
      g.camera.position.set(...pos);
      controls.target.set(...target);
    },
    setLefty(l) {
      g.lefty = l;
      g.setLefty(l);
      setView('three', true);
    },
  };
}
