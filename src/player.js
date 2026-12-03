// Realistic tennis player: an MPFB (MakeHuman) character made in Blender
// (assets/src/player.blend), exported as a Draco GLB with the game-engine
// rig, and driven here from the joint positions in pose.js.
//
// Every driven bone gets a world rotation = (bind -> current) * bindWorld,
// where the bind -> current rotation comes from the pose: trunk frames from
// spineDir + yaw, limbs from aim + bend-plane (so knees and elbows point the
// right way), the right hand from the racket via the exported grip anchor.
// Limbs are solved with 2-bone IK from the rig's own joints, so the racket
// hand and the feet land exactly where pose.js puts them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { DIM, poseAt, DURATION } from './pose.js';

const BASE = import.meta.env.BASE_URL;
export const MODEL_URL = `${BASE}models/player.glb`;

const UP = new THREE.Vector3(0, 1, 0);
const smooth = (a, b, x) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Rotation whose basis is (x = y × z, y = up, z = fwd ⟂ up). Bind frames
// use up = +Y and fwd = +Z (the model faces +Z), so frameQ(up, fwd) is also
// the bind -> current rotation for a trunk segment.
const _m = new THREE.Matrix4();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
function frameQ(up, fwd, out = new THREE.Quaternion()) {
  _y.copy(up).normalize();
  _z.copy(fwd).addScaledVector(_y, -fwd.dot(_y)).normalize();
  _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

// Rotation taking (dirA, poleA) to (dirB, poleB): aim + bend-plane.
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
function aimQ(dirA, poleA, dirB, poleB, out = new THREE.Quaternion()) {
  frameQ(dirA, poleA, _qa);
  frameQ(dirB, poleB, _qb);
  return out.copy(_qb).multiply(_qa.invert());
}

function perp(v, axis) {
  return v.clone().addScaledVector(axis, -v.dot(axis)).normalize();
}

// 2-bone IK: elbow/knee position for root -> target with the bend toward pole.
function solveIK(root, target, l1, l2, pole) {
  const toT = target.clone().sub(root);
  let d = toT.length();
  const dir = toT.normalize();
  d = THREE.MathUtils.clamp(d, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-4);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const n = perp(pole, dir);
  return { mid: root.clone().addScaledVector(dir, a).addScaledVector(n, h), dir, n };
}

let gltfPromise = null;
function loadModel() {
  if (!gltfPromise) {
    const draco = new DRACOLoader().setDecoderPath(`${BASE}draco/`);
    const loader = new GLTFLoader().setDRACOLoader(draco);
    gltfPromise = loader.loadAsync(MODEL_URL);
  }
  return gltfPromise;
}

export function createHuman() {
  const group = new THREE.Group();
  // The racket group parents this at the grip; the visible hand is the
  // character's own, posed by the rig.
  const rHand = new THREE.Object3D();
  let driver = null;
  let last = null;

  const ready = loadModel().then((gltf) => {
    const root = gltf.scene;
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        const m = o.material;
        if (m.transparent) {
          // Hair cards, brows, lashes: alpha-tested, no sorting problems.
          m.transparent = false;
          m.alphaTest = 0.5;
          m.alphaToCoverage = true;
          m.depthWrite = true;
        }
      }
    });
    group.add(root);
    driver = makeDriver(root, group);
    driver.makePlan(poseAt, DURATION);
    if (last) driver.update(last.p, last.look, last.t);
    return root;
  });

  function update(p, lookTarget, t) {
    last = { p, look: lookTarget, t };
    if (driver) driver.update(p, lookTarget, t);
  }

  return { group, update, rHand, ready };
}

function makeDriver(root, group) {
  group.updateMatrixWorld(true);
  const bone = {};
  root.traverse((o) => {
    if (o.isBone) bone[o.name] = o;
  });
  const gripR = root.getObjectByName('grip_r');
  const gripL = root.getObjectByName('grip_l');

  // Group-relative matrices (the group may be mirrored for lefties).
  const groupInv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const rel = (o, out = new THREE.Matrix4()) => out.multiplyMatrices(groupInv, o.matrixWorld);

  const bind = {};
  for (const [name, b] of Object.entries(bone)) {
    const m = rel(b);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    m.decompose(p, q, s);
    bind[name] = { p, q, local: b.quaternion.clone(), localP: b.position.clone() };
  }
  const bp = (n) => bind[n].p;
  const dir = (a, b) => bp(b).clone().sub(bp(a)).normalize();
  const len = (a, b) => bp(a).distanceTo(bp(b));

  // Grip anchors relative to their hand bones (fixed: both are rigid).
  // The glTF exporter converts each node's axes from Blender Z-up to Y-up, so
  // the anchor's local frame is the racket frame (X, Y = shaft, Z = strings
  // normal, as authored in Blender) turned -90 degrees about X.
  const toRacket = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  const gripRel = (grip, hand) => new THREE.Matrix4().copy(rel(bone[hand])).invert().multiply(rel(grip)).multiply(toRacket);
  const gripRelR = gripRel(gripR, 'hand_r');
  const gripRelL = gripRel(gripL, 'hand_l');
  const gripRelRInv = gripRelR.clone().invert();
  const gripRelLInv = gripRelL.clone().invert();
  // Distance from the left wrist to its palm anchor, for the free hand.
  const lPalmOffset = new THREE.Vector3().setFromMatrixPosition(gripRelL).length();

  const limbs = {};
  for (const s of ['l', 'r']) {
    const S = 'upperarm_' + s, E = 'lowerarm_' + s, W = 'hand_' + s;
    const armDir = dir(S, W);
    limbs['arm' + s] = {
      l1: len(S, E), l2: len(E, W),
      // Rest arms are bent, so the elbow offset defines the bind bend plane.
      pole: perp(bp(E).clone().sub(bp(S)), armDir),
      d1: dir(S, E), d2: dir(E, W),
    };
    const H = 'thigh_' + s, K = 'calf_' + s, A = 'foot_' + s;
    limbs['leg' + s] = {
      l1: len(H, K), l2: len(K, A),
      pole: perp(new THREE.Vector3(0, 0, 1), dir(H, A)), // kneecap faces the model's front
      d1: dir(H, K), d2: dir(K, A),
    };
  }

  // Elbow -> wrist direction in each hand's bind frame (a neutral wrist).
  const foreInHand = {};
  for (const s of ['l', 'r']) {
    foreInHand[s] = limbs['arm' + s].d2.clone().applyQuaternion(bind['hand_' + s].q.clone().invert());
  }

  // Map from the pose's "pelvis" point to the rig's pelvis bone: pose.js puts
  // the hips 5 cm below its pelvis point.
  const hipMid = bp('thigh_l').clone().add(bp('thigh_r')).multiplyScalar(0.5);
  const pelvisFromHips = bp('pelvis').clone().sub(hipMid);

  // ---------- scratch ----------
  const qTmp = new THREE.Quaternion(), mTmp = new THREE.Matrix4(), mTmp2 = new THREE.Matrix4();
  const vTmp = new THREE.Vector3(), sTmp = new THREE.Vector3();
  const worldQ = {}; // current group-relative rotation of every bone we set
  const R = {};

  // Set a bone's group-relative world rotation; its parent must be final.
  function setRot(name, rot) {
    const b = bone[name];
    const q = worldQ[name] ?? (worldQ[name] = new THREE.Quaternion());
    q.copy(rot).multiply(bind[name].q);
    rel(b.parent, mTmp).decompose(vTmp, qTmp, sTmp);
    b.quaternion.copy(qTmp.invert()).multiply(q);
    b.updateMatrixWorld(true);
  }
  function pos(name, out = new THREE.Vector3()) {
    return out.setFromMatrixPosition(rel(bone[name], mTmp2));
  }

  const slerp = (a, b, t) => a.clone().slerp(b, t);

  function limb(key, upper, lower, rootPos, target, poleHint) {
    const L = limbs[key];
    const { mid, n } = solveIK(rootPos, target, L.l1, L.l2, poleHint);
    const dUp = mid.clone().sub(rootPos).normalize();
    const dLo = target.clone().sub(mid).normalize();
    const rUp = aimQ(L.d1, L.pole, dUp, n);
    setRot(upper, rUp);
    const rLo = aimQ(L.d2, L.pole, dLo, n);
    return { mid, rUp, rLo, dLo };
  }

  function update(p, look) {
    group.updateMatrixWorld(true);
    groupInv.copy(group.matrixWorld).invert();

    // ----- trunk -----
    const pF = new THREE.Vector3(-Math.sin(THREE.MathUtils.degToRad(p.pelvisYaw)), 0, -Math.cos(THREE.MathUtils.degToRad(p.pelvisYaw)));
    const pelvisUp = UP.clone().lerp(p.spineDir, 0.5).normalize();
    R.pelvis = frameQ(pelvisUp, pF);
    R.chest = frameQ(p.spineDir, p.cF);
    const hips = p.pelvis.clone().add(new THREE.Vector3(0, -0.05, 0));
    const pelvisPos = hips.add(pelvisFromHips.clone().applyQuaternion(R.pelvis));
    const pb = bone.pelvis;
    rel(pb.parent, mTmp).invert();
    pb.position.copy(pelvisPos).applyMatrix4(mTmp);
    setRot('pelvis', R.pelvis);
    setRot('spine_01', slerp(R.pelvis, R.chest, 0.35));
    setRot('spine_02', slerp(R.pelvis, R.chest, 0.7));
    setRot('spine_03', R.chest);
    if (recording) recording.frame(torso.frames());

    // ----- head: look at the target, limited to ±85° from the chest -----
    const neckPos = pos('neck_01');
    const lookDir = look.clone().sub(neckPos.clone().add(new THREE.Vector3(0, 0.1, 0))).normalize();
    const lookFlat = new THREE.Vector3(lookDir.x, 0, lookDir.z).normalize();
    const cf = p.cF.clone().setY(0).normalize();
    const ang = Math.atan2(cf.clone().cross(lookFlat).y, cf.dot(lookFlat));
    const lim = THREE.MathUtils.degToRad(85);
    if (Math.abs(ang) > lim) {
      lookFlat.copy(cf).applyAxisAngle(UP, Math.sign(ang) * lim);
      lookDir.set(lookFlat.x, lookDir.y, lookFlat.z).normalize();
    }
    lookDir.y = THREE.MathUtils.clamp(lookDir.y, -0.55, 0.3);
    lookDir.normalize();
    R.head = frameQ(UP, lookDir);
    setRot('neck_01', slerp(R.chest, R.head, 0.45));
    setRot('head', R.head);

    // ----- clavicles follow the chest, lifting when the arm rises and
    // protracting (shoulder forward) when the hand crosses the body, the way
    // the shoulder blade slides so the arm can pass in front of the chest -----
    for (const s of ['l', 'r']) {
      const hand = s === 'r' ? p.rHand : p.lHand;
      const sh = s === 'r' ? p.rShoulder : p.lShoulder;
      const lift = smooth(0.0, 0.35, hand.y - sh.y) * 0.22;
      const side = s === 'r' ? 1 : -1;
      const out = p.cR.clone().multiplyScalar(side);
      const cross = -hand.clone().sub(p.shoulderC).dot(out);
      const pro = smooth(-0.05, 0.3, cross) * 0.45;
      const q = new THREE.Quaternion().setFromUnitVectors(out, out.clone().multiplyScalar(Math.cos(pro)).addScaledVector(p.cF, Math.sin(pro)))
        .multiply(new THREE.Quaternion().setFromAxisAngle(p.cF.clone().negate(), side * lift));
      setRot('clavicle_' + s, q.multiply(R.chest));
    }

    // ----- right arm: the hand is locked to the racket at the grip -----
    const racketW = new THREE.Matrix4().copy(p.racketM).setPosition(p.rHand);
    const handR = racketW.clone().multiply(gripRelRInv);
    const wristR = new THREE.Vector3().setFromMatrixPosition(handR);
    const qHandR = new THREE.Quaternion().setFromRotationMatrix(handR);
    armTo('r', wristR, qHandR, p.rShoulder, p.rElbow, p.rHand);

    // ----- left arm: on the throat during the take-back, free after -----
    const throat = p.rHand.clone().addScaledVector(p.racketDir, DIM.racketHandToThroat);
    const throatW = new THREE.Matrix4().copy(p.racketM)
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI))
      .setPosition(throat);
    const handLThroat = throatW.multiply(gripRelLInv);
    const wOnThroat = p.lOnThroat;
    const foreDirL = p.lHand.clone().sub(p.lElbow).normalize();
    const wristFree = p.lHand.clone().addScaledVector(foreDirL, -lPalmOffset);
    const wristL = wristFree.lerp(new THREE.Vector3().setFromMatrixPosition(handLThroat), wOnThroat);
    const qThroat = new THREE.Quaternion().setFromRotationMatrix(handLThroat);
    armTo('l', wristL, wOnThroat > 0 ? qThroat : null, p.lShoulder, p.lElbow, p.lHand, wOnThroat);

    // ----- legs and feet -----
    for (const s of ['l', 'r']) {
      const leg = s === 'r' ? p.rLeg : p.lLeg;
      const hip = pos('thigh_' + s);
      const pole = leg.knee.clone().sub(leg.hip);
      const { rLo } = limb('leg' + s, 'thigh_' + s, 'calf_' + s, hip, leg.ankle, perp(pole, leg.ankle.clone().sub(leg.hip).normalize()));
      setRot('calf_' + s, rLo);
      const yaw = new THREE.Quaternion().setFromAxisAngle(UP, THREE.MathUtils.degToRad(leg.yaw) + Math.PI);
      setRot('foot_' + s, yaw);
    }
  }

  // Arm IK to a wrist position; the hand takes qHand (blended by w).
  // Two choices are free and are planned over the whole stroke (makePlan):
  // the elbow swivel about the shoulder-wrist axis, and how much of the
  // hand's twist the forearm takes. Planning them as smooth functions of t
  // keeps the elbow from flipping sides and the forearm from popping 180.
  function armTo(s, wrist, qHand, poseShoulder, poseElbow, poseHand, w = 1) {
    const S = pos('upperarm_' + s);
    const axis = wrist.clone().sub(S).normalize();
    const poseDir = poseHand.clone().sub(poseShoulder).normalize();
    const p0 = perp(perp(poseElbow.clone().sub(poseShoulder), poseDir), axis);
    // For the planner: the arm's geometry and the forearm direction the hand
    // wants for a neutral wrist.
    const fN = qHand && w > 0 ? foreInHand[s].clone().applyQuaternion(qHand) : null;
    if (recording) recording.arm(s, { S: S.clone(), W: wrist.clone(), axis: axis.clone(), p0: p0.clone(), fN, w: fN ? w : 0 });
    const phi = plan ? sample(plan.phi[s]) : 0;
    const pole = p0.clone().applyAxisAngle(axis, phi);
    const { rLo, dLo } = limb('arm' + s, 'upperarm_' + s, 'lowerarm_' + s, S, wrist, pole);
    let rFore = rLo;
    let qH = null;
    let twist = 0;
    if (qHand && w > 0) {
      const noWrist = rLo.clone().multiply(bind['hand_' + s].q);
      // Blend toward the held orientation by a rotation vector whose branch
      // (short or long way round) the plan keeps continuous in t, so a blend
      // near 180 degrees never snaps.
      const dq = qHand.clone().multiply(noWrist.clone().invert());
      if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
      const ang = 2 * Math.acos(Math.min(1, dq.w));
      const ax = new THREE.Vector3(dq.x, dq.y, dq.z);
      let rv = ax.lengthSq() > 1e-12 ? ax.normalize().multiplyScalar(ang) : new THREE.Vector3();
      if (plan?.wrist) {
        const ref = new THREE.Vector3(sample(plan.wrist[s][0]), sample(plan.wrist[s][1]), sample(plan.wrist[s][2]));
        const alt = rv.lengthSq() > 1e-12 ? rv.clone().addScaledVector(rv.clone().normalize(), -2 * Math.PI) : rv;
        if (alt.distanceTo(ref) < rv.distanceTo(ref)) rv = alt;
      }
      if (recording) recording.wrist(s, rv.clone(), w);
      const rl = rv.length() * w;
      qH = (rl > 1e-9 ? new THREE.Quaternion().setFromAxisAngle(rv.clone().normalize(), rl) : new THREE.Quaternion()).multiply(noWrist);
      // Twist of the hand about the forearm axis, relative to "no wrist".
      const d = qH.clone().multiply(noWrist.clone().invert());
      if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
      twist = 2 * Math.atan2(new THREE.Vector3(d.x, d.y, d.z).dot(dLo), d.w);
      // Same angle, on the branch the plan follows (continuous in t).
      if (plan?.twist) twist = wrapNear(twist, sample(plan.twist[s]));
      rFore = new THREE.Quaternion().setFromAxisAngle(dLo, twist * 0.5).multiply(rLo);
    }
    if (recording) recording.twist(s, twist, qHand && w > 0 ? w : 0);
    setRot('lowerarm_' + s, rFore);
    if (qH) {
      setRot('hand_' + s, qH.multiply(bind['hand_' + s].q.clone().invert()));
    } else {
      setRot('hand_' + s, rFore);
    }
  }

  // ---------- planning ----------
  const STEP = 1 / 100;
  let plan = null, recording = null, curT = 0;
  function sample(arr) {
    const x = THREE.MathUtils.clamp(curT / STEP, 0, arr.length - 1);
    const i = Math.floor(x), f = x - i;
    return arr[i] * (1 - f) + arr[Math.min(i + 1, arr.length - 1)] * f;
  }
  function wrapNear(a, ref) {
    return a + 2 * Math.PI * Math.round((ref - a) / (2 * Math.PI));
  }

  // ---------- torso model (for keeping the arms out of the body) ----------
  // A stack of horizontal radial profiles of the shirt's torso in bind space.
  // A point at time t is mapped back to bind space through spine_01 (low) or
  // spine_03 (chest) and compared with the profile there.
  const torso = (() => {
    let shirt = null;
    root.traverse((o) => { if (o.isSkinnedMesh && /Shirt/.test(o.name)) shirt = o; });
    const sk = shirt.skeleton;
    const ids = new Set(['pelvis', 'spine_01', 'spine_02', 'spine_03'].map((n) => sk.bones.findIndex((b) => b.name === n)));
    const pa = shirt.geometry.attributes.position, si = shirt.geometry.attributes.skinIndex, sw = shirt.geometry.attributes.skinWeight;
    const pts = [];
    for (let i = 0; i < pa.count; i++) {
      let wt = 0;
      for (let k = 0; k < 4; k++) if (ids.has(si.getComponent(i, k))) wt += sw.getComponent(i, k);
      if (wt > 0.6) pts.push(new THREE.Vector3().fromBufferAttribute(pa, i).applyMatrix4(shirt.bindMatrix));
    }
    const y0 = Math.min(...pts.map((q) => q.y)), y1 = Math.max(...pts.map((q) => q.y));
    const HB = 0.02, NA = 48, nh = Math.ceil((y1 - y0) / HB) + 1;
    const cen = Array.from({ length: nh }, () => [0, 0, 0]);
    for (const q of pts) { const c = cen[Math.floor((q.y - y0) / HB)]; c[0] += q.x; c[1] += q.z; c[2]++; }
    for (const c of cen) if (c[2]) { c[0] /= c[2]; c[1] /= c[2]; }
    const rad = Array.from({ length: nh }, () => new Float32Array(NA));
    for (const q of pts) {
      const h = Math.floor((q.y - y0) / HB), c = cen[h];
      const a = Math.floor(((Math.atan2(q.x - c[0], q.z - c[1]) + Math.PI) / (2 * Math.PI)) * NA) % NA;
      rad[h][a] = Math.max(rad[h][a], Math.hypot(q.x - c[0], q.z - c[1]));
    }
    for (const r of rad) {
      // Fill empty angle bins from their neighbours.
      for (let pass = 0; pass < NA; pass++) {
        let left = 0;
        for (let a = 0; a < NA; a++) if (!r[a]) { const v = Math.max(r[(a + NA - 1) % NA], r[(a + 1) % NA]); if (v) r[a] = v; else left++; }
        if (!left) break;
      }
    }
    const b1 = sk.bones.findIndex((b) => b.name === 'spine_01'), b3 = sk.bones.findIndex((b) => b.name === 'spine_03');
    const toBind = (bi) => new THREE.Matrix4().multiplyMatrices(groupInv, sk.bones[bi].matrixWorld)
      .multiply(sk.boneInverses[bi]).multiply(shirt.bindMatrix).invert();
    return {
      frames: () => ({ m1: toBind(b1), m3: toBind(b3) }),
      // How deep a ball of radius r at group point p sinks into the torso.
      depth(p, r, f) {
        let q = p.clone().applyMatrix4(f.m1);
        if (q.y > 1.18) q = p.clone().applyMatrix4(f.m3);
        const h = Math.floor((q.y - y0) / HB);
        if (h < 0 || h >= nh) return 0;
        const c = cen[h];
        const a = Math.floor(((Math.atan2(q.x - c[0], q.z - c[1]) + Math.PI) / (2 * Math.PI)) * NA) % NA;
        return Math.max(0, rad[h][a] + r - Math.hypot(q.x - c[0], q.z - c[1]));
      },
    };
  })();

  // Elbow swivel plan: at every sample, score candidate swivel angles by
  // wrist bend (hand held) plus how far the upper arm and forearm sink into
  // the torso, then pick the cheapest smooth path through time (dynamic
  // programming with a penalty on elbow speed).
  function planSwivel(rows, frames, s) {
    const J = 72, n = rows.length, L = limbs['arm' + s];
    const cost = rows.map((c, i) => {
      const out = new Float64Array(J);
      const d = THREE.MathUtils.clamp(c.S.distanceTo(c.W), Math.abs(L.l1 - L.l2) + 1e-3, L.l1 + L.l2 - 1e-4);
      const a = (L.l1 * L.l1 - L.l2 * L.l2 + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, L.l1 * L.l1 - a * a));
      const base = c.S.clone().addScaledVector(c.axis, a);
      for (let j = 0; j < J; j++) {
        const phi = (j / J) * 2 * Math.PI - Math.PI;
        const E = base.clone().addScaledVector(c.p0.clone().applyAxisAngle(c.axis, phi), h);
        let pen = 0;
        for (const u of [0.45, 0.75, 1]) pen += torso.depth(c.S.clone().lerp(E, u), 0.05, frames[i]) ** 2;
        for (const u of [0.3, 0.6, 0.9]) pen += torso.depth(E.clone().lerp(c.W, u), 0.042, frames[i]) ** 2;
        let bend = 0;
        if (c.fN) bend = c.W.clone().sub(E).normalize().angleTo(c.fN) ** 2 * Math.min(1, 4 * c.w);
        out[j] = bend + 4000 * pen + 0.05 * phi * phi;
      }
      return out;
    });
    const lam = 60, wrapD = (k) => { const x = Math.abs(k) % J; return Math.min(x, J - x) * (2 * Math.PI / J); };
    const acc = [cost[0].slice()], back = [];
    for (let i = 1; i < n; i++) {
      const cur = new Float64Array(J), bk = new Int16Array(J);
      for (let j = 0; j < J; j++) {
        let best = Infinity, bj = 0;
        for (let k = 0; k < J; k++) {
          const v = acc[i - 1][k] + lam * wrapD(j - k) ** 2;
          if (v < best) { best = v; bj = k; }
        }
        cur[j] = best + cost[i][j];
        bk[j] = bj;
      }
      acc.push(cur);
      back.push(bk);
    }
    let j = acc[n - 1].indexOf(Math.min(...acc[n - 1]));
    const idx = new Array(n);
    for (let i = n - 1; i >= 0; i--) { idx[i] = j; if (i) j = back[i - 1][j]; }
    // Continuous angles, then a light moving average to remove grid steps.
    const path = idx.map((k) => (k / J) * 2 * Math.PI - Math.PI);
    for (let i = 1; i < n; i++) path[i] = wrapNear(path[i], path[i - 1]);
    return path.map((_, i) => {
      let sum = 0, cnt = 0;
      for (let k = Math.max(0, i - 4); k <= Math.min(n - 1, i + 4); k++) { sum += path[k]; cnt++; }
      return sum / cnt;
    });
  }

  function record(poseAt, duration) {
    const rows = { frames: [], r: { arm: [], twist: [], w: [], wrist: [] }, l: { arm: [], twist: [], w: [], wrist: [] } };
    recording = {
      frame: (f) => rows.frames.push(f),
      arm: (s, c) => rows[s].arm.push(c),
      twist: (s, tw, w) => { rows[s].twist.push(tw); rows[s].w.push(w); },
      wrist: (s, rv, w) => { rows[s].wrist[rows.frames.length - 1] = [rv, w]; },
    };
    const look = new THREE.Vector3(0, 1.1, -10);
    for (let i = 0; i * STEP <= duration + 1e-9; i++) {
      curT = i * STEP;
      update(poseAt(curT), look);
    }
    recording = null;
    return rows;
  }

  function makePlan(poseAt, duration) {
    plan = null;
    const a = record(poseAt, duration);
    plan = { phi: { r: planSwivel(a.r.arm, a.frames, 'r'), l: planSwivel(a.l.arm, a.frames, 'l') } };
    // With the swivel settled, keep the wrist blend's rotation continuous.
    const b = record(poseAt, duration);
    plan.wrist = { r: wristBranches(b.r.wrist, a.frames.length), l: wristBranches(b.l.wrist, a.frames.length) };
    // Then unwrap the forearm twist along t, anchored to zero turns wherever
    // the hand is let go (no twist applied there), so the forearm doesn't
    // snap a half turn on release.
    const c = record(poseAt, duration);
    plan.twist = { r: unwrapRuns(c.r.twist, c.r.w), l: unwrapRuns(c.l.twist, c.l.w) };
  }

  // Rotation vectors along t, each on the branch (short / long way) nearest
  // the previous sample; zero where the hand is free.
  function wristBranches(rows, n) {
    const xs = new Float64Array(n), ys = new Float64Array(n), zs = new Float64Array(n);
    let prev = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const row = rows[i];
      let r = row && row[1] > 0 ? row[0].clone() : new THREE.Vector3();
      if (r.lengthSq() > 1e-12) {
        const alt = r.clone().addScaledVector(r.clone().normalize(), -2 * Math.PI);
        if (alt.distanceTo(prev) < r.distanceTo(prev)) r = alt;
      }
      xs[i] = r.x; ys[i] = r.y; zs[i] = r.z;
      prev = r;
    }
    return [Array.from(xs), Array.from(ys), Array.from(zs)];
  }

  function unwrapRuns(v, w) {
    const out = v.slice();
    for (let i = 1; i < out.length; i++) out[i] = wrapNear(out[i], out[i - 1]);
    // Each run of held samples gets one whole-turn offset: zero at a release.
    let i = 0;
    while (i < out.length) {
      if (!(w[i] > 0)) { out[i] = 0; i++; continue; }
      let j = i;
      while (j + 1 < out.length && w[j + 1] > 0) j++;
      // Anchor at the release if the run ends in one, else at its start.
      const anchor = j + 1 < out.length ? out[j] : out[i];
      const k = Math.round(anchor / (2 * Math.PI));
      for (let m = i; m <= j; m++) out[m] -= 2 * Math.PI * k;
      i = j + 1;
    }
    return out;
  }

  function updateAt(p, look, t) {
    curT = t ?? 0;
    update(p, look);
  }

  return { update: updateAt, makePlan, plan: () => plan };
}
