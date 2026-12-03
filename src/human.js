// Procedural skinned tennis player. The body is one SkinnedMesh made of
// lofted cross-sections (torso, arms, legs) with blended weights at the
// joints, so elbows, knees, hips and the waist bend like skin rather than
// like separate capsules. Head, hands and shoes are rigid parts that follow
// their bones.
import * as THREE from 'three';
import { DIM } from './pose.js';
import { createHand, createMitten, SKIN } from './hand.js';

const COL = {
  skin: new THREE.Color(SKIN),
  shirt: new THREE.Color(0xf3f5f8),
  trim: new THREE.Color(0xff8a3d),
  shorts: new THREE.Color(0x22304a),
  sock: new THREE.Color(0xf7f7f7),
  band: new THREE.Color(0xff8a3d),
};

const BONES = ['pelvis', 'chest', 'head', 'lUpper', 'lFore', 'rUpper', 'rFore', 'lThigh', 'lShin', 'rThigh', 'rShin'];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));

const UP = new THREE.Vector3(0, 1, 0);
const Y = UP;
const RADIAL = 28;

// ---------- bind pose ----------
const ARM_BIND_ANGLE = THREE.MathUtils.degToRad(40);
const bind = {};
{
  const q = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
  const id = new THREE.Quaternion();
  const pelvis = new THREE.Vector3(0, 1.0, 0);
  bind.pelvis = { p: pelvis.clone(), q: id.clone() };
  bind.chest = { p: pelvis.clone().add(new THREE.Vector3(0, 0.2, 0)), q: id.clone() };
  const shoulderY = pelvis.y + DIM.spine;
  bind.head = { p: new THREE.Vector3(0, shoulderY + 0.1, 0), q: id.clone() };
  for (const [side, sx] of [['r', 1], ['l', -1]]) {
    const dir = new THREE.Vector3(sx * Math.sin(ARM_BIND_ANGLE), -Math.cos(ARM_BIND_ANGLE), 0);
    const aq = new THREE.Quaternion().setFromUnitVectors(Y, dir);
    const sh = new THREE.Vector3(sx * DIM.shoulderHalf, shoulderY, 0);
    bind[side + 'Upper'] = { p: sh, q: aq, dir };
    bind[side + 'Fore'] = { p: sh.clone().addScaledVector(dir, DIM.upperArm), q: aq.clone(), dir };
    const legQ = q(new THREE.Vector3(0, 0, 1), Math.PI);
    const hip = new THREE.Vector3(sx * DIM.hipHalf, pelvis.y - 0.05, 0);
    bind[side + 'Thigh'] = { p: hip, q: legQ, dir: new THREE.Vector3(0, -1, 0) };
    bind[side + 'Shin'] = { p: hip.clone().add(new THREE.Vector3(0, -DIM.thigh, 0)), q: legQ.clone(), dir: new THREE.Vector3(0, -1, 0) };
  }
}

// ---------- lofted segment builder ----------
// rings: [{ s, rx, rz, ox?, oz?, c }], local frame: Y along the bone, Z = back.
// A ring with sharp:true duplicates the previous ring position so colour
// changes stay crisp.
function loft(boneName, rings, weightFn, capStart = 0.8, capEnd = 0.8) {
  const { p, q } = bind[boneName];
  const expanded = [];
  for (const r of rings) {
    if (r.sharp && expanded.length) expanded.push({ ...expanded[expanded.length - 1], s: r.s - 0.0005, c: expanded[expanded.length - 1].c });
    expanded.push(r);
  }
  // Rounded caps.
  const first = expanded[0], last = expanded[expanded.length - 1];
  const capRings = (ring, dirSign, scale) => {
    const out = [];
    const rr = (ring.rx + ring.rz) / 2;
    for (let k = 3; k >= 1; k--) {
      const th = (k / 4) * (Math.PI / 2);
      out.push({ ...ring, s: ring.s + dirSign * rr * Math.sin(th) * scale, rx: ring.rx * Math.cos(th), rz: ring.rz * Math.cos(th) });
    }
    return out;
  };
  const startCap = capRings(first, -1, capStart); // s ascending (k=3 is furthest out)
  const endCap = capRings(last, 1, capEnd).reverse();
  const seq = [...startCap, ...expanded, ...endCap];
  const rFirst = (first.rx + first.rz) / 2, rLast = (last.rx + last.rz) / 2;

  const pos = [], col = [], si = [], sw = [], idx = [];
  const v = new THREE.Vector3();
  const pushVert = (x, y, z, c, s) => {
    v.set(x, y, z).applyQuaternion(q).add(p);
    pos.push(v.x, v.y, v.z);
    col.push(c.r, c.g, c.b);
    const w = weightFn(s);
    for (let k = 0; k < 4; k++) {
      si.push(w[k] ? w[k][0] : 0);
      sw.push(w[k] ? w[k][1] : 0);
    }
  };
  // pole at start
  const r0 = seq[0];
  pushVert(r0.ox ?? 0, first.s - rFirst * capStart, r0.oz ?? 0, r0.c, r0.s);
  for (const r of seq) {
    for (let j = 0; j < RADIAL; j++) {
      const a = (j / RADIAL) * Math.PI * 2;
      pushVert(r.rx * Math.cos(a) + (r.ox ?? 0), r.s, r.rz * Math.sin(a) + (r.oz ?? 0), r.c, r.s);
    }
  }
  const rl = seq[seq.length - 1];
  pushVert(rl.ox ?? 0, last.s + rLast * capEnd, rl.oz ?? 0, rl.c, rl.s);
  const ringStart = (i) => 1 + i * RADIAL;
  for (let j = 0; j < RADIAL; j++) idx.push(0, ringStart(0) + j, ringStart(0) + ((j + 1) % RADIAL));
  for (let i = 0; i < seq.length - 1; i++) {
    for (let j = 0; j < RADIAL; j++) {
      const a = ringStart(i) + j, b = ringStart(i) + ((j + 1) % RADIAL);
      const c = ringStart(i + 1) + j, d = ringStart(i + 1) + ((j + 1) % RADIAL);
      idx.push(a, c, b, b, c, d);
    }
  }
  const lastPole = pos.length / 3 - 1;
  const lr = ringStart(seq.length - 1);
  for (let j = 0; j < RADIAL; j++) idx.push(lastPole, lr + ((j + 1) % RADIAL), lr + j);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const ramp = (s, a, b) => THREE.MathUtils.clamp((s - a) / (b - a), 0, 1);
const blend2 = (b1, b2, t) => (t <= 0 ? [[b1, 1]] : t >= 1 ? [[b2, 1]] : [[b1, 1 - t], [b2, t]]);

function merge(geos) {
  let vCount = 0;
  const attrs = { position: [], color: [], skinIndex: [], skinWeight: [], normal: [] };
  const index = [];
  for (const g of geos) {
    for (const k of Object.keys(attrs)) attrs[k].push(...g.attributes[k].array);
    for (const i of g.index.array) index.push(i + vCount);
    vCount += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(attrs.position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(attrs.normal, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(attrs.color, 3));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(attrs.skinIndex, 4));
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(attrs.skinWeight, 4));
  out.setIndex(index);
  return out;
}

function buildBody() {
  const { skin, shirt, trim, shorts, sock, band } = COL;
  const geos = [];

  // Torso: pelvis bone below the waist, chest bone above, blended in between
  // so the trunk visibly twists when the shoulders coil past the hips.
  geos.push(loft('pelvis', [
    { s: -0.13, rx: 0.115, rz: 0.085, c: shorts },
    { s: -0.07, rx: 0.165, rz: 0.106, oz: 0.006, c: shorts },
    { s: 0.0, rx: 0.168, rz: 0.11, oz: 0.004, c: shorts },
    { s: 0.055, rx: 0.156, rz: 0.102, c: shorts },
    { s: 0.06, rx: 0.157, rz: 0.103, c: shirt, sharp: true },
    { s: 0.13, rx: 0.146, rz: 0.096, c: shirt },
    { s: 0.22, rx: 0.155, rz: 0.1, c: shirt },
    { s: 0.32, rx: 0.172, rz: 0.112, oz: -0.006, c: shirt },
    { s: 0.4, rx: 0.183, rz: 0.11, oz: -0.002, c: shirt },
    { s: 0.45, rx: 0.172, rz: 0.098, c: shirt },
    { s: 0.49, rx: 0.1, rz: 0.07, c: shirt },
    { s: 0.5, rx: 0.064, rz: 0.06, c: trim, sharp: true },
    { s: 0.512, rx: 0.052, rz: 0.052, c: skin, sharp: true },
    { s: 0.6, rx: 0.047, rz: 0.048, oz: 0.006, c: skin },
  ], (s) => blend2(B.pelvis, B.chest, ramp(s, 0.1, 0.3)), 0.6, 0.6));

  for (const side of ['l', 'r']) {
    const upper = B[side + 'Upper'], fore = B[side + 'Fore'];
    geos.push(loft(side + 'Upper', [
      { s: -0.01, rx: 0.058, rz: 0.056, c: shirt },
      { s: 0.06, rx: 0.054, rz: 0.052, c: shirt },
      { s: 0.125, rx: 0.05, rz: 0.049, c: shirt },
      { s: 0.13, rx: 0.046, rz: 0.045, c: skin, sharp: true },
      { s: 0.2, rx: 0.044, rz: 0.042, c: skin },
      { s: 0.28, rx: 0.038, rz: 0.037, c: skin },
      { s: 0.31, rx: 0.036, rz: 0.035, c: skin },
    ], (s) => blend2(upper, fore, ramp(s, 0.25, 0.35) * 0.5), 0.9, 0.7));

    const foreRings = [
      { s: -0.02, rx: 0.038, rz: 0.036, c: skin },
      { s: 0.04, rx: 0.042, rz: 0.039, c: skin },
      { s: 0.1, rx: 0.042, rz: 0.036, c: skin },
      { s: 0.18, rx: 0.033, rz: 0.027, c: skin },
    ];
    if (side === 'r') {
      foreRings.push(
        { s: 0.195, rx: 0.036, rz: 0.03, c: band, sharp: true },
        { s: 0.24, rx: 0.033, rz: 0.027, c: band },
        { s: 0.245, rx: 0.028, rz: 0.022, c: skin, sharp: true },
      );
    } else {
      foreRings.push({ s: 0.24, rx: 0.028, rz: 0.022, c: skin });
    }
    foreRings.push({ s: 0.265, rx: 0.026, rz: 0.021, c: skin });
    geos.push(loft(side + 'Fore', foreRings, (s) => blend2(upper, fore, 0.5 + ramp(s, -0.03, 0.05) * 0.5), 0.7, 0.6));

    const thigh = B[side + 'Thigh'], shin = B[side + 'Shin'];
    geos.push(loft(side + 'Thigh', [
      { s: -0.06, rx: 0.088, rz: 0.094, c: shorts },
      { s: 0.05, rx: 0.088, rz: 0.092, oz: 0.004, c: shorts },
      { s: 0.2, rx: 0.08, rz: 0.082, c: shorts },
      { s: 0.205, rx: 0.073, rz: 0.075, c: skin, sharp: true },
      { s: 0.3, rx: 0.066, rz: 0.069, c: skin },
      { s: 0.4, rx: 0.054, rz: 0.055, c: skin },
      { s: 0.45, rx: 0.05, rz: 0.05, c: skin },
    ], (s) => {
      if (s < 0.06) return blend2(B.pelvis, thigh, 0.4 + ramp(s, -0.06, 0.06) * 0.6);
      return blend2(thigh, shin, ramp(s, 0.38, 0.5) * 0.5);
    }, 0.5, 0.7));

    geos.push(loft(side + 'Shin', [
      { s: -0.03, rx: 0.05, rz: 0.05, c: skin },
      { s: 0.06, rx: 0.051, rz: 0.057, oz: 0.009, c: skin },
      { s: 0.14, rx: 0.053, rz: 0.06, oz: 0.013, c: skin },
      { s: 0.26, rx: 0.041, rz: 0.043, oz: 0.005, c: skin },
      { s: 0.33, rx: 0.034, rz: 0.034, c: skin },
      { s: 0.335, rx: 0.035, rz: 0.035, c: sock, sharp: true },
      { s: 0.44, rx: 0.034, rz: 0.036, c: sock },
    ], (s) => blend2(thigh, shin, 0.5 + ramp(s, -0.04, 0.05) * 0.5), 0.7, 0.6));
  }
  return merge(geos);
}

function buildHead() {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.9 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf3f5f8, roughness: 0.7 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xff8a3d, roughness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.4 });
  const ell = (mat, sx, sy, sz, x, y, z) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  ell(skinMat, 0.086, 0.108, 0.098, 0, 0.115, 0); // cranium
  ell(skinMat, 0.068, 0.062, 0.074, 0, 0.068, -0.02); // jaw
  ell(skinMat, 0.014, 0.022, 0.016, 0, 0.1, -0.098); // nose
  ell(skinMat, 0.014, 0.026, 0.02, 0.087, 0.105, 0.008); // ears
  ell(skinMat, 0.014, 0.026, 0.02, -0.087, 0.105, 0.008);
  // Hair: back half of the head only, so the face stays clear.
  const hair = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18, 0, Math.PI, 0, Math.PI * 0.64), hairMat);
  hair.scale.set(0.091, 0.112, 0.104);
  hair.position.set(0, 0.117, 0.004);
  g.add(hair);
  ell(dark, 0.011, 0.008, 0.006, 0.032, 0.118, -0.09);
  ell(dark, 0.011, 0.008, 0.006, -0.032, 0.118, -0.09);

  // Cap: crown + brim. The brim makes the gaze direction obvious.
  const crown = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
  crown.scale.set(0.094, 0.082, 0.104);
  crown.position.set(0, 0.138, 0.004);
  crown.castShadow = true;
  g.add(crown);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.008, 28, 1, false, Math.PI / 2, Math.PI), trimMat);
  brim.scale.set(1, 1, 0.9);
  brim.position.set(0, 0.14, -0.06);
  brim.rotation.x = -0.18;
  brim.castShadow = true;
  g.add(brim);
  return g;
}

function buildShoe() {
  const g = new THREE.Group();
  const upper = new THREE.MeshStandardMaterial({ color: 0xf5f6f8, roughness: 0.6 });
  const sole = new THREE.MeshStandardMaterial({ color: 0x3b3f47, roughness: 0.9 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xff8a3d, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), upper);
  body.scale.set(0.048, 0.042, 0.135);
  body.position.set(0, 0.04, -0.045);
  body.castShadow = true;
  g.add(body);
  const heel = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), upper);
  heel.scale.set(0.045, 0.055, 0.06);
  heel.position.set(0, 0.06, 0.03);
  heel.castShadow = true;
  g.add(heel);
  const s = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28), sole);
  s.scale.set(0.05, 0.022, 0.143);
  s.position.set(0, 0.011, -0.04);
  s.castShadow = true;
  g.add(s);
  const swoosh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), accent);
  swoosh.scale.set(0.049, 0.012, 0.07);
  swoosh.position.set(0, 0.04, -0.035);
  g.add(swoosh);
  return g;
}

// ---------- public ----------
export function createHuman() {
  const group = new THREE.Group();

  const bones = BONES.map((n) => {
    const b = new THREE.Bone();
    b.name = n;
    b.position.copy(bind[n].p);
    b.quaternion.copy(bind[n].q);
    group.add(b);
    return b;
  });
  const bone = Object.fromEntries(BONES.map((n, i) => [n, bones[i]]));
  group.updateMatrixWorld(true);

  const body = new THREE.SkinnedMesh(
    buildBody(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.0 }),
  );
  body.castShadow = true;
  body.receiveShadow = true;
  body.frustumCulled = false;
  group.add(body);
  body.bind(new THREE.Skeleton(bones));

  bone.head.add(buildHead());

  const lShoe = buildShoe(), rShoe = buildShoe();
  group.add(lShoe, rShoe);

  const { group: rHand } = createHand();
  const lHand = createMitten();
  group.add(lHand);

  // scratch
  const qChest = new THREE.Quaternion(), qPelvis = new THREE.Quaternion();
  const qInv = new THREE.Quaternion(), qSwing = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

  const basis = (yAxis, zRef, out) => {
    const y = tmp.copy(yAxis).normalize();
    const z = tmp2.copy(zRef).addScaledVector(y, -zRef.dot(y)).normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    return out.setFromRotationMatrix(m.makeBasis(x, y, z));
  };

  // Rotate a bone so its bind direction (expressed in the parent's bind
  // frame) swings to the current direction in the parent's current frame.
  const swingBone = (name, parentQ, parentBindQ, from, to, origin) => {
    const b = bone[name];
    b.position.copy(origin);
    const curLocal = to.clone().sub(from).normalize().applyQuaternion(qInv.copy(parentQ).invert());
    const bindLocal = bind[name].dir.clone().applyQuaternion(qInv.copy(parentBindQ).invert());
    qSwing.setFromUnitVectors(bindLocal, curLocal);
    b.quaternion.copy(parentQ).multiply(qSwing).multiply(qInv.copy(parentBindQ).invert()).multiply(bind[name].q);
    return b.quaternion;
  };

  function update(p, lookTarget) {
    // Trunk
    const pF = new THREE.Vector3(-Math.sin(THREE.MathUtils.degToRad(p.pelvisYaw)), 0, -Math.cos(THREE.MathUtils.degToRad(p.pelvisYaw)));
    bone.pelvis.position.copy(p.pelvis);
    basis(p.spineDir, pF.clone().negate(), qPelvis);
    bone.pelvis.quaternion.copy(qPelvis);
    bone.chest.position.copy(p.pelvis).addScaledVector(p.spineDir, 0.2);
    basis(p.spineDir, p.cF.clone().negate(), qChest);
    bone.chest.quaternion.copy(qChest);

    // Head looks at the target (ball / contact point).
    const neck = p.shoulderC.clone().addScaledVector(p.spineDir, 0.1);
    bone.head.position.copy(neck);
    const look = lookTarget.clone().sub(neck.clone().add(new THREE.Vector3(0, 0.11, 0))).normalize();
    // Limit how far the head can turn relative to the chest.
    const lookFlat = new THREE.Vector3(look.x, 0, look.z).normalize();
    const cf = p.cF.clone().setY(0).normalize();
    const ang = Math.atan2(cf.clone().cross(lookFlat).y, cf.dot(lookFlat));
    const lim = THREE.MathUtils.degToRad(85);
    if (Math.abs(ang) > lim) {
      lookFlat.copy(cf).applyAxisAngle(UP, Math.sign(ang) * lim);
      look.set(lookFlat.x, look.y, lookFlat.z).normalize();
    }
    look.y = THREE.MathUtils.clamp(look.y, -0.55, 0.3);
    const z = look.clone().negate().normalize();
    const yv = UP.clone().addScaledVector(z, -UP.dot(z)).normalize();
    bone.head.quaternion.setFromRotationMatrix(m.makeBasis(new THREE.Vector3().crossVectors(yv, z), yv, z));

    // Arms (relative to chest) and legs (relative to pelvis).
    const id = new THREE.Quaternion();
    for (const s of ['r', 'l']) {
      const sh = s === 'r' ? p.rShoulder : p.lShoulder;
      const el = s === 'r' ? p.rElbow : p.lElbow;
      const hd = s === 'r' ? p.rHand : p.lHand;
      const qu = swingBone(s + 'Upper', qChest, id, sh, el, sh).clone();
      swingBone(s + 'Fore', qu, bind[s + 'Upper'].q, el, hd, el);
    }
    for (const s of ['r', 'l']) {
      const leg = s === 'r' ? p.rLeg : p.lLeg;
      const qt = swingBone(s + 'Thigh', qPelvis, id, leg.hip, leg.knee, leg.hip).clone();
      swingBone(s + 'Shin', qt, bind[s + 'Thigh'].q, leg.knee, leg.ankle, leg.knee);
    }

    for (const [shoe, leg] of [[lShoe, p.lLeg], [rShoe, p.rLeg]]) {
      shoe.position.copy(leg.foot);
      shoe.rotation.set(0, THREE.MathUtils.degToRad(leg.yaw), 0);
    }

    // Left hand: along the forearm, base at the wrist.
    const lDir = p.lHand.clone().sub(p.lElbow).normalize();
    lHand.position.copy(p.lElbow).addScaledVector(lDir, 0.245);
    lHand.quaternion.copy(basis(lDir, p.cF.clone(), new THREE.Quaternion()));
  }

  return { group, update, rHand };
}
