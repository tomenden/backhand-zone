// Keyframed one-handed backhand (right-handed player, world space, metres).
// Court: player near baseline, net toward -Z. Player's right = +X, so the
// backhand side is -X. Yaw is rotation about +Y (three.js convention):
// yaw 0 faces the net, yaw 90 faces the left (backhand) sideline.
import * as THREE from 'three';

export const DIM = {
  thigh: 0.427,
  shin: 0.443,
  ankle: 0.072,
  spine: 0.40, // matched to the MPFB rig (hip joint to shoulder joint minus the 5 cm hip drop)
  hipHalf: 0.108,
  shoulderHalf: 0.2,
  upperArm: 0.252,
  forearm: 0.33, // includes the hand up to the grip
  racketHandToHead: 0.45,
  racketHandToThroat: 0.22,
};

const v = (x, y, z) => new THREE.Vector3(x, y, z);

// lh: 'throat' = left hand rides on the racket throat.
export const KEYS = [
  { // ready
    t: 0.0, pelvis: v(0, 0.92, 0), pelvisYaw: 0, chestYaw: 0, lean: 14,
    lf: v(-0.28, 0, 0), lfYaw: 0, rf: v(0.28, 0, 0), rfYaw: 0,
    rh: v(0.03, 1.04, -0.44), racketDir: v(-0.1, 0.55, -0.83), racketNormal: v(1, 0, 0),
    lh: 'throat',
  },
  { // split step landing
    t: 0.3, pelvis: v(0, 0.85, 0), pelvisYaw: 0, chestYaw: 4, lean: 16,
    lf: v(-0.33, 0, 0), lfYaw: -5, rf: v(0.33, 0, 0), rfYaw: 5,
    rh: v(0.0, 1.0, -0.44), racketDir: v(-0.15, 0.55, -0.82), racketNormal: v(1, 0, 0),
    lh: 'throat',
  },
  { // turn starts: the racket stays out in front of the chest as it goes back
    t: 0.45, pelvis: v(-0.02, 0.86, 0.03), pelvisYaw: 24, chestYaw: 47, lean: 15.4,
    lf: v(-0.28, 0, 0.08), lfYaw: 37, rf: v(0.30, 0, 0.01), rfYaw: 17,
    rh: v(-0.30, 1.08, -0.23), racketDir: v(-0.49, 0.87, -0.05), racketNormal: v(0.14, 0.22, 0.97),
    lh: 'throat',
  },
  { // unit turn: shoulders turn first, left hand takes the racket back
    t: 0.6, pelvis: v(-0.05, 0.87, 0.05), pelvisYaw: 50, chestYaw: 92, lean: 15,
    lf: v(-0.22, 0, 0.18), lfYaw: 80, rf: v(0.22, 0, 0.0), rfYaw: 30,
    rh: v(-0.42, 1.02, 0.12), racketDir: v(0.12, 0.8, 0.58), racketNormal: v(-1, 0, 0.2),
    lh: 'throat',
  },
  { // full coil, front foot stepping in
    t: 0.88, pelvis: v(-0.12, 0.86, 0.0), pelvisYaw: 68, chestYaw: 112, lean: 18,
    lf: v(-0.16, 0, 0.3), lfYaw: 88, rf: v(-0.12, 0.07, -0.2), rfYaw: 50,
    rh: v(-0.46, 1.03, 0.36), racketDir: v(0.28, 0.72, 0.63), racketNormal: v(-0.9, 0, 0.4),
    lh: 'throat',
  },
  { // front foot planted, racket drops below the ball
    t: 1.06, pelvis: v(-0.2, 0.84, -0.06), pelvisYaw: 74, chestYaw: 106, lean: 20,
    lf: v(-0.16, 0, 0.3), lfYaw: 88, rf: v(-0.3, 0, -0.45), rfYaw: 48,
    rh: v(-0.54, 0.86, 0.38), racketDir: v(0.25, -0.62, 0.74), racketNormal: v(-0.95, 0, 0.3),
    lh: v(-0.34, 1.02, 0.5),
  },
  { // contact: out in front, arm straight, shoulders still sideways
    t: 1.2, pelvis: v(-0.24, 0.85, -0.12), pelvisYaw: 80, chestYaw: 90, lean: 18,
    lf: v(-0.16, 0.0, 0.3), lfYaw: 85, rf: v(-0.3, 0, -0.45), rfYaw: 48,
    rh: v(-0.62, 0.93, -0.66), racketDir: v(-0.95, -0.06, -0.22), racketNormal: v(-0.2, 0.08, -1),
    lh: v(-0.14, 1.05, 0.55),
  },
  { // extension toward target
    t: 1.33, pelvis: v(-0.26, 0.87, -0.14), pelvisYaw: 78, chestYaw: 80, lean: 15,
    lf: v(-0.16, 0.02, 0.3), lfYaw: 82, rf: v(-0.3, 0, -0.45), rfYaw: 48,
    rh: v(-0.72, 1.32, -0.82), racketDir: v(-0.55, 0.62, -0.55), racketNormal: v(0.2, 0.5, -0.9),
    lh: v(-0.02, 1.15, 0.62),
  },
  { // finish: "airplane" arms, chest still mostly sideways
    t: 1.62, pelvis: v(-0.26, 0.9, -0.15), pelvisYaw: 74, chestYaw: 76, lean: 10,
    lf: v(-0.16, 0.05, 0.3), lfYaw: 78, rf: v(-0.3, 0, -0.45), rfYaw: 48,
    rh: v(-0.78, 1.68, -0.72), racketDir: v(0.15, 0.9, 0.4), racketNormal: v(-0.3, 0.3, -0.9),
    lh: v(0.05, 1.3, 0.62),
  },
  { // hold
    t: 1.95, pelvis: v(-0.26, 0.9, -0.15), pelvisYaw: 74, chestYaw: 76, lean: 10,
    lf: v(-0.16, 0.05, 0.3), lfYaw: 78, rf: v(-0.3, 0, -0.45), rfYaw: 48,
    rh: v(-0.78, 1.68, -0.72), racketDir: v(0.15, 0.9, 0.4), racketNormal: v(-0.3, 0.3, -0.9),
    lh: v(0.05, 1.3, 0.62),
  },
  { // recover to ready
    t: 2.6, pelvis: v(-0.05, 0.92, 0), pelvisYaw: 0, chestYaw: 0, lean: 14,
    lf: v(-0.33, 0, 0), lfYaw: 0, rf: v(0.23, 0, 0), rfYaw: 0,
    rh: v(-0.02, 1.04, -0.44), racketDir: v(-0.1, 0.55, -0.83), racketNormal: v(1, 0, 0),
    lh: 'throat',
  },
];

export const DURATION = KEYS[KEYS.length - 1].t;
export const CONTACT_T = 1.2;

export const PHASES = [
  { id: 'ready', name: 'Ready & split', short: 'Ready', from: 0, to: 0.42, jump: 0.3,
    cue: 'Split step as they hit. Light feet.' },
  { id: 'turn', name: 'Unit turn', short: 'Turn', from: 0.42, to: 0.8, jump: 0.62,
    cue: 'Turn early — left hand takes it back. Chin to shoulder.' },
  { id: 'load', name: 'Coil & step', short: 'Step', from: 0.8, to: 1.08, jump: 0.97,
    cue: 'Step in toward the ball. Racket drops below it.' },
  { id: 'contact', name: 'Contact', short: 'Contact', from: 1.08, to: 1.27, jump: 1.2,
    cue: 'Out in front. Arm straight. Stay sideways.' },
  { id: 'finish', name: 'Extend & finish', short: 'Finish', from: 1.27, to: 1.98, jump: 1.75,
    cue: 'Through, then up. Hold the airplane.' },
  { id: 'recover', name: 'Recover', short: 'Recover', from: 1.98, to: 2.61, jump: 2.4,
    cue: 'Back to ready. Next ball.' },
];

export function phaseAt(t) {
  return PHASES.find((p) => t >= p.from && t < p.to) ?? PHASES[PHASES.length - 1];
}

// ---------- helpers ----------
const UP = v(0, 1, 0);
const yawFwd = (deg) => {
  const r = THREE.MathUtils.degToRad(deg);
  return v(-Math.sin(r), 0, -Math.cos(r));
};
const yawRight = (deg) => {
  const r = THREE.MathUtils.degToRad(deg);
  return v(Math.cos(r), 0, -Math.sin(r));
};

function racketBasis(dir, normal) {
  const y = dir.clone().normalize();
  const z = normal.clone().addScaledVector(y, -normal.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();
  return new THREE.Matrix4().makeBasis(x, y, z);
}

// Racket orientation per key as a quaternion, all on the same hemisphere, so
// in-between frames rotate the racket the short way instead of blending the
// string normal (which spins the racket when the normal flips sides).
{
  let prev = null;
  for (const k of KEYS) {
    const q = new THREE.Quaternion().setFromRotationMatrix(racketBasis(k.racketDir, k.racketNormal));
    if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    k.racketQ = q;
    prev = q;
  }
}

function interpQuat(t) {
  const [k0, k1, k2, k3, u] = segment(t);
  const [a0, a1, a2, a3] = [k0.racketQ, k1.racketQ, k2.racketQ, k3.racketQ];
  const c = (f) => cr(a0[f], a1[f], a2[f], a3[f], u);
  return new THREE.Quaternion(c('x'), c('y'), c('z'), c('w')).normalize();
}

// Resolve 'throat' left-hand placements to world positions once.
for (const k of KEYS) {
  k.onThroat = k.lh === 'throat' ? 1 : 0;
  if (k.lh === 'throat') {
    k.lhPos = k.rh.clone().addScaledVector(k.racketDir.clone().normalize(), DIM.racketHandToThroat);
  } else {
    k.lhPos = k.lh;
  }
}

function cr(p0, p1, p2, p3, u) {
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
}

function segment(t) {
  t = THREE.MathUtils.clamp(t, 0, DURATION - 1e-6);
  let i = 0;
  while (i < KEYS.length - 2 && t >= KEYS[i + 1].t) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const u = (t - a.t) / (b.t - a.t);
  return [KEYS[Math.max(0, i - 1)], a, b, KEYS[Math.min(KEYS.length - 1, i + 2)], u];
}

function interp(t, key) {
  const [k0, k1, k2, k3, u] = segment(t);
  const a0 = k0[key], a1 = k1[key], a2 = k2[key], a3 = k3[key];
  if (typeof a1 === 'number') return cr(a0, a1, a2, a3, u);
  return v(cr(a0.x, a1.x, a2.x, a3.x, u), cr(a0.y, a1.y, a2.y, a3.y, u), cr(a0.z, a1.z, a2.z, a3.z, u));
}

function twoBoneIK(root, target, l1, l2, pole) {
  const toT = target.clone().sub(root);
  let d = toT.length();
  const dir = toT.normalize();
  d = THREE.MathUtils.clamp(d, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const perp = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const mid = root.clone().addScaledVector(dir, a).addScaledVector(perp, h);
  const end = root.clone().addScaledVector(dir, d);
  return { mid, end };
}

// ---------- main ----------
export function poseAt(t) {
  const pelvis = interp(t, 'pelvis');
  const pelvisYaw = interp(t, 'pelvisYaw');
  const chestYaw = interp(t, 'chestYaw');
  const lean = THREE.MathUtils.degToRad(interp(t, 'lean'));

  const pR = yawRight(pelvisYaw);
  const cF = yawFwd(chestYaw), cR = yawRight(chestYaw);
  const spineDir = UP.clone().multiplyScalar(Math.cos(lean)).addScaledVector(cF, Math.sin(lean));
  const shoulderC = pelvis.clone().addScaledVector(spineDir, DIM.spine);
  const rShoulder = shoulderC.clone().addScaledVector(cR, DIM.shoulderHalf);
  const lShoulder = shoulderC.clone().addScaledVector(cR, -DIM.shoulderHalf);
  const rHip = pelvis.clone().addScaledVector(pR, DIM.hipHalf).add(v(0, -0.05, 0));
  const lHip = pelvis.clone().addScaledVector(pR, -DIM.hipHalf).add(v(0, -0.05, 0));

  const leg = (hip, footKey, yawKey) => {
    const foot = interp(t, footKey);
    const yaw = interp(t, yawKey);
    const ankle = foot.clone().add(v(0, DIM.ankle, 0));
    const toe = yawFwd(yaw);
    const { mid: knee, end } = twoBoneIK(hip, ankle, DIM.thigh, DIM.shin, toe.clone().add(v(0, 0.2, 0)));
    return { hip, knee, ankle: end, foot, yaw };
  };

  const rh = interp(t, 'rh');
  // On the throat keys the left hand is exactly on the (interpolated) racket
  // throat; in between it blends to its own path.
  const onThroat = THREE.MathUtils.clamp(interp(t, 'onThroat'), 0, 1);
  const lh = interp(t, 'lhPos');
  const racketQ = interpQuat(t);
  const racketDir = new THREE.Vector3(0, 1, 0).applyQuaternion(racketQ);

  const rPole = v(0, -1, 0).addScaledVector(cR, 0.3).addScaledVector(cF, -0.3);
  const lPole = v(0, -1, 0).addScaledVector(cR, -0.3).addScaledVector(cF, -0.2);
  const rArm = twoBoneIK(rShoulder, rh, DIM.upperArm, DIM.forearm, rPole);
  lh.lerp(rArm.end.clone().addScaledVector(racketDir, DIM.racketHandToThroat), onThroat);
  const lArm = twoBoneIK(lShoulder, lh, DIM.upperArm, DIM.forearm, lPole);

  const racketM = new THREE.Matrix4().makeRotationFromQuaternion(racketQ);
  const head = shoulderC.clone().addScaledVector(spineDir, 0.21).addScaledVector(cF, 0.02);

  return {
    pelvis, pelvisYaw, chestYaw, spineDir, shoulderC, cF, cR, pR,
    rShoulder, lShoulder, rHip, lHip, head,
    rElbow: rArm.mid, rHand: rArm.end, lElbow: lArm.mid, lHand: lArm.end, lOnThroat: onThroat,
    lLeg: leg(lHip, 'lf', 'lfYaw'), rLeg: leg(rHip, 'rf', 'rfYaw'),
    racketM, racketDir,
    racketHead: rArm.end.clone().addScaledVector(racketDir, DIM.racketHandToHead),
  };
}

// ---------- ball ----------
const G = 9.81;
function ballistic(p0, p1, dt, s) {
  const vy = (p1.y - p0.y + 0.5 * G * dt * dt) / dt;
  return v(
    THREE.MathUtils.lerp(p0.x, p1.x, s / dt),
    p0.y + vy * s - 0.5 * G * s * s,
    THREE.MathUtils.lerp(p0.z, p1.z, s / dt),
  );
}

export function makeBallPath() {
  const contact = poseAt(CONTACT_T).racketHead;
  const tBounce = 0.86;
  const start = v(contact.x - 0.8, 1.3, -14);
  const bounce = v(contact.x - 0.15, 0.035, -4.2);
  const out = v(contact.x - 3.2, 0.035, -17);
  const tLand = CONTACT_T + 1.0;
  return {
    contact,
    bounce,
    at(t) {
      if (t < tBounce) return ballistic(start, bounce, tBounce, t);
      if (t < CONTACT_T) return ballistic(bounce, contact, CONTACT_T - tBounce, t - tBounce);
      if (t < tLand) return ballistic(contact, out, tLand - CONTACT_T, t - CONTACT_T);
      return null;
    },
  };
}
