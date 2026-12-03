// A stylised right hand wrapped around an octagonal handle.
//
// Frame: racket-local. Handle runs along +Y (racket head at +Y, butt cap at
// -Y). Bevel 1 faces -X, bevel 3 faces +Z; bevels are numbered clockwise
// when you look from the butt cap toward the head (right-hander).
// Rotating the hand group by (bevel - 1) * 45° about Y puts the palm on
// that bevel.
import * as THREE from 'three';

export const SKIN = 0xd9a07a;
export const HANDLE_R = 0.0165; // inradius of the octagon (approx 4 3/8")

export const GRIPS = {
  continental: { bevel: 2, label: 'Continental', use: 'Slice, volleys' },
  eastern: { bevel: 1, label: 'Eastern backhand', use: 'Topspin drive' },
  semiwestern: { bevel: 8, label: 'Semi-western', use: 'Heavy topspin, high balls' },
};

// Unit vector pointing out of bevel face at angle phi (radians, clockwise from bevel 1).
export function bevelDir(phi, target = new THREE.Vector3()) {
  return target.set(-Math.cos(phi), 0, Math.sin(phi));
}

const deg = THREE.MathUtils.degToRad;

function fingerPath(baseAngle, sweep, y0, y1, liftR, steps = 10) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const phi = baseAngle + sweep * k;
    // Start lifted off the handle (knuckle), then hug the surface.
    const r = HANDLE_R + 0.0095 + liftR * Math.pow(1 - k, 2.2);
    const d = bevelDir(phi);
    pts.push(new THREE.Vector3(d.x * r, THREE.MathUtils.lerp(y0, y1, k), d.z * r));
  }
  return new THREE.CatmullRomCurve3(pts);
}

function taperedTube(curve, r0, r1, material) {
  const geo = new THREE.TubeGeometry(curve, 24, 1, 10, false);
  // Taper the tube radius along its length.
  const pos = geo.attributes.position;
  const frames = curve.computeFrenetFrames(24, false);
  const v = new THREE.Vector3();
  for (let i = 0; i <= 24; i++) {
    const p = curve.getPointAt(i / 24);
    const r = THREE.MathUtils.lerp(r0, r1, i / 24);
    for (let j = 0; j <= 10; j++) {
      const idx = i * 11 + j;
      v.fromBufferAttribute(pos, idx).sub(p).multiplyScalar(r).add(p);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  void frames;
  geo.computeVertexNormals();
  const g = new THREE.Group();
  const tube = new THREE.Mesh(geo, material);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(r1, 12, 8), material);
  tip.position.copy(curve.getPointAt(1));
  const base = new THREE.Mesh(new THREE.SphereGeometry(r0, 12, 8), material);
  base.position.copy(curve.getPointAt(0));
  for (const m of [tube, tip, base]) {
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

export function createHand({ forearm = false, markers = false } = {}) {
  const skin = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6 });
  const hand = new THREE.Group();

  // Back of the hand / palm block sitting on bevel 1 (-X side).
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), skin);
  palm.scale.set(0.024, 0.05, 0.04);
  palm.position.set(-(HANDLE_R + 0.016), -0.018, 0.004);
  palm.castShadow = true;
  hand.add(palm);
  // Heel pad
  const heel = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), skin);
  heel.scale.set(0.02, 0.026, 0.028);
  heel.position.set(-(HANDLE_R + 0.012), -0.058, -0.012);
  hand.add(heel);

  // Fingers: index nearest the racket head, pinky nearest the butt.
  // They wrap clockwise (toward bevel 2, 3, 4...).
  const fingers = [
    { y0: 0.022, y1: 0.038, sweep: deg(200), r: 0.0102, lift: 0.013 }, // index (slightly spread "trigger")
    { y0: 0.0, y1: 0.006, sweep: deg(220), r: 0.0108, lift: 0.014 },
    { y0: -0.021, y1: -0.019, sweep: deg(210), r: 0.0104, lift: 0.013 },
    { y0: -0.041, y1: -0.042, sweep: deg(190), r: 0.0092, lift: 0.011 },
  ];
  // Knuckle ridge: the back of the hand rising into the base knuckles.
  const ridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.06, 6, 12), skin);
  {
    const d = bevelDir(deg(6));
    const r = HANDLE_R + 0.022;
    ridge.position.set(d.x * r, -0.006, d.z * r);
    ridge.castShadow = true;
    hand.add(ridge);
  }
  const start = deg(10);
  for (const f of fingers) {
    hand.add(taperedTube(fingerPath(start, f.sweep, f.y0, f.y1, f.lift), f.r * 1.05, f.r * 0.82, skin));
  }
  // Thumb wraps the other way (toward bevel 8, 7), angled up toward the middle finger.
  hand.add(taperedTube(fingerPath(-deg(35), -deg(115), -0.035, 0.004, 0.016, 12), 0.0125, 0.0095, skin));

  if (forearm) {
    const wrist = new THREE.Vector3(-(HANDLE_R + 0.02), -0.075, 0.0);
    const dir = new THREE.Vector3(-0.62, -0.78, 0.05).normalize();
    const len = 0.1;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, len, 20), skin);
    arm.position.copy(wrist).addScaledVector(dir, len / 2);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    arm.castShadow = true;
    hand.add(arm);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0265, 0.0255, 0.03, 20), new THREE.MeshStandardMaterial({ color: 0xff8a3d, roughness: 0.9 }));
    band.position.copy(wrist).addScaledVector(dir, 0.035);
    band.quaternion.copy(arm.quaternion);
    hand.add(band);
  }

  let knuckle = null;
  if (markers) {
    knuckle = new THREE.Mesh(
      new THREE.SphereGeometry(0.0075, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xff8a3d, emissive: 0xff6a00, emissiveIntensity: 0.9 }),
    );
    // Base knuckle of the index finger sits right above the palm bevel.
    const kd = bevelDir(deg(8));
    const kr = HANDLE_R + 0.0095 + 0.013 + 0.009;
    knuckle.position.set(kd.x * kr, 0.024, kd.z * kr);
    hand.add(knuckle);
    const heelMark = new THREE.Mesh(
      new THREE.SphereGeometry(0.0065, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xffaa00, emissiveIntensity: 0.7 }),
    );
    const hd = bevelDir(-deg(12));
    heelMark.position.set(hd.x * (HANDLE_R + 0.03), -0.062, hd.z * (HANDLE_R + 0.03));
    hand.add(heelMark);
  }

  const setOpacity = (o) => {
    hand.traverse((m) => {
      if (!m.material || m === knuckle) return;
      m.material.transparent = o < 1;
      m.material.opacity = o;
      m.material.depthWrite = o >= 1;
    });
  };
  return { group: hand, knuckle, setOpacity };
}

// Simple relaxed left hand (mitten with thumb), along local +Y.
export function createMitten() {
  const skin = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6 });
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skin);
  palm.scale.set(0.042, 0.06, 0.022);
  palm.position.y = 0.045;
  palm.castShadow = true;
  g.add(palm);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.035, 4, 8), skin);
  thumb.position.set(0.035, 0.03, -0.01);
  thumb.rotation.z = -0.7;
  g.add(thumb);
  return g;
}
