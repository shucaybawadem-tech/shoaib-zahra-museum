// The story: who moves where and when, plus the celebration.
import * as THREE from 'three';
import gsap from 'gsap';
import { Character } from './characters.js';
import { SCREEN } from './museum.js';

const PI = Math.PI;
const HIM = { start: [-4.45, -2.0], kneel: [-2.22, -2.85] };
const HER = { spot: [-1.14, -2.85] };
export const SCREEN_SHOT = { px: SCREEN.x, py: SCREEN.y - 0.1, pz: 0.35, lx: SCREEN.x, ly: SCREEN.y - 0.17, lz: -4.9, fov: 31, w: SCREEN.w * 1.1 };

const GAP = 0.095;
const side = (x, z, yaw, k) => ({ x: x + Math.cos(yaw) * GAP * k, z: z - Math.sin(yaw) * GAP * k, yaw });

export class Story {
  constructor({ shoaib, zahra, ring, screen, rig, lights }) {
    Object.assign(this, { shoaib, zahra, ring, screen, rig, lights });
    this.phase = 'waiting';
    this.reset();
  }

  /* ---------- helpers that add movement to a timeline ---------- */
  step(tl, c, foot, to, at, dur = 0.5, lift = 0.075) {
    const f = c.s[foot];
    tl.to(f, { ...to, duration: dur, ease: 'sine.inOut' }, at)
      .to(f, { lift, duration: dur * 0.45, ease: 'sine.out' }, at).to(f, { lift: 0, duration: dur * 0.55, ease: 'sine.in' }, at + dur * 0.45)
      .to(f, { pitch: 0.38, duration: dur * 0.35, ease: 'sine.out' }, at).to(f, { pitch: 0, duration: dur * 0.55, ease: 'sine.inOut' }, at + dur * 0.4);
  }

  walk(tl, c, [ax, az], [bx, bz], at, { steps = 6, dt = 0.56, endYaw } = {}) {
    const s = c.s, dx = bx - ax, dz = bz - az, D = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), L = D / (steps - 1);
    let prev = 0, prev2 = 0;
    for (let i = 0; i < steps; i++) {
      const last = i >= steps - 2, d = last ? D : Math.min(D, L * (i + 0.75)), k = i % 2 ? 1 : -1, foot = k > 0 ? 'footL' : 'footR';
      const y = last && endYaw !== undefined ? endYaw : yaw, t = at + i * dt;
      this.step(tl, c, foot, side(ax + (dx * d) / D, az + (dz * d) / D, y, k), t, dt * 1.06, 0.07);
      const mid = i === steps - 1 ? D : (d + prev) / 2;
      const ease = i === 0 ? 'power1.in' : i === steps - 1 ? 'power1.out' : 'none';
      tl.to(s, { x: ax + (dx * mid) / D, z: az + (dz * mid) / D, duration: dt, ease }, t);
      tl.to(s, { hip: -0.032, duration: dt / 2, ease: 'sine.inOut' }, t).to(s, { hip: last ? 0 : -0.012, duration: dt / 2, ease: 'sine.inOut' }, t + dt / 2);
      const sw = i === steps - 1 ? 0 : 0.3;
      tl.to(s, { swingL: k > 0 ? -sw : sw, swingR: k > 0 ? sw : -sw, twist: k * sw * 0.14, duration: dt, ease: 'sine.inOut' }, t);
      prev2 = prev; prev = d;
    }
    tl.to(s, { lean: 0.05, duration: dt }, at).to(s, { lean: 0, duration: dt * 1.5 }, at + dt * (steps - 1.5));
    if (endYaw !== undefined) tl.to(s, { yaw: endYaw, duration: dt * 2, ease: 'sine.inOut' }, at + dt * (steps - 2));
    return at + steps * dt;
  }

  // Turn on the spot with real little steps.
  turn(tl, c, x, z, yaw, at, dur = 1.5, steps = 3) {
    const s = c.s, y0 = this.track(c).yaw; this.track(c).yaw = yaw;
    const d = dur / (steps + 0.3), dir = Math.sign(yaw - y0);
    for (let i = 0; i < steps; i++) {
      const y = i >= steps - 2 ? yaw : y0 + ((yaw - y0) * (i + 1)) / (steps - 0.6), k = (i % 2 ? -1 : 1) * dir;
      this.step(tl, c, k > 0 ? 'footL' : 'footR', side(x, z, y, k), at + i * d, d * 1.15, 0.045);
    }
    tl.to(s, { yaw, x, z, duration: dur, ease: 'sine.inOut' }, at);
  }
  track(c) { return (this.tr[c.id] ??= { yaw: c.s.yaw }); }
  hand(tl, c, h, to, at, duration = 0.8, ease = 'power2.inOut') { tl.to(c.s[h], { ...to, duration, ease }, at); }
  face(tl, c, to, at, duration = 0.5) { tl.to(c.s.face, { relaxed: 0, happy: 0, sad: 0, Surprised: 0, aa: 0, close: 0, ...to, duration, ease: 'sine.inOut' }, at); }
  look(tl, c, x, y, z, at, duration = 0.7) { tl.to(c.s.look, { x, y, z, w: 1, duration, ease: 'sine.inOut' }, at); }
  shot(tl, to, at, duration, ease = 'sine.inOut') { tl.to(this.rig.film, { ...to, duration, ease }, at); }

  /* ---------- starting positions ---------- */
  reset() {
    this.main?.kill(); this.party?.kill(); this.tr = {};
    const put = (c, [x, z], yaw) => { // write the default pose into the same objects the rig reads
      const p = Character.pose();
      for (const k in p) if (typeof p[k] === 'object') { gsap.killTweensOf(c.s[k]); Object.assign(c.s[k], p[k]); } else c.s[k] = p[k];
      gsap.killTweensOf(c.s); Object.assign(c.s, { x, z, yaw }); c.plant();
    };
    put(this.shoaib, HIM.start, 2.95); put(this.zahra, HER.spot, 2.4);
    Object.assign(this.shoaib.s.look, { x: -5, y: 1.7, z: -3.4, w: 1 });
    Object.assign(this.zahra.s.look, { x: SCREEN.x, y: 1.95, z: -5, w: 1 });
    Object.assign(this.zahra.s, { elbowL: 0.35, elbowR: 0.35 });
    // Zahra waits with her hands folded in front of her
    Object.assign(this.zahra.s.handL, { w: 1, x: 0.012, y: 0.9, z: 0.205, fx: -0.55, fy: -0.75, fz: 0.1, px: 0, py: -0.1, pz: -1, ex: 1, ey: -0.5, ez: -0.8, curl: 0.35 });
    Object.assign(this.zahra.s.handR, { w: 1, x: -0.012, y: 0.905, z: 0.232, fx: 0.55, fy: -0.75, fz: 0.1, px: 0, py: -0.1, pz: -1, ex: -1, ey: -0.5, ez: -0.8, curl: 0.35 });
    gsap.killTweensOf([this.ring.s, this.lights.romance, this.lights.key, this.lights.hemi]);
    Object.assign(this.ring.s, { show: 0, open: 0 });
    this.lights.romance.intensity = 0; this.lights.key.intensity = 2.0; this.lights.hemi.intensity = 0.8;
    this.screen.reset();
    Object.assign(this.rig.film, { px: 5.7, py: 2.15, pz: 5.1, lx: -1.2, ly: 1.5, lz: -4, fov: 44, w: 6.2 });
    this.phase = 'waiting';
  }

  /* ---------- the proposal ---------- */
  play({ onScreen, onAsk }) {
    const { shoaib: S, zahra: Z, ring } = this, tl = (this.main = gsap.timeline());
    this.phase = 'playing';
    const [kx, kz] = HIM.kneel, [hx, hz] = HER.spot;

    // camera: wide view, the two of them, the knee, her reaction, then the screen
    this.shot(tl, { px: 3.1, py: 1.85, pz: 3.5, lx: -2.0, ly: 1.35, lz: -3.6, fov: 42, w: 4.7 }, 0, 5.4, 'sine.inOut');
    this.shot(tl, { px: 0.45, py: 1.5, pz: 0.75, lx: -1.85, ly: 1.12, lz: -2.95, fov: 38, w: 2.5 }, 5.2, 4.6);
    this.shot(tl, { px: -2.3, py: 1.36, pz: -1.2, lx: -1.27, ly: 1.27, lz: -2.88, fov: 37, w: 0.98 }, 9.75, 1.85);
    this.shot(tl, { px: -2.12, py: 1.37, pz: -1.32, w: 0.92 }, 11.6, 3.5, 'none');
    this.shot(tl, { px: -0.75, py: 1.3, pz: -0.35, lx: -1.75, ly: 1.02, lz: -2.88, fov: 37, w: 1.7 }, 15.1, 2.4);
    this.shot(tl, { px: 0.3, py: 1.62, pz: 1.35, lx: 0.1, ly: 1.5, lz: -4.2, fov: 40, w: 5.0 }, 18.1, 3.2);
    this.shot(tl, SCREEN_SHOT, 21.3, 2.9);

    // Shoaib looks round, turns and walks over
    this.look(tl, S, hx, 1.55, hz, 2.0, 0.9); this.face(tl, S, { relaxed: 0.8 }, 2.4);
    const yawTo = Math.atan2(kx - HIM.start[0], kz - HIM.start[1]);
    this.turn(tl, S, ...HIM.start, yawTo, 2.5, 1.2, 3);
    const end = this.walk(tl, S, HIM.start, HIM.kneel, 3.75, { steps: 6, dt: 0.58, endYaw: PI / 2 }); // ~7.2

    // Zahra notices him and turns
    this.look(tl, Z, -2.9, 1.62, -2.85, 5.3, 0.8); this.face(tl, Z, { relaxed: 0.8 }, 5.6);
    this.turn(tl, Z, hx, hz, PI * 1.5, 5.8, 1.6, 4);
    this.look(tl, Z, kx, 1.66, kz, 6.8, 0.6); this.look(tl, S, hx, 1.53, hz, 6.6, 0.6);

    // a breath, then down on one knee
    tl.to(S.s, { bend: 0.05, duration: 0.5, ease: 'sine.inOut' }, end + 0.3);
    const k = end + 1.0, R = S.scale, thigh = S.rest.leftLowerLeg.length() * R, shin = S.rest.leftFoot.length() * R, hip0 = S.hipRest.y * R;
    const drop = -(hip0 + S.rest.leftUpperLeg.y * R - thigh - 0.062);
    this.step(tl, S, 'footL', { x: kx + 0.41, z: kz - GAP, yaw: PI / 2 }, k, 0.75, 0.06);
    tl.to(S.s.footL, { ky: 0.9, duration: 1.2 }, k + 0.4)
      .to(S.s.footR, { ky: -0.75, duration: 1.1, ease: 'sine.inOut' }, k + 0.6)
      .to(S.s.footR, { pitch: 1.18, duration: 1.2, ease: 'sine.inOut' }, k + 0.35)
      .to(S.s.footR, { x: kx - shin * 0.99, z: kz + GAP, duration: 0.9, ease: 'sine.inOut' }, k + 0.7)
      .to(S.s, { hipZ: 0.1, duration: 0.7, ease: 'sine.inOut' }, k + 0.1).to(S.s, { hipZ: 0.015, duration: 0.95, ease: 'sine.inOut' }, k + 0.85)
      .to(S.s, { hip: drop, duration: 1.55, ease: 'sine.inOut' }, k + 0.3)
      .to(S.s, { lean: 0.26, bend: 0.1, duration: 0.8, ease: 'sine.inOut' }, k + 0.2).to(S.s, { lean: 0.02, bend: 0.03, duration: 0.9, ease: 'sine.inOut' }, k + 1.05)
      .to(S.s, { openL: 0.2, duration: 0.6 }, k + 0.4).to(S.s, { openL: 0, duration: 0.7 }, k + 1.2);
    this.look(tl, S, hx, 1.5, hz, k + 0.2, 0.6);
    this.look(tl, Z, kx + 0.05, 1.12, kz, k + 0.7, 1.0);

    // the ring
    const r = k + 1.45, kneelY = 1 + drop;
    const chest = 1.27 + drop * 0.98; // his chest height once kneeling
    this.hand(tl, S, 'handR', { w: 1, x: -0.2, y: kneelY + 0.05, z: 0.1, fx: 0.1, fy: -0.8, fz: 0.5, px: 1, py: 0, pz: 0, curl: 0.7 }, r - 0.3, 0.55);
    tl.to(ring.s, { show: 1, duration: 0.25 }, r + 0.12);
    this.hand(tl, S, 'handR', { x: -0.045, y: chest, z: 0.41, fx: 0.18, fy: 0.12, fz: 1, px: 0, py: 1, pz: -0.05, ex: -0.8, ey: -1, ez: -0.2, curl: 0.22 }, r + 0.25, 0.95);
    this.hand(tl, S, 'handL', { w: 1, x: 0.075, y: chest + 0.03, z: 0.4, fx: -0.62, fy: 0.12, fz: 0.75, px: -0.55, py: 0.7, pz: 0, ex: 0.8, ey: -1, ez: -0.2, curl: 0.35 }, r + 0.5, 0.95);
    tl.to(ring.s, { open: 1, duration: 0.75, ease: 'back.out(1.5)' }, r + 1.45);
    this.hand(tl, S, 'handL', { x: 0.068, y: chest - 0.035, z: 0.385 }, r + 1.55, 0.8);
    this.face(tl, S, { relaxed: 1 }, r + 0.6);

    // Zahra's reaction: a gasp, both hands to her mouth, then to her heart
    const z = r + 0.55, zs = Z.height / 1.7;
    this.face(tl, Z, { Surprised: 0.75, aa: 0.15 }, z, 0.3);
    tl.to(Z.s, { bend: -0.09, duration: 0.4, ease: 'power2.out' }, z).to(Z.s, { bend: 0.09, duration: 1.1, ease: 'sine.inOut' }, z + 0.8);
    this.hand(tl, Z, 'handL', { x: 0.035, y: 1.262 * zs, z: 0.165, fx: -0.42, fy: 0.9, fz: 0.02, px: -0.15, py: 0, pz: -1, ex: 0.75, ey: -1, ez: 0.1, curl: 0.18 }, z + 0.1, 0.65);
    this.hand(tl, Z, 'handR', { x: -0.035, y: 1.275 * zs, z: 0.182, fx: 0.42, fy: 0.9, fz: 0.02, px: 0.15, py: 0, pz: -1, ex: -0.75, ey: -1, ez: 0.1, curl: 0.18 }, z + 0.18, 0.65);
    this.look(tl, Z, kx + 0.42, 0.86, kz, z + 1.1, 0.5); this.look(tl, Z, kx, 1.12, kz, z + 2.5, 0.7);
    this.face(tl, Z, { relaxed: 0.55, sad: 0.35, Surprised: 0.1 }, z + 1.4, 0.8);
    tl.to(Z.s, { tilt: 0.12, duration: 1 }, z + 2.2);
    const c = z + 3.4;
    this.hand(tl, Z, 'handL', { x: 0.02, y: 1.13 * zs, z: 0.175, fx: -0.72, fy: 0.62, fz: 0, px: 0, py: 0, pz: -1, curl: 0.25 }, c, 1.0);
    this.hand(tl, Z, 'handR', { x: -0.02, y: 1.15 * zs, z: 0.2, fx: 0.72, fy: 0.62, fz: 0, px: 0, py: 0, pz: -1, curl: 0.25 }, c + 0.06, 1.0);
    this.face(tl, Z, { relaxed: 1, happy: 0.1 }, c + 0.3, 0.9);
    tl.to(this.lights.romance, { intensity: 2.2, duration: 3 }, r + 1);

    // the question lights up
    tl.add(this.screen.reveal(), 19.4);
    tl.add(() => onAsk?.(), 20.6);
    tl.add(() => { this.phase = 'asking'; onScreen?.(); }, 24.0);
    return tl;
  }

  // They react a little whenever NO is pressed.
  nudge(n) {
    if (this.phase !== 'asking' && this.phase !== 'playing') return;
    if (this.main.time() < 20) return;
    const S = this.shoaib, tl = gsap.timeline();
    this.face(tl, S, n >= 5 ? { happy: 0.6 } : { sad: 0.75, relaxed: 0.2 }, 0, 0.3); tl.to(S.s, { tilt: n % 2 ? 0.2 : -0.2, duration: 0.5, ease: 'back.out(2)' }, 0);
    this.face(tl, S, { relaxed: 1 }, 2.2, 0.8); tl.to(S.s, { tilt: 0, duration: 0.8 }, 2.2);
    this.nudging?.kill(); this.nudging = tl;
  }

  /* ---------- she said yes ---------- */
  celebrate({ confetti, cinematic, onDone }) {
    this.main?.progress() < 1 && this.main.kill(); this.nudging?.kill(); this.phase = 'yes';
    const { shoaib: S, zahra: Z, ring } = this, tl = (this.party = gsap.timeline());
    const [kx, kz] = HIM.kneel, [hx, hz] = HER.spot;
    this.tr = {};
    confetti.burst(); tl.add(() => confetti.burst(), 1.1); tl.add(() => confetti.burst(), 3.4); tl.add(() => confetti.burst(), 7.6);
    tl.to(this.lights.romance, { intensity: 7, duration: 0.8 }, 0).to(this.lights.romance, { intensity: 4, duration: 3 }, 1.5);
    tl.to(this.lights.key, { intensity: 1.5, duration: 2 }, 0).to(this.lights.hemi, { intensity: 0.66, duration: 2 }, 0);
    if (cinematic) {
      // stay on the screen for the words, then step back to see them together
      this.shot(tl, { ...SCREEN_SHOT, pz: 0.6 }, 0.2, 5.6);
      this.shot(tl, { px: -0.1, py: 1.62, pz: 1.75, lx: 0.32, ly: 1.42, lz: -4.1, fov: 40, w: 5.0 }, 6.1, 3.6);
      this.shot(tl, { px: 0.25, py: 1.6, pz: 1.45 }, 9.9, 9);
    }
    // she laughs, he closes the box and stands up
    this.face(tl, Z, { happy: 0.9 }, 0, 0.4); this.face(tl, S, { happy: 0.8, aa: 0.1 }, 0.2, 0.4);
    tl.to(Z.s, { tilt: 0, bend: 0.02, duration: 0.6 }, 0);
    tl.to(Z.s, { hop: 0.05, duration: 0.17, ease: 'power2.out', repeat: 5, yoyo: true }, 0.35);
    for (const f of ['footL', 'footR']) tl.to(Z.s[f], { lift: 0.05, pitch: 0.3, duration: 0.17, ease: 'power2.out', repeat: 5, yoyo: true }, 0.35);
    tl.to(ring.s, { open: 0, duration: 0.4 }, 0.3);
    this.hand(tl, S, 'handL', { w: 0 }, 0.5, 0.8);
    this.hand(tl, S, 'handR', { x: -0.21, y: 0.62, z: 0.08, fx: 0, fy: -1, fz: 0.2, px: 1, py: 0, pz: 0, curl: 0.6 }, 0.6, 0.7);
    tl.to(ring.s, { show: 0, duration: 0.22 }, 1.12); this.hand(tl, S, 'handR', { w: 0, curl: 0.42 }, 1.35, 0.6); tl.to(S.s.handL, { curl: 0.42, duration: 0.4 }, 0.8);
    const u = 0.8;
    tl.to(S.s, { lean: 0.3, duration: 0.6, ease: 'sine.inOut' }, u).to(S.s, { lean: 0, bend: 0, tilt: 0, duration: 0.8, ease: 'sine.inOut' }, u + 0.65)
      .to(S.s, { hipZ: 0.2, duration: 0.6, ease: 'sine.inOut' }, u).to(S.s, { hipZ: 0, duration: 0.9, ease: 'sine.inOut' }, u + 0.6)
      .to(S.s, { hip: 0, duration: 1.3, ease: 'sine.inOut' }, u + 0.15)
      .to([S.s.footL, S.s.footR], { ky: 0, duration: 1.2 }, u);
    // rises through his front foot, stepping closer to her
    const nx = hx - 0.53;
    tl.to(S.s, { x: nx, duration: 1.25, ease: 'sine.inOut' }, u + 0.6);
    tl.to(S.s.footR, { pitch: 0.5, duration: 0.6, ease: 'sine.inOut' }, u + 0.35);
    this.step(tl, S, 'footR', side(nx, kz, PI / 2, -1), u + 0.75, 0.8, 0.1);
    this.step(tl, S, 'footL', side(nx, kz, PI / 2, 1), u + 1.5, 0.45, 0.04);
    this.look(tl, S, hx, 1.5, hz, 1.4, 0.8); this.look(tl, Z, nx, 1.62, kz, 1.2, 1.2);

    // hands find each other
    const q = 2.9, y = 1.06, mid = (hx - nx) / 2;
    const him = { w: 1, y, z: mid - 0.035, fy: 0.12, fz: 1, py: 0.9, pz: 0, ey: -1, ez: -0.6, curl: 0.45 };
    const her = { w: 1, y: y + 0.035, z: mid - 0.03, fy: 0.05, fz: 1, py: -0.9, pz: 0, ey: -1, ez: -0.6, curl: 0.45 };
    this.hand(tl, S, 'handL', { ...him, x: 0.15, fx: -0.1, px: -0.4, ex: 1 }, q, 1.0); this.hand(tl, S, 'handR', { ...him, x: -0.15, fx: 0.1, px: 0.4, ex: -1 }, q, 1.0);
    this.hand(tl, Z, 'handL', { ...her, x: 0.15, fx: -0.1, px: -0.3, ex: 1 }, q - 0.1, 1.0); this.hand(tl, Z, 'handR', { ...her, x: -0.15, fx: 0.1, px: 0.3, ex: -1 }, q - 0.1, 1.0);
    this.face(tl, S, { relaxed: 1, happy: 0.15 }, q + 0.6, 0.8); this.face(tl, Z, { relaxed: 1, happy: 0.2 }, q + 0.9, 0.8);
    // foreheads lean together, and they sway
    tl.to(S.s, { lean: 0.09, bend: 0.11, tilt: 0.1, duration: 1.5, ease: 'sine.inOut' }, q + 1).to(Z.s, { lean: 0.05, bend: -0.02, tilt: 0.1, duration: 1.5, ease: 'sine.inOut' }, q + 1.1);
    const swayS = gsap.to([S.s], { hipX: 0.022, duration: 1.7, ease: 'sine.inOut', repeat: -1, yoyo: true, paused: true }), swayZ = gsap.to([Z.s], { hipX: -0.022, duration: 1.7, ease: 'sine.inOut', repeat: -1, yoyo: true, paused: true });
    tl.add(() => { swayS.play(); swayZ.play(); }, q + 2.4);
    tl.add(() => onDone?.(), cinematic ? 9.6 : 5);
    return tl;
  }
}

/* ---------- hearts everywhere ---------- */
function heartGeometry(depth) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.9); s.bezierCurveTo(-1.5, 0.1, -0.85, 1.1, 0, 0.35); s.bezierCurveTo(0.85, 1.1, 1.5, 0.1, 0, -0.9);
  const g = depth ? new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.2, bevelSegments: 3, curveSegments: 10 }) : new THREE.ShapeGeometry(s, 6);
  g.center(); return g;
}

export class Hearts {
  constructor(scene, lite) {
    this.scene = scene; this.o = new THREE.Object3D(); this.cursor = 0;
    const N = (this.N = lite ? 170 : 340), M = (this.M = lite ? 18 : 34);
    const cols = ['#c33a5e', '#e8899d', '#7a1f38', '#f6c9cf', '#ffffff', '#d9a35f'].map((c) => new THREE.Color(c));
    this.conf = new THREE.InstancedMesh(heartGeometry(0), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5, emissive: '#331018', emissiveIntensity: 0.25 }), N);
    this.float = new THREE.InstancedMesh(heartGeometry(0.4), new THREE.MeshStandardMaterial({ roughness: 0.28, emissive: '#7a1230', emissiveIntensity: 0.35, envMapIntensity: 1.6 }), M);
    this.p = []; this.f = [];
    for (let i = 0; i < N; i++) { this.conf.setColorAt(i, cols[i % cols.length]); this.p.push({ on: false, x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, r: Math.random() * 6, rv: 0, a: Math.random() * 6, s: 0.022 + Math.random() * 0.022 }); }
    for (let i = 0; i < M; i++) { this.float.setColorAt(i, cols[i % 4]); this.f.push({ x: -3.4 + Math.random() * 7, z: -4.4 + Math.random() * 3.4, y: -Math.random() * 4.5, v: 0.32 + Math.random() * 0.34, p: Math.random() * 6, s: 0.035 + Math.random() * 0.06 }); }
    for (const m of [this.conf, this.float]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
    this.on = false;
  }
  reset() { this.on = false; this.conf.visible = this.float.visible = false; for (const p of this.p) p.on = false; this.f.forEach((f) => { f.y = -Math.random() * 4.5; }); }
  burst() {
    this.on = true; this.conf.visible = this.float.visible = true;
    const n = Math.floor(this.N / 3);
    for (let i = 0; i < n; i++) {
      const p = this.p[this.cursor++ % this.N], left = i % 2;
      p.on = true; p.x = left ? -2.9 : 3.3; p.y = 0.5 + Math.random() * 0.3; p.z = -3.9 + Math.random() * 1.2;
      p.vx = (left ? 1 : -1) * (0.4 + Math.random() * 3.0); p.vy = 4.4 + Math.random() * 3.0; p.vz = -0.4 + Math.random() * 1.8; p.rv = 2 + Math.random() * 7;
    }
  }
  update(dt, t) {
    if (!this.on) return; const o = this.o;
    this.p.forEach((p, i) => {
      if (p.on) {
        p.vy -= 5.2 * dt; const drag = Math.exp(-dt * 1.25); p.vx *= drag; p.vz *= drag; if (p.vy < -0.75) p.vy = -0.75;
        p.x += (p.vx + Math.sin(t * 2.4 + p.a) * 0.22) * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y > 4.2) { p.y = 4.2; p.vy *= -0.1; }
        if (p.z < -4.8) p.z = -4.8;
        if (p.y < 0.012) { p.y = 0.012; p.vx = p.vy = p.vz = 0; p.rv = 0; o.rotation.set(-PI / 2, 0, p.r); } else { p.r += p.rv * dt; o.rotation.set(p.r, p.r * 0.7, p.a); }
      }
      o.position.set(p.x, p.on ? p.y + (p.y < 0.02 ? (i % 9) * 0.0008 : 0) : -9, p.z); o.scale.setScalar(p.s); o.updateMatrix(); this.conf.setMatrixAt(i, o.matrix);
    });
    this.f.forEach((f, i) => {
      f.y += f.v * dt; if (f.y > 4.5) f.y = -0.3;
      const k = THREE.MathUtils.smoothstep(f.y, 0, 0.7) * (1 - THREE.MathUtils.smoothstep(f.y, 3.6, 4.3));
      o.position.set(f.x + Math.sin(t * 0.7 + f.p) * 0.16, f.y, f.z); o.rotation.set(0, Math.sin(t * 0.9 + f.p) * 0.7, Math.sin(t * 1.1 + f.p) * 0.16); o.scale.setScalar(f.s * k + 1e-4); o.updateMatrix(); this.float.setMatrixAt(i, o.matrix);
    });
    this.conf.instanceMatrix.needsUpdate = this.float.instanceMatrix.needsUpdate = true;
  }
}
