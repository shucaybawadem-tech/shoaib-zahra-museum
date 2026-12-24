// Shoaib and Zahra: loading, materials, and a procedural body rig.
// Feet and hands are solved with inverse kinematics so nobody slides, floats or snaps.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { HEIGHT, LOOK } from './config.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
const v = (x = 0, y = 0, z = 0) => new V3(x, y, z);
const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;
const X = v(1, 0, 0), Y = v(0, 1, 0);
const euler = (x, y, z) => new Q4().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));

// Orientation that maps (dir0, normal0) onto (dir, normal)
function basis(dir, normal) {
  const u = dir.clone().normalize();
  const n = normal.clone().addScaledVector(u, -normal.dot(u)).normalize();
  return new Q4().setFromRotationMatrix(new THREE.Matrix4().makeBasis(n, u, v().crossVectors(n, u)));
}
const align = (d0, n0, d, n) => basis(d, n).multiply(basis(d0, n0).invert());

// Two-bone IK. Returns world rotations for the upper and lower bones.
function solveLimb(H, T, a, b, rest, restPole, pole) {
  const d = T.clone().sub(H);
  const len = clamp(d.length(), Math.abs(a - b) + 1e-3, (a + b) * 0.9995);
  d.normalize();
  const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  const cos = clamp((a * a + len * len - b * b) / (2 * a * len), -1, 1);
  const K = H.clone().addScaledVector(d, a * cos).addScaledVector(p, a * Math.sqrt(1 - cos * cos));
  const end = H.clone().addScaledVector(d, len);
  const n = v().crossVectors(p, d), n0 = v().crossVectors(restPole, rest);
  return { up: align(rest, n0, K.clone().sub(H), n), low: align(rest, n0, end.sub(K), n) };
}

const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];
const JOINTS = ['Proximal', 'Intermediate', 'Distal'];

export class Character {
  constructor(id, vrm) {
    this.id = id; this.vrm = vrm;
    this.root = new THREE.Group(); this.root.name = id;
    this.root.add(vrm.scene);
    this.eye = new THREE.Object3D();
    this.t = id === 'zahra' ? 3.1 : 0;
    this.nextBlink = 2; this.blinkT = 1;
    this.headAim = { yaw: 0, pitch: 0 };
    this.height = HEIGHT[id];
    this.s = Character.pose();
  }

  // Everything the animation timelines are allowed to touch.
  static pose() {
    return {
      x: 0, z: 0, yaw: 0, // where the body is and which way it faces
      hip: 0, hipZ: 0, hipX: 0, // hip offsets in metres (hip is 0 standing, negative = lower)
      lean: 0, twist: 0, bend: 0, tilt: 0, // torso and head attitude
      hop: 0, breathe: 1,
      footL: { x: 0, z: 0, yaw: 0, lift: 0, pitch: 0, ky: 0 },
      footR: { x: 0, z: 0, yaw: 0, lift: 0, pitch: 0, ky: 0 },
      swingL: 0, swingR: 0, elbowL: 0.22, elbowR: 0.22, openL: 0, openR: 0,
      // hands in body space (metres), fd = finger direction, pd = palm direction, w = how much IK is applied
      handL: { w: 0, x: 0.2, y: 1, z: 0.2, fx: 0, fy: 0, fz: 1, px: -1, py: 0, pz: 0, ex: 1, ey: -1, ez: -0.4, curl: 0.42 },
      handR: { w: 0, x: -0.2, y: 1, z: 0.2, fx: 0, fy: 0, fz: 1, px: 1, py: 0, pz: 0, ex: -1, ey: -1, ez: -0.4, curl: 0.42 },
      look: { x: 0, y: 1.6, z: 0, w: 0 },
      face: { relaxed: 0.45, happy: 0, sad: 0, Surprised: 0, aa: 0, close: 0 },
    };
  }

  init() {
    const { vrm } = this, h = vrm.humanoid;
    this.b = (n) => h.getNormalizedBoneNode(n);
    h.getRawBoneNode('head').scale.setScalar(0.9); // more grown-up proportions
    const rest = (n) => { const p = this.b(n).position; return v(-p.x, p.y, -p.z); }; // VRM0 space -> facing +Z
    this.rest = {};
    for (const n of ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', ...['left', 'right'].flatMap((s) => ['Shoulder', 'UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot', 'Toes'].map((k) => s + k))]) if (this.b(n)) this.rest[n] = rest(n);
    this.hipRest = this.rest.hips.clone();
    this.ankleY = this.hipRest.y + this.rest.leftUpperLeg.y + this.rest.leftLowerLeg.y + this.rest.leftFoot.y;
    this.scale = 1;
    this.apply(0); vrm.update(0);
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(vrm.scene, true);
    this.scale = this.height / (box.max.y - box.min.y);
    this.soleY = box.min.y;
    this.root.scale.setScalar(this.scale);
    vrm.lookAt.target = this.eye;
    // let long hair hang instead of springing out behind the head
    for (const j of vrm.springBoneManager?.joints ?? []) { j.settings.gravityPower = this.id === 'zahra' ? 0.55 : 0.05; j.settings.gravityDir.set(0, -1, 0); if (this.id === 'zahra') { j.settings.stiffness *= 0.55; j.settings.dragForce = 0.5; } }
    vrm.springBoneManager?.reset();
  }

  // Put both feet flat under the body, no animation.
  plant(gap = 0.095) {
    const s = this.s;
    for (const [f, k] of [[s.footL, 1], [s.footR, -1]]) {
      f.x = s.x + Math.cos(s.yaw) * gap * k; f.z = s.z - Math.sin(s.yaw) * gap * k; f.yaw = s.yaw; f.lift = f.pitch = f.ky = 0;
    }
  }

  setRot(name, q) { const b = this.b(name); if (b) b.quaternion.set(-q.x, q.y, -q.z, q.w); }

  // Turns the pose into bone rotations.
  apply(dt) {
    const s = this.s, k = 1 / this.scale, R = this.rest; this.t += dt;
    const t = this.t, br = s.breathe;
    this.root.position.set(s.x, s.hop, s.z); this.root.rotation.y = s.yaw;
    const toLocal = (x, y, z) => { // world metres -> body units
      const dx = x - s.x, dz = z - s.z, c = Math.cos(s.yaw), n = Math.sin(s.yaw);
      return v((dx * c - dz * n) * k, y * k, (dx * n + dz * c) * k);
    };
    const W = {}, P = {};
    const set = (n, parent, local) => { W[n] = (parent ? W[parent].clone() : new Q4()).multiply(local); this.setRot(n, local); };
    const place = (n, parent) => { P[n] = R[n].clone().applyQuaternion(W[parent]).add(P[parent]); };

    /* torso */
    const sway = Math.sin(t * 0.62) * 0.008 * br;
    P.hips = this.hipRest.clone().add(v(s.hipX * k + sway, s.hip * k - 0.012, s.hipZ * k));
    this.b('hips').position.set(-P.hips.x, P.hips.y, -P.hips.z);
    set('hips', null, euler(s.lean * 0.25, 0, -sway * 1.5));
    const breath = Math.sin(t * 1.55) * 0.012 * br;
    place('spine', 'hips'); set('spine', 'hips', euler(s.lean * 0.3 + s.bend * 0.3, s.twist * 0.3, sway * 2));
    place('chest', 'spine'); set('chest', 'spine', euler(s.lean * 0.25 + s.bend * 0.4 - breath, s.twist * 0.4, 0));
    let top = 'chest';
    if (R.upperChest) { place('upperChest', 'chest'); set('upperChest', 'chest', euler(s.lean * 0.2 + s.bend * 0.3 - breath, s.twist * 0.3, 0)); top = 'upperChest'; }

    /* head: aims at a point in the room */
    place('neck', top);
    const headY = P.neck.y + 0.12;
    const L = toLocal(s.look.x, s.look.y, s.look.z).sub(v(P.neck.x, headY, P.neck.z)).applyQuaternion(W[top].clone().invert());
    let yaw = Math.atan2(L.x, L.z), pitch = -Math.atan2(L.y, Math.hypot(L.x, L.z));
    if (Math.abs(yaw) > 2.4) yaw = 0;
    yaw = clamp(yaw, -1.05, 1.05) * s.look.w; pitch = clamp(pitch, -0.5, 0.6) * s.look.w;
    const a = this.headAim, rate = dt > 0 ? 5 : 1e6;
    a.yaw = damp(a.yaw, yaw, rate, dt || 1); a.pitch = damp(a.pitch, pitch, rate, dt || 1);
    const nod = Math.sin(t * 0.9) * 0.012 * br;
    set('neck', top, euler(a.pitch * 0.4, a.yaw * 0.4, s.tilt * 0.4));
    place('head', 'neck'); set('head', 'neck', euler(a.pitch * 0.5 + nod, a.yaw * 0.5, s.tilt * 0.6));
    this.eye.position.set(s.look.x, s.look.y, s.look.z);

    /* arms */
    for (const [side, m, hand, swing, elbow, open] of [['left', 1, s.handL, s.swingL, s.elbowL, s.openL], ['right', -1, s.handR, s.swingR, s.elbowR, s.openR]]) {
      const n = (x) => side + x;
      place(n('Shoulder'), top);
      const lift = hand.w * clamp((hand.y * k - 1.15) * 0.9, 0, 0.35);
      set(n('Shoulder'), top, euler(0, 0, m * (lift - 0.03)));
      place(n('UpperArm'), n('Shoulder'));
      const parent = W[n('Shoulder')], pInv = parent.clone().invert();
      // relaxed arm, hanging by the side
      let up = euler(-swing, 0, 0).multiply(new Q4().setFromAxisAngle(v(0, 0, 1), -m * (1.27 - open)));
      let low = new Q4().setFromAxisAngle(Y, -m * elbow);
      let wrist = euler(0, 0, -m * 0.05);
      if (hand.w > 0) {
        const T = v(hand.x * k, hand.y * k, hand.z * k), S = P[n('UpperArm')];
        const rest = R[n('LowerArm')].clone().normalize();
        const r = solveLimb(S, T, R[n('LowerArm')].length(), R[n('Hand')].length(), rest, v(0, 0, -1), v(hand.ex, hand.ey, hand.ez));
        const hq = align(v(m, 0, 0), v(0, -1, 0), v(hand.fx, hand.fy, hand.fz), v(hand.px, hand.py, hand.pz));
        // share the wrist twist with the forearm so the sleeve never wrings
        const rel = r.low.clone().invert().multiply(hq), tw = new Q4(rel.x, 0, 0, rel.w).normalize();
        r.low.multiply(new Q4().slerp(tw, 0.55));
        const ul = pInv.multiply(r.up), ll = r.up.clone().invert().multiply(r.low), wl = r.low.clone().invert().multiply(hq);
        up = up.slerp(ul, hand.w); low = low.slerp(ll, hand.w); wrist = wrist.slerp(wl, hand.w);
      }
      set(n('UpperArm'), n('Shoulder'), up); place(n('LowerArm'), n('UpperArm'));
      set(n('LowerArm'), n('UpperArm'), low); place(n('Hand'), n('LowerArm')); set(n('Hand'), n('LowerArm'), wrist);
      FINGERS.forEach((f, i) => JOINTS.forEach((j, q) => this.setRot(n(f + j), new Q4().setFromAxisAngle(v(0, 0, 1), -m * hand.curl * (1 + i * 0.12) * (q === 0 ? 0.75 : 1)))));
      const th = Math.min(hand.curl, 0.6);
      this.setRot(n('ThumbMetacarpal'), euler(0, m * 0.42, -m * th * 0.3)); this.setRot(n('ThumbProximal'), euler(0, m * th * 0.35, 0)); this.setRot(n('ThumbDistal'), euler(0, m * th * 0.45, 0));
    }

    /* legs */
    for (const [side, f] of [['left', s.footL], ['right', s.footR]]) {
      const n = (x) => side + x;
      place(n('UpperLeg'), 'hips');
      const base = toLocal(f.x, 0, f.z), fy = f.yaw - s.yaw, qy = new Q4().setFromAxisAngle(Y, fy);
      const toes = R[n('Toes')], ball = v(base.x, this.ankleY, base.z).add(toes.clone().applyQuaternion(qy));
      const qf = qy.clone().multiply(new Q4().setFromAxisAngle(X, f.pitch));
      const ankle = ball.add(toes.clone().negate().applyQuaternion(qf)); ankle.y += f.lift * k;
      const pole = v(Math.sin(fy) * 0.8, f.ky, Math.cos(fy));
      const r = solveLimb(P[n('UpperLeg')], ankle, R[n('LowerLeg')].length(), R[n('Foot')].length(), R[n('LowerLeg')].clone().normalize(), v(0, 0, 1), pole);
      set(n('UpperLeg'), 'hips', W.hips.clone().invert().multiply(r.up));
      set(n('LowerLeg'), n('UpperLeg'), r.up.clone().invert().multiply(r.low));
      set(n('Foot'), n('LowerLeg'), r.low.clone().invert().multiply(qf));
      this.setRot(n('Toes'), new Q4().setFromAxisAngle(X, -clamp(f.pitch, 0, 1.15)));
    }

    /* face */
    const e = this.vrm.expressionManager, fc = s.face;
    this.blinkT += dt; if ((this.nextBlink -= dt) < 0) { this.blinkT = 0; this.nextBlink = 1.8 + Math.random() * 3.6; }
    const bl = this.blinkT < 0.2 ? Math.sin((this.blinkT / 0.2) * Math.PI) : 0;
    for (const n of ['relaxed', 'happy', 'sad', 'Surprised', 'aa']) e.setValue(n, fc[n]);
    e.setValue('blink', Math.max(bl * (1 - fc.happy) * (1 - fc.Surprised * 0.7), fc.close));
  }

  update(dt) { this.apply(dt); this.vrm.update(dt); }

  bone(name, target = v()) { return this.vrm.humanoid.getRawBoneNode(name).getWorldPosition(target); }
  // Measured height of the figure as currently posed.
  measure() { this.root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(this.vrm.scene, true); return b.max.y - b.min.y; }
}

function dress(vrm, look) {
  const seen = new Set();
  vrm.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true;
    const m = o.material;
    if (/^(brow|lash|eye|mouth)/.test(m.name)) o.castShadow = false;
    if (/^(eye|lash|brow|mouth)/.test(m.name)) o.receiveShadow = false;
    if (seen.has(m)) return; seen.add(m);
    for (const k in look) if (m.name.startsWith(k)) m.color.set(look[k]);
    if (/^(lash|eyeline)/.test(m.name)) m.color.set('#2a1512');
    if (m.map) m.map.anisotropy = 8;
    m.roughness = m.name.startsWith('hair') ? 0.5 : m.name.startsWith('skin') ? 0.68 : m.name.startsWith('cloth_shoes') ? 0.6 : 0.88;
    if (/^(skin|eye|mouth)/.test(m.name)) { // a little inner glow keeps skin soft and eyes bright
      m.emissive.copy(m.color); m.emissiveMap = m.map; m.emissiveIntensity = m.name === 'eye_light' ? 1 : m.name.startsWith('eye') ? 0.34 : 0.2;
    }
    if (m.name === 'skin_face') m.shadowSide = THREE.BackSide;
  });
}

export async function loadCharacters(scene, manager) {
  const loader = new GLTFLoader(manager);
  loader.register((p) => new VRMLoaderPlugin(p));
  const load = async (id) => {
    const g = await loader.loadAsync(`${import.meta.env.BASE_URL}assets/models/${id}.vrm`);
    const vrm = g.userData.vrm;
    VRMUtils.rotateVRM0(vrm);
    dress(vrm, LOOK[id]);
    const c = new Character(id, vrm);
    c.init(); scene.add(c.root, c.eye);
    return c;
  };
  const [shoaib, zahra] = await Promise.all([load('shoaib'), load('zahra')]);
  return { shoaib, zahra };
}

/* The ring box Shoaib holds out. */
export function createRingBox(scene) {
  const g = new THREE.Group(), velvet = new THREE.MeshStandardMaterial({ color: '#7a1f38', roughness: 0.85 });
  const cream = new THREE.MeshStandardMaterial({ color: '#fbf3ea', roughness: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ color: '#f0c777', metalness: 1, roughness: 0.18, envMapIntensity: 2.4 });
  const add = (geo, m, x, y, z, p = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  const w = 0.078, h = 0.032;
  add(new THREE.BoxGeometry(w, h, w), velvet, 0, h / 2, 0);
  add(new THREE.BoxGeometry(w * 0.84, 0.004, w * 0.84), cream, 0, h, 0);
  const lid = new THREE.Group(); lid.position.set(0, h, -w / 2); g.add(lid);
  add(new THREE.BoxGeometry(w, h * 0.8, w), velvet, 0, h * 0.42, w / 2, lid);
  add(new THREE.BoxGeometry(w * 0.84, 0.003, w * 0.84), cream, 0, -0.0005, w / 2, lid);
  add(new THREE.TorusGeometry(0.0155, 0.0023, 12, 40), gold, 0, h + 0.014, 0);
  const gem = add(new THREE.OctahedronGeometry(0.0085), new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.2, roughness: 0.02, envMapIntensity: 5, flatShading: true, emissive: '#ffe9f0', emissiveIntensity: 0.35 }), 0, h + 0.036, 0);
  g.visible = false; scene.add(g);
  const s = { show: 0, open: 0 };
  const a = v(), b = v();
  return {
    group: g, s,
    update(shoaib, dt) {
      g.visible = s.show > 0.01; if (!g.visible) return;
      shoaib.bone('rightHand', a); shoaib.bone('rightMiddleProximal', b);
      g.position.copy(b).lerp(a, 0.2); g.position.y += 0.022;
      g.rotation.y = shoaib.s.yaw; g.scale.setScalar(s.show * 1.15);
      lid.rotation.x = -s.open * 1.9; gem.rotation.y += dt * 1.5;
    },
  };
}
