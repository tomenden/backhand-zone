import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { poseAt, makeBallPath, DURATION, CONTACT_T, DIM } from './pose.js';
import { createHuman } from './player.js';

const COLORS = {
  court: 0x3a6ea5,
  outside: 0x4f8a5b,
  line: 0xffffff,
  shoulders: 0xff8a3d,
  hips: 0x6fb6ff,
  trail: 0xffd34d,
  ball: 0xd7f205,
};

export const CAMERAS = {
  side: { pos: [-4.0, 1.45, -0.7], target: [-0.3, 1.0, -0.2], label: 'Side' },
  behind: { pos: [0.6, 1.8, 4.0], target: [-0.35, 1.0, -0.3], label: 'Behind' },
  front: { pos: [-0.9, 1.6, -4.4], target: [-0.3, 1.0, 0], label: 'From the net' },
  top: { pos: [-0.4, 5.2, 1.6], target: [-0.4, 0.4, -0.3], label: 'Top' },
};

const smooth = (a, b, x) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  setupRenderer(renderer);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e1420);
  scene.fog = new THREE.Fog(0x0e1420, 14, 30);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.enableZoom = false; // wheel/pinch would hijack page scrolling
  controls.enablePan = false;

  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x2a3a2a, 1.25));
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.4);
  sun.position.set(-3, 7, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xbcd4ff, 0.7);
  fill.position.set(4, 3, -3);
  scene.add(fill);

  // Mirroring this group turns the right-hander into a left-hander.
  const world = new THREE.Group();
  scene.add(world);
  buildCourt(world);

  const human = createHuman();
  world.add(human.group);
  const racket = buildRacket();
  racket.add(human.rHand);
  world.add(racket);

  // Shoulder / hip lines: visualise the coil (shoulders turn further than hips).
  const lineBar = (color, len) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.02, 0.02),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false }),
    );
    m.renderOrder = 5;
    world.add(m);
    return m;
  };
  const shoulderBar = lineBar(COLORS.shoulders, 1.2);
  const hipBar = lineBar(COLORS.hips, 0.9);

  // Racket-head path across the swing.
  const trailPts = [];
  for (let t = 0.98; t <= 1.66; t += 0.01) trailPts.push(poseAt(t).racketHead);
  const trail = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trailPts), 140, 0.012, 6, false),
    new THREE.MeshBasicMaterial({ color: COLORS.trail, transparent: true, opacity: 0.75 }),
  );
  world.add(trail);

  // Ball, contact marker, contact spot on the court.
  const ballPath = makeBallPath();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.034, 20, 14),
    new THREE.MeshStandardMaterial({ color: COLORS.ball, roughness: 0.8, emissive: 0x2a3300 }),
  );
  ball.castShadow = true;
  world.add(ball);
  const contactRing = new THREE.Mesh(
    new THREE.RingGeometry(0.075, 0.09, 40),
    new THREE.MeshBasicMaterial({ color: COLORS.trail, side: THREE.DoubleSide, transparent: true, opacity: 0, depthTest: false }),
  );
  contactRing.renderOrder = 6;
  contactRing.position.copy(ballPath.contact);
  contactRing.onBeforeRender = (r, s, cam) => {
    contactRing.lookAt(cam.getWorldPosition(new THREE.Vector3()));
    contactRing.updateMatrixWorld();
  };
  world.add(contactRing);
  const contactSpot = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 40),
    new THREE.MeshBasicMaterial({ color: COLORS.trail, transparent: true, opacity: 0.16 }),
  );
  contactSpot.rotation.x = -Math.PI / 2;
  contactSpot.position.set(ballPath.contact.x, 0.006, ballPath.contact.z);
  world.add(contactSpot);

  const options = { trail: true, bodyLines: true, ball: true };
  const forwardLook = new THREE.Vector3(-0.2, 1.1, -10);
  const afterLook = new THREE.Vector3(ballPath.contact.x - 2.5, 1.0, -10);

  function lookTarget(t) {
    if (t < CONTACT_T) {
      const b = ballPath.at(t);
      return b.clone().setY(Math.max(b.y, 0.6));
    }
    // Head stays on the contact point after the ball has gone, then releases.
    const k = smooth(1.55, 1.95, t);
    const r = smooth(2.1, 2.5, t);
    return ballPath.contact.clone().lerp(afterLook, k).lerp(forwardLook, r);
  }

  function update(t, opts = options) {
    const p = poseAt(t);
    human.update(p, lookTarget(t), t);

    racket.position.copy(p.rHand);
    racket.quaternion.setFromRotationMatrix(p.racketM);

    shoulderBar.visible = hipBar.visible = opts.bodyLines;
    shoulderBar.position.copy(p.shoulderC).addScaledVector(p.spineDir, 0.02);
    shoulderBar.rotation.set(0, THREE.MathUtils.degToRad(p.chestYaw), 0);
    hipBar.position.copy(p.pelvis);
    hipBar.rotation.set(0, THREE.MathUtils.degToRad(p.pelvisYaw), 0);

    trail.visible = opts.trail;
    const bp = opts.ball ? ballPath.at(t) : null;
    ball.visible = !!bp;
    if (bp) ball.position.copy(bp);

    const near = Math.max(0, 1 - Math.abs(t - CONTACT_T) / 0.12);
    contactRing.material.opacity = opts.ball ? near : 0;
    contactRing.scale.setScalar(1 + (1 - near) * 1.5);
  }

  function setLefty(lefty) {
    world.scale.x = lefty ? -1 : 1;
  }

  function viewVectors(name) {
    const c = typeof name === 'string' ? CAMERAS[name] : name;
    const mirror = world.scale.x;
    return {
      pos: new THREE.Vector3(c.pos[0] * mirror, c.pos[1], c.pos[2]),
      target: new THREE.Vector3(c.target[0] * mirror, c.target[1], c.target[2]),
    };
  }

  let tween = null;
  function setView(name, instant = false) {
    const { pos, target } = viewVectors(name);
    if (instant) {
      tween = null;
      camera.position.copy(pos);
      controls.target.copy(target);
      return;
    }
    tween = { from: camera.position.clone(), fromT: controls.target.clone(), pos, target, k: 0 };
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    const pr = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Keep the whole figure in frame on tall (phone) screens.
      camera.fov = w / h < 1 ? 50 : 40;
      camera.updateProjectionMatrix();
    }
  }

  function render(dt) {
    resize();
    if (tween) {
      tween.k = Math.min(1, tween.k + dt * 1.8);
      const e = 1 - Math.pow(1 - tween.k, 3);
      camera.position.lerpVectors(tween.from, tween.pos, e);
      controls.target.lerpVectors(tween.fromT, tween.target, e);
      if (tween.k >= 1) tween = null;
    }
    controls.update();
    renderer.render(scene, camera);
  }

  // Render an arbitrary moment from an arbitrary camera with another renderer
  // (used for the small looping clips on the fundamentals cards).
  const miniCam = new THREE.PerspectiveCamera(34, 1.6, 0.05, 100);
  function renderTo(r, view, t, opts, aspect) {
    update(t, opts);
    const { pos, target } = viewVectors(view);
    miniCam.aspect = aspect;
    miniCam.fov = view.fov ?? 34;
    miniCam.position.copy(pos);
    miniCam.lookAt(target);
    miniCam.updateProjectionMatrix();
    r.render(scene, miniCam);
  }

  setView('side', true);
  update(0);

  return { update, render, renderTo, setView, setLefty, options, duration: DURATION, human };
}

export function setupRenderer(r) {
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping;
}

export function buildRacket({ handle = true } = {}) {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.35, metalness: 0.3 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xff8a3d, roughness: 0.4 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x2b2f38, roughness: 0.9, flatShading: true });

  // Octagonal handle; the hand sits at local origin, shaft runs along +Y.
  if (handle) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 8), gripMat);
    h.position.y = 0.02;
    h.rotation.y = Math.PI / 8;
    g.add(h);
    const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 8), frameMat);
    butt.position.y = -0.08;
    butt.rotation.y = Math.PI / 8;
    g.add(butt);
  }

  const headCenter = DIM.racketHandToHead;
  const rx = 0.125, ry = 0.16;
  const ellipse = new THREE.EllipseCurve(0, 0, rx, ry, 0, Math.PI * 2);
  const pts = ellipse.getPoints(64).map((p) => new THREE.Vector3(p.x, p.y + headCenter, 0));
  const frame = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, 0.011, 8, true), frameMat);
  frame.castShadow = true;
  g.add(frame);

  const throatBase = new THREE.Vector3(0, 0.12, 0);
  for (const s of [-1, 1]) {
    const end = new THREE.Vector3(s * rx * 0.55, headCenter - ry * 0.83, 0);
    const d = end.clone().sub(throatBase);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, d.length(), 8), s > 0 ? accentMat : frameMat);
    arm.position.copy(throatBase).addScaledVector(d, 0.5);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    arm.castShadow = true;
    g.add(arm);
  }

  const strings = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.9, transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
  );
  strings.scale.set(rx - 0.006, ry - 0.006, 1);
  strings.position.y = headCenter;
  g.add(strings);

  const gridPts = [];
  for (let i = -6; i <= 6; i++) {
    const x = (i / 7) * rx;
    const h = ry * Math.sqrt(1 - (x / rx) ** 2);
    gridPts.push(new THREE.Vector3(x, headCenter - h, 0.001), new THREE.Vector3(x, headCenter + h, 0.001));
  }
  for (let i = -8; i <= 8; i++) {
    const y = (i / 9) * ry;
    const w = rx * Math.sqrt(1 - (y / ry) ** 2);
    gridPts.push(new THREE.Vector3(-w, headCenter + y, 0.001), new THREE.Vector3(w, headCenter + y, 0.001));
  }
  g.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(gridPts),
    new THREE.LineBasicMaterial({ color: 0xbfbab0, transparent: true, opacity: 0.6 }),
  ));
  return g;
}

function buildCourt(world) {
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(40, 50), new THREE.MeshStandardMaterial({ color: COLORS.outside, roughness: 1 }));
  outside.rotation.x = -Math.PI / 2;
  outside.receiveShadow = true;
  world.add(outside);

  const baseZ = 0.9, netZ = baseZ - 11.89, half = 4.115, centerX = -1.2;
  const court = new THREE.Mesh(
    new THREE.PlaneGeometry(half * 2 + 3, 11.89 * 2 + 6),
    new THREE.MeshStandardMaterial({ color: COLORS.court, roughness: 0.95 }),
  );
  court.rotation.x = -Math.PI / 2;
  court.position.set(centerX, 0.002, netZ);
  court.receiveShadow = true;
  world.add(court);

  const lineMat = new THREE.MeshBasicMaterial({ color: COLORS.line });
  const line = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.05, len), lineMat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.atan2(x2 - x1, z2 - z1);
    m.position.set((x1 + x2) / 2, 0.004, (z1 + z2) / 2);
    world.add(m);
  };
  const farBase = netZ - 11.89;
  line(centerX - half, baseZ, centerX + half, baseZ);
  line(centerX - half, farBase, centerX + half, farBase);
  line(centerX - half, baseZ, centerX - half, farBase);
  line(centerX + half, baseZ, centerX + half, farBase);
  line(centerX - half, netZ + 6.4, centerX + half, netZ + 6.4);
  line(centerX - half, netZ - 6.4, centerX + half, netZ - 6.4);
  line(centerX, netZ + 6.4, centerX, netZ - 6.4);
  line(centerX, baseZ, centerX, baseZ - 0.15);

  const net = new THREE.Mesh(
    new THREE.PlaneGeometry(half * 2 + 1.8, 0.95),
    new THREE.MeshStandardMaterial({ color: 0x111111, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
  );
  net.position.set(centerX, 0.475, netZ);
  world.add(net);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 1.8, 0.05, 0.02), lineMat);
  tape.position.set(centerX, 0.95, netZ);
  world.add(tape);
}

export { CONTACT_T };
