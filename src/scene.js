import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { poseAt, makeBallPath, DURATION, CONTACT_T, DIM } from './pose.js';

const COLORS = {
  body: 0xdfe6ee,
  hitArm: 0xff8a3d,
  offArm: 0x6fb6ff,
  racketFrame: 0x1d1f24,
  strings: 0xf4f1e8,
  court: 0x3a6ea5,
  outside: 0x4f8a5b,
  line: 0xffffff,
  shoulders: 0xff8a3d,
  hips: 0x6fb6ff,
  trail: 0xffd34d,
  ball: 0xd7f205,
};

export const CAMERAS = {
  side: { pos: [-4.2, 1.5, -0.6], target: [-0.3, 1.0, -0.2], label: 'Side' },
  behind: { pos: [0.4, 1.8, 4.2], target: [-0.3, 1.0, -0.3], label: 'Behind' },
  front: { pos: [-0.6, 1.6, -4.6], target: [-0.3, 1.0, 0], label: 'From the net' },
  top: { pos: [-0.4, 5.2, 1.6], target: [-0.4, 0.4, -0.3], label: 'Top' },
};

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e1420);
  scene.fog = new THREE.Fog(0x0e1420, 14, 30);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 1.5;
  controls.maxDistance = 14;

  scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x2a3a2a, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-3, 7, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  scene.add(sun);

  // Mirroring this group turns the right-hander into a left-hander.
  const world = new THREE.Group();
  scene.add(world);

  buildCourt(world);

  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...extra });
  const bodyMat = mat(COLORS.body);
  const hitMat = mat(COLORS.hitArm);
  const offMat = mat(COLORS.offArm);

  const figure = new THREE.Group();
  world.add(figure);

  // Limb segment: unit capsule along +Y, stretched between two joints.
  const limb = (radius, material) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.88, 1, 14), material);
    m.castShadow = true;
    m.userData.radius = radius;
    figure.add(m);
    return m;
  };
  const Y = new THREE.Vector3(0, 1, 0);
  const placeLimb = (m, a, b) => {
    const d = b.clone().sub(a);
    const len = d.length();
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(Y, d.normalize());
    m.scale.set(1, Math.max(0.001, len), 1);
  };

  const joint = (r, material) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), material);
    m.castShadow = true;
    figure.add(m);
    return m;
  };

  const parts = {
    chest: new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.3, 0.2, 3, 0.07), bodyMat),
    pelvis: new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.17, 0.19, 3, 0.06), bodyMat),
    spine: limb(0.085, bodyMat),
    neck: limb(0.045, bodyMat),
    head: joint(0.105, bodyMat),
    rUpper: limb(0.045, hitMat), rFore: limb(0.04, hitMat), rHand: joint(0.045, hitMat),
    rElbowJ: joint(0.045, hitMat),
    lUpper: limb(0.045, offMat), lFore: limb(0.04, offMat), lHand: joint(0.045, offMat),
    lElbowJ: joint(0.045, offMat),
    lThigh: limb(0.065, bodyMat), lShin: limb(0.052, bodyMat),
    rThigh: limb(0.065, bodyMat), rShin: limb(0.052, bodyMat),
    lKnee: joint(0.058, bodyMat), rKnee: joint(0.058, bodyMat),
    lAnkle: joint(0.05, bodyMat), rAnkle: joint(0.05, bodyMat),
    rShoulderJ: joint(0.06, hitMat), lShoulderJ: joint(0.06, offMat),
    lFoot: new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.07, 0.27, 2, 0.03), mat(0x2b2f36)),
    rFoot: new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.07, 0.27, 2, 0.03), mat(0x2b2f36)),
  };
  for (const k of ['chest', 'pelvis', 'lFoot', 'rFoot']) {
    parts[k].castShadow = true;
    figure.add(parts[k]);
  }
  // Cap brim shows where the eyes point.
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.015, 20, 1, false, -Math.PI / 2, Math.PI), mat(0x22262e));
  brim.castShadow = true;
  figure.add(brim);

  const racket = buildRacket();
  figure.add(racket);

  // Shoulder / hip lines: visualise the coil (shoulders turn further than hips).
  const lineBar = (color, len) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.018, 0.018), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    world.add(m);
    return m;
  };
  const shoulderBar = lineBar(COLORS.shoulders, 1.3);
  const hipBar = lineBar(COLORS.hips, 1.0);

  // Racket-head path trail across the swing.
  const trailPts = [];
  for (let t = 0.98; t <= 1.66; t += 0.01) trailPts.push(poseAt(t).racketHead);
  const trailCurve = new THREE.CatmullRomCurve3(trailPts);
  const trail = new THREE.Mesh(
    new THREE.TubeGeometry(trailCurve, 140, 0.012, 6, false),
    new THREE.MeshBasicMaterial({ color: COLORS.trail, transparent: true, opacity: 0.75 }),
  );
  world.add(trail);

  // Ball, shadow and contact marker.
  const ballPath = makeBallPath();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.034, 20, 14), mat(COLORS.ball, { roughness: 0.8, emissive: 0x2a3300 }));
  ball.castShadow = true;
  world.add(ball);
  const contactRing = new THREE.Mesh(
    new THREE.RingGeometry(0.07, 0.085, 40),
    new THREE.MeshBasicMaterial({ color: COLORS.trail, side: THREE.DoubleSide, transparent: true, opacity: 0.0 }),
  );
  world.add(contactRing);
  const contactSpot = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 40),
    new THREE.MeshBasicMaterial({ color: COLORS.trail, transparent: true, opacity: 0.18 }),
  );
  contactSpot.rotation.x = -Math.PI / 2;
  contactSpot.position.set(ballPath.contact.x, 0.006, ballPath.contact.z);
  world.add(contactSpot);

  const options = { trail: true, bodyLines: true, ball: true };

  function update(t) {
    const p = poseAt(t);

    placeLimb(parts.spine, p.pelvis, p.shoulderC);
    const neckTop = p.shoulderC.clone().addScaledVector(p.spineDir, 0.13);
    placeLimb(parts.neck, p.shoulderC, neckTop);

    // Chest box oriented by chest yaw + lean, pelvis box by pelvis yaw.
    const chestQ = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(p.cR, p.spineDir, p.cF.clone().negate()),
    );
    parts.chest.quaternion.copy(chestQ);
    parts.chest.position.copy(p.shoulderC).addScaledVector(p.spineDir, -0.12);
    parts.pelvis.quaternion.setFromAxisAngle(Y, THREE.MathUtils.degToRad(p.pelvisYaw));
    parts.pelvis.position.copy(p.pelvis).add(new THREE.Vector3(0, -0.03, 0));

    // Head turns toward the ball's contact point and stays there.
    parts.head.position.copy(p.head);
    const look = ballPath.contact.clone().sub(p.head);
    const lookYaw = Math.atan2(-look.x, -look.z);
    const lookPitch = Math.atan2(look.y, Math.hypot(look.x, look.z));
    brim.position.copy(p.head).add(new THREE.Vector3(0, 0.035, 0));
    brim.rotation.set(0, 0, 0);
    brim.rotation.order = 'YXZ';
    brim.rotation.y = lookYaw;
    brim.rotation.x = THREE.MathUtils.clamp(lookPitch, -0.6, 0.3);

    placeLimb(parts.rUpper, p.rShoulder, p.rElbow);
    placeLimb(parts.rFore, p.rElbow, p.rHand);
    parts.rElbowJ.position.copy(p.rElbow);
    parts.rShoulderJ.position.copy(p.rShoulder);
    parts.lShoulderJ.position.copy(p.lShoulder);
    parts.rHand.position.copy(p.rHand);
    placeLimb(parts.lUpper, p.lShoulder, p.lElbow);
    placeLimb(parts.lFore, p.lElbow, p.lHand);
    parts.lElbowJ.position.copy(p.lElbow);
    parts.lHand.position.copy(p.lHand);

    for (const [leg, thigh, shin, knee, foot, ankle] of [
      [p.lLeg, parts.lThigh, parts.lShin, parts.lKnee, parts.lFoot, parts.lAnkle],
      [p.rLeg, parts.rThigh, parts.rShin, parts.rKnee, parts.rFoot, parts.rAnkle],
    ]) {
      ankle.position.copy(leg.ankle);
      placeLimb(thigh, leg.hip, leg.knee);
      placeLimb(shin, leg.knee, leg.ankle);
      knee.position.copy(leg.knee);
      const yaw = THREE.MathUtils.degToRad(leg.yaw);
      foot.rotation.set(0, yaw, 0);
      foot.position.copy(leg.foot).add(new THREE.Vector3(-Math.sin(yaw) * 0.06, 0.035, -Math.cos(yaw) * 0.06));
    }

    racket.position.copy(p.rHand);
    racket.quaternion.setFromRotationMatrix(p.racketM);

    // Body lines sit on the floor so the shoulder/hip angle reads clearly from any view.
    shoulderBar.visible = hipBar.visible = options.bodyLines;
    shoulderBar.position.set(p.shoulderC.x, p.shoulderC.y + 0.02, p.shoulderC.z);
    shoulderBar.rotation.set(0, THREE.MathUtils.degToRad(p.chestYaw), 0);
    hipBar.position.set(p.pelvis.x, p.pelvis.y - 0.02, p.pelvis.z);
    hipBar.rotation.set(0, THREE.MathUtils.degToRad(p.pelvisYaw), 0);

    trail.visible = options.trail;

    const bp = options.ball ? ballPath.at(t) : null;
    ball.visible = !!bp;
    if (bp) ball.position.copy(bp);

    const near = Math.max(0, 1 - Math.abs(t - CONTACT_T) / 0.12);
    contactRing.material.opacity = near;
    contactRing.position.copy(ballPath.contact);
    contactRing.lookAt(camera.position.clone().applyMatrix4(world.matrixWorld.clone().invert()));
    contactRing.scale.setScalar(1 + (1 - near) * 1.5);
  }

  function setLefty(lefty) {
    world.scale.x = lefty ? -1 : 1;
  }

  function setView(name, instant = false) {
    const c = CAMERAS[name];
    const mirror = world.scale.x;
    const pos = new THREE.Vector3(c.pos[0] * mirror, c.pos[1], c.pos[2]);
    const target = new THREE.Vector3(c.target[0] * mirror, c.target[1], c.target[2]);
    if (instant) {
      camera.position.copy(pos);
      controls.target.copy(target);
      return;
    }
    tween = { from: camera.position.clone(), fromT: controls.target.clone(), pos, target, k: 0 };
  }
  let tween = null;

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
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

  setView('side', true);
  update(0);

  return { update, render, setView, setLefty, options, duration: DURATION };
}

function buildRacket() {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.35, metalness: 0.3 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xff8a3d, roughness: 0.4 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.9 });

  // Octagonal handle; hand sits at local origin, shaft runs along +Y.
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.2, 8), gripMat);
  handle.position.y = 0.02;
  handle.rotation.y = Math.PI / 8;
  g.add(handle);
  const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.015, 8), frameMat);
  butt.position.y = -0.08;
  g.add(butt);

  const headCenter = DIM.racketHandToHead;
  const rx = 0.125, ry = 0.16;
  const ellipse = new THREE.EllipseCurve(0, 0, rx, ry, 0, Math.PI * 2);
  const pts = ellipse.getPoints(64).map((p) => new THREE.Vector3(p.x, p.y + headCenter, 0));
  const frame = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, 0.011, 8, true), frameMat);
  frame.castShadow = true;
  g.add(frame);

  // Throat: two arms from the handle top into the bottom of the hoop.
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
    new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.9, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
  );
  strings.scale.set(rx - 0.006, ry - 0.006, 1);
  strings.position.y = headCenter;
  g.add(strings);

  // String grid
  const gridMat = new THREE.LineBasicMaterial({ color: 0xbfbab0, transparent: true, opacity: 0.6 });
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
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gridPts), gridMat));
  return g;
}

function buildCourt(world) {
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(40, 50), new THREE.MeshStandardMaterial({ color: COLORS.outside, roughness: 1 }));
  outside.rotation.x = -Math.PI / 2;
  outside.receiveShadow = true;
  world.add(outside);

  // Singles court: baseline just behind the player, net 11.89m away.
  const baseZ = 0.9, netZ = baseZ - 11.89, half = 4.115, centerX = -1.2;
  const court = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 + 3, 11.89 * 2 + 6), new THREE.MeshStandardMaterial({ color: COLORS.court, roughness: 0.95 }));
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
