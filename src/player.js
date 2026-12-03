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
import { DIM } from './pose.js';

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
    if (last) driver.update(last.p, last.look);
    return root;
  });

  function update(p, lookTarget) {
    last = { p, look: lookTarget };
    if (driver) driver.update(p, lookTarget);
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

  const IDENTITY = new THREE.Quaternion();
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

    // ----- clavicles follow the chest, lifting a little when the arm rises -----
    for (const s of ['l', 'r']) {
      const hand = s === 'r' ? p.rHand : p.lHand;
      const sh = s === 'r' ? p.rShoulder : p.lShoulder;
      const lift = smooth(0.0, 0.35, hand.y - sh.y) * 0.22;
      const side = s === 'r' ? 1 : -1;
      const q = new THREE.Quaternion().setFromAxisAngle(p.cF.clone().negate(), side * lift);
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
    const wOnThroat = 1 - smooth(0.03, 0.12, p.lHand.distanceTo(throat));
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

  // Arm IK to a wrist position; the hand takes qHand (blended by w), and the
  // forearm takes half of the hand's twist so the wrist doesn't candy-wrap.
  function armTo(s, wrist, qHand, poseShoulder, poseElbow, poseHand, w = 1) {
    const S = pos('upperarm_' + s);
    const poseDir = poseHand.clone().sub(poseShoulder).normalize();
    let pole = perp(poseElbow.clone().sub(poseShoulder), poseDir);
    if (qHand && w > 0) {
      // Swivel the elbow so the forearm lines up with the hand (neutral
      // wrist): aim the bend toward where the hand wants the elbow to be.
      const fN = foreInHand[s].clone().applyQuaternion(qHand);
      const eStar = wrist.clone().addScaledVector(fN, -limbs['arm' + s].l2);
      const axis = wrist.clone().sub(S).normalize();
      const off = eStar.sub(S);
      off.addScaledVector(axis, -off.dot(axis));
      if (off.lengthSq() > 1e-6) pole = pole.lerp(off.normalize(), w).normalize();
    }
    const { rLo, dLo } = limb('arm' + s, 'upperarm_' + s, 'lowerarm_' + s, S, wrist, pole);
    let rFore = rLo;
    let qH = null;
    if (qHand && w > 0) {
      // Hand delta relative to "no wrist rotation".
      const noWrist = rLo.clone().multiply(bind['hand_' + s].q);
      qH = noWrist.clone().slerp(qHand, w);
      const delta = qH.clone().multiply(noWrist.clone().invert());
      // Twist part of delta about the forearm axis.
      const axis = dLo;
      const tw = new THREE.Quaternion(delta.x, delta.y, delta.z, delta.w);
      const proj = axis.clone().multiplyScalar(new THREE.Vector3(tw.x, tw.y, tw.z).dot(axis));
      tw.set(proj.x, proj.y, proj.z, delta.w).normalize();
      rFore = IDENTITY.clone().slerp(tw, 0.5).multiply(rLo);
    }
    setRot('lowerarm_' + s, rFore);
    if (qH) {
      setRot('hand_' + s, qH.multiply(bind['hand_' + s].q.clone().invert()));
    } else {
      setRot('hand_' + s, rFore);
    }
  }

  return { update };
}
