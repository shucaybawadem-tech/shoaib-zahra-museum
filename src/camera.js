// Both camera modes: free exploration and the filmed sequence.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import { ROOM } from './museum.js';

const clamp = THREE.MathUtils.clamp, D = THREE.MathUtils.degToRad, R = THREE.MathUtils.radToDeg;
const M = 0.35;

export class CameraRig {
  constructor(dom) {
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 40);
    // The filmed camera. "w" is how many metres must fit across the picture, so phones and desktops both frame the shot.
    this.film = { px: 5.6, py: 2.1, pz: 5.2, lx: -1.4, ly: 1.45, lz: -4, fov: 42, w: 0 };
    this.mode = 'cinematic';
    this.drift = 0;
    const c = this.controls = new OrbitControls(this.camera, dom);
    Object.assign(c, { enableDamping: true, dampingFactor: 0.06, rotateSpeed: 0.55, zoomSpeed: 0.9, enablePan: false, minDistance: 0.7, maxDistance: 9.5, minPolarAngle: 0.35, maxPolarAngle: 1.68, enabled: false });
    c.addEventListener('start', () => { this.flight?.kill(); this.flight = null; });
  }

  get aspect() { return this.camera.aspect; }
  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }

  // Place the camera from a film shot, widening the lens (then stepping back) until the shot fits.
  resolve(f, out = {}) {
    const p = new THREE.Vector3(f.px, f.py, f.pz), l = new THREE.Vector3(f.lx, f.ly, f.lz);
    let fov = f.fov, d = p.distanceTo(l);
    if (f.w > 0) {
      const need = (dist) => R(2 * Math.atan(f.w / 2 / dist / this.aspect));
      fov = Math.max(fov, need(d));
      const max = 60;
      if (fov > max) {
        const want = f.w / 2 / this.aspect / Math.tan(D(max / 2)), dir = p.clone().sub(l).normalize();
        p.copy(l).addScaledVector(dir, want);
        p.set(clamp(p.x, ROOM.x0 + M, ROOM.x1 - M), clamp(p.y, 0.3, ROOM.h - 0.5), clamp(p.z, ROOM.z0 + M, ROOM.z1 - M));
        fov = clamp(need(p.distanceTo(l)), 30, 74);
      }
    }
    return Object.assign(out, { p, l, fov });
  }

  toCinematic() { this.mode = 'cinematic'; this.controls.enabled = false; this.flight?.kill(); this.flight = null; }

  toExplore(target) {
    this.mode = 'explore';
    const c = this.camera, dir = new THREE.Vector3(); c.getWorldDirection(dir);
    // keep the current view, then hand over the controls
    const d = target ? clamp(c.position.distanceTo(target), 1.2, 6) : 3;
    this.controls.target.copy(c.position).addScaledVector(dir, d);
    this.controls.enabled = true; this.controls.update();
  }

  // Glide to look at something while exploring.
  flyTo(pos, target, dur = 1.6) {
    const c = this.controls; this.flight?.kill();
    const s = { t: 0 }, p0 = this.camera.position.clone(), t0 = c.target.clone();
    this.flight = gsap.to(s, { t: 1, duration: dur, ease: 'power2.inOut', onUpdate: () => { this.camera.position.lerpVectors(p0, pos, s.t); c.target.lerpVectors(t0, target, s.t); }, onComplete: () => { this.flight = null; } });
  }
  inspect({ target, normal, size }) {
    const fov = this.exploreFov(), d = Math.max(size[1] / 2 / Math.tan(D(fov / 2)), size[0] / 2 / Math.tan(D(fov / 2)) / this.aspect) * 1.22;
    this.flyTo(target.clone().addScaledVector(normal, clamp(d, 1, 8.5)), target.clone());
  }
  walkTo(point) {
    const c = this.controls, eye = 1.6, off = c.target.clone().sub(this.camera.position); off.y = 0; off.setLength(1.6);
    const p = new THREE.Vector3(clamp(point.x, ROOM.x0 + 0.8, ROOM.x1 - 0.8), eye, clamp(point.z, ROOM.z0 + 0.9, ROOM.z1 - 0.8));
    this.flyTo(p, p.clone().add(off).setY(1.45), 1.5);
  }
  exploreFov() { return this.aspect < 0.8 ? 62 : 48; }

  update(dt) {
    const c = this.camera; let fov;
    if (this.mode === 'cinematic') {
      const r = this.resolve(this.film);
      this.drift += dt;
      c.position.copy(r.p); c.position.x += Math.sin(this.drift * 0.37) * 0.018; c.position.y += Math.sin(this.drift * 0.53) * 0.01;
      c.lookAt(r.l); fov = r.fov;
    } else {
      const t = this.controls.target;
      t.set(clamp(t.x, ROOM.x0 + 0.05, ROOM.x1 - 0.05), clamp(t.y, 0.3, 3.4), clamp(t.z, ROOM.z0 + 0.05, ROOM.z1 - 0.05));
      this.controls.update(dt);
      const p = c.position;
      p.set(clamp(p.x, ROOM.x0 + M, ROOM.x1 - M), clamp(p.y, 0.25, ROOM.h - 0.45), clamp(p.z, ROOM.z0 + M, ROOM.z1 - M));
      if (p.x < -3.1 && p.x > -6.9 && p.z < -3.0) p.z = -3.0; // the dark feature wall is solid
      c.lookAt(t);
      fov = THREE.MathUtils.damp(c.fov, this.exploreFov(), 3, dt);
    }
    if (Math.abs(fov - c.fov) > 1e-3) { c.fov = fov; c.updateProjectionMatrix(); }
  }
}
