// What the framed display shows, and how its YES and NO buttons behave.
// It is drawn live onto a texture, so it is a real screen inside the 3D room.
import * as THREE from 'three';
import gsap from 'gsap';
import { TEXT } from './config.js';
import { SCREEN } from './museum.js';

const W = 1600, H = 1000;
const INK = '#2e2224', ROSE = '#c33a5e', ROSE_D = '#8f2442', WINE = '#7a1f38', CREAM = '#f8f1e4';
const SERIF = '"Instrument Serif", Georgia, "Times New Roman", serif';
const SANS = '"Figtree", system-ui, sans-serif';
const EMOJI = ', "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';
// size of the YES and NO buttons after 0..5 clicks on NO
const YES = [[400, 150], [490, 158], [610, 168], [740, 180], [870, 194], [980, 206]];
const NO = [[310, 132], [286, 126], [266, 120], [250, 116], [238, 112], [230, 110]];

export function heartPath(g, x, y, s) {
  g.beginPath(); g.moveTo(x, y + s * 0.9);
  g.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.85, y - s * 1.1, x, y - s * 0.35);
  g.bezierCurveTo(x + s * 0.85, y - s * 1.1, x + s * 1.5, y - s * 0.1, x, y + s * 0.9); g.closePath();
}

export class ProposalScreen {
  constructor(scene, { onYes, onNo }) {
    this.onYes = onYes; this.onNo = onNo;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    this.g = c.getContext('2d');
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    this.mesh.position.set(SCREEN.x, SCREEN.y, SCREEN.z); this.mesh.userData.kind = 'screen'; scene.add(this.mesh);
    this.hearts = Array.from({ length: 22 }, (_, i) => ({ x: (i * 0.618) % 1, y: (i * 0.377) % 1, s: 9 + ((i * 7) % 17), v: 0.03 + ((i * 3) % 7) * 0.006, p: i }));
    this.t = 0; this.last = 0; this.hover = null; this.focus = null;
    this.reset();
  }

  reset() {
    gsap.killTweensOf([this.u, this.u?.yes, this.u?.no].filter(Boolean));
    this.clicks = 0; this.live = false; this.answered = false;
    this.u = {
      title: 1, ask: 0, final: 0, msg: 0, msgY: 0, cat: 0, qPop: 0, f1: 0, f2: 0, f3: 0,
      yes: { w: YES[0][0], h: YES[0][1], s: 1, press: 0, r: 0 },
      no: { w: NO[0][0], h: NO[0][1], s: 1, press: 0, r: 0, dx: 0, dy: 0, a: 1 },
    };
    this.mood = 'hope'; this.message = '';
    this.dirty = true;
  }

  reveal() { // timeline that fades the question in
    const u = this.u;
    return gsap.timeline()
      .to(u, { title: 0, duration: 0.7, ease: 'power1.in' })
      .to(u, { ask: 1, duration: 0.9, ease: 'power2.out' })
      .fromTo(u, { qPop: 0 }, { qPop: 1, duration: 1.1, ease: 'power3.out' }, '<')
      .add(() => { this.live = true; }, '<0.5');
  }

  /* ---------- interaction ---------- */
  rects() {
    const { yes, no } = this.u, gap = 46, tot = yes.w + gap + no.w, x = W / 2 - tot / 2, y = 800;
    return { yes: { x: x + yes.w / 2, y, w: yes.w, h: yes.h }, no: { x: x + yes.w + gap + no.w / 2 + no.dx, y: y + no.dy, w: no.w, h: no.h } };
  }
  hit(uv) {
    if (!this.live || this.answered || !uv) return null;
    const px = uv.x * W, py = (1 - uv.y) * H, r = this.rects();
    for (const k of ['no', 'yes']) { const b = r[k], pad = 22; if (Math.abs(px - b.x) < b.w / 2 + pad && Math.abs(py - b.y) < b.h / 2 + pad) return k; }
    return null;
  }
  press(k) { if (k === 'yes') this.clickYes(); else if (k === 'no') this.clickNo(); }

  clickNo() {
    if (!this.live || this.answered) return;
    const i = Math.min(this.clicks, TEXT.noMessages.length - 1), u = this.u, { yes, no } = u;
    this.clicks++;
    const n = Math.min(this.clicks, YES.length - 1);
    this.message = TEXT.noMessages[i];
    this.mood = ['plead', 'cry', 'plead', 'plead', 'wink'][i];
    gsap.killTweensOf([no, yes]); no.press = 0;
    gsap.fromTo(u, { msg: 0, msgY: 34 }, { msg: 1, msgY: 0, duration: 0.55, ease: 'back.out(2)' });
    gsap.fromTo(u, { cat: 1 }, { cat: 0, duration: 0.9, ease: 'elastic.out(1,.35)' });
    gsap.to(yes, { w: YES[n][0], h: YES[n][1], r: 0, duration: 0.7, ease: 'elastic.out(1,.6)' });
    gsap.to(no, { w: NO[n][0], h: NO[n][1], a: 1, duration: 0.4 });
    // each NO gets its own little performance
    const tl = gsap.timeline();
    [
      () => tl.to(no, { keyframes: { dx: [0, -22, 20, -14, 10, 0] }, duration: 0.5 }), // shakes its head
      () => tl.to(no, { dy: -120, r: -0.25, duration: 0.24, ease: 'power2.out' }).to(no, { dy: 0, r: 0, duration: 0.6, ease: 'bounce.out' }), // jumps
      () => tl.to(no, { r: Math.PI * 2, s: 0.75, duration: 0.6, ease: 'power2.inOut' }).set(no, { r: 0 }).to(no, { s: 1, duration: 0.3, ease: 'back.out(3)' }), // spins
      () => tl.to(no, { dx: 90, a: 0.15, duration: 0.25 }).to(no, { dx: 0, a: 1, duration: 0.6, ease: 'power3.out' }), // hides
      () => tl.to(no, { s: 0.45, duration: 0.18 }).to(no, { s: 1, duration: 0.7, ease: 'elastic.out(1,.3)' }), // shrinks
    ][Math.min(i, 4)]();
    gsap.fromTo(yes, { s: 1.05 }, { s: 1, duration: 0.8, ease: 'elastic.out(1,.4)' });
    this.onNo?.(this.clicks, this.message);
  }

  clickYes() {
    if (!this.live || this.answered) return;
    this.answered = true; this.live = false; this.hover = null; this.mood = 'joy';
    const u = this.u;
    gsap.killTweensOf([u, u.yes, u.no]);
    gsap.timeline()
      .to(u.yes, { s: 0.92, press: 1, duration: 0.1 }).to(u.yes, { s: 1.12, press: 0, duration: 0.35, ease: 'back.out(3)' })
      .to(u, { ask: 0, msg: 0, duration: 0.5 }, '>-0.05')
      .to(u, { final: 1, duration: 0.6 })
      .to(u, { f1: 1, duration: 1.3, ease: 'power3.out' }, '<0.15')
      .to(u, { f2: 1, duration: 1.1, ease: 'power3.out' }, '<0.9')
      .to(u, { f3: 1, duration: 1.1, ease: 'power3.out' }, '<0.7');
    this.onYes?.();
  }

  /* ---------- drawing ---------- */
  text(str, x, y, size, { font = SERIF, color = INK, max = W - 140, style = '' } = {}) {
    const g = this.g; let s = size;
    do { g.font = `${style} ${s}px ${font}${EMOJI}`; if (g.measureText(str).width <= max) break; s -= 2; } while (s > 20);
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(str, x, y);
  }

  button(b, st, label, primary, key) {
    const g = this.g, hov = this.hover === key, drop = primary ? 10 : 6, off = st.press * drop;
    g.save(); g.translate(b.x, b.y + off); g.rotate(st.r); const s = st.s * (hov ? 1.025 : 1); g.scale(s, s); g.globalAlpha *= st.a ?? 1;
    const rr = (x, y, w, h) => { g.beginPath(); g.roundRect(x, y, w, h, h / 2); };
    g.save(); g.shadowColor = primary ? 'rgba(140,30,64,.35)' : 'rgba(80,60,50,.18)'; g.shadowBlur = 34; g.shadowOffsetY = 16;
    rr(-b.w / 2, -b.h / 2 + drop - off, b.w, b.h); g.fillStyle = primary ? ROSE_D : '#d9cdbd'; g.fill(); g.restore();
    rr(-b.w / 2, -b.h / 2, b.w, b.h); g.fillStyle = primary ? (hov ? '#cf4569' : ROSE) : (hov ? '#ffffff' : '#fdfaf4'); g.fill();
    if (this.focus === key) { rr(-b.w / 2 - 12, -b.h / 2 - 12, b.w + 24, b.h + 24 + drop); g.lineWidth = 6; g.strokeStyle = INK; g.stroke(); }
    g.fillStyle = primary ? '#fff' : INK; g.font = `600 ${Math.round(b.h * (primary ? 0.44 : 0.4))}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 0, 3);
    g.restore();
  }

  // An original little white cat holding a heart.
  cat(cx, cy, s, mood) {
    const g = this.g, t = this.t, u = this.u, LINE = '#5b3a3c';
    const joy = mood === 'joy', bounce = joy ? Math.abs(Math.sin(t * 5)) * 22 : Math.sin(t * 2) * 3;
    g.save(); g.translate(cx, cy - bounce); g.scale(s, s);
    g.rotate(Math.sin(t * 1.4) * 0.025 + u.cat * 0.22);
    const sq = 1 + Math.sin(t * 2) * 0.012; g.scale(2 - sq, sq);
    g.lineJoin = g.lineCap = 'round'; g.lineWidth = 6; g.strokeStyle = LINE; g.fillStyle = '#fffdfa';
    const fs = () => { g.fill(); g.stroke(); };
    const wag = Math.sin(t * (joy ? 9 : 2.6)) * 16;
    g.beginPath(); g.moveTo(58, 128); g.bezierCurveTo(120, 132, 132 + wag, 88, 108 + wag, 58); g.lineWidth = 27; g.stroke(); g.strokeStyle = '#fffdfa'; g.lineWidth = 16; g.stroke(); g.strokeStyle = LINE; g.lineWidth = 6;
    g.beginPath(); g.moveTo(-52, 60); g.bezierCurveTo(-80, 100, -76, 146, -46, 148); g.lineTo(46, 148); g.bezierCurveTo(76, 146, 80, 100, 52, 60); g.closePath(); fs();
    for (const k of [-1, 1]) { g.beginPath(); g.ellipse(k * 32, 145, 21, 13, 0, 0, 7); fs(); }
    const tw = Math.pow(Math.max(0, Math.sin(t * 0.9)), 24) * 0.22;
    for (const k of [-1, 1]) {
      g.save(); g.scale(k, 1); g.translate(62, -62); g.rotate(k > 0 ? tw : 0);
      g.beginPath(); g.moveTo(-38, 4); g.quadraticCurveTo(4, -66, 20, -62); g.quadraticCurveTo(38, -50, 30, 26); g.closePath(); fs();
      g.beginPath(); g.moveTo(-14, -4); g.quadraticCurveTo(8, -42, 14, -40); g.quadraticCurveTo(24, -30, 19, 8); g.closePath(); g.fillStyle = '#f4b6bf'; g.fill(); g.fillStyle = '#fffdfa'; g.restore();
    }
    g.beginPath(); g.ellipse(0, -14, 104, 84, 0, 0, 7); fs();
    g.beginPath(); g.ellipse(0, -26, 88, 62, 0, 0, 7); g.fillStyle = '#fffdfa'; g.fill();
    g.fillStyle = 'rgba(240,140,158,.55)'; for (const k of [-1, 1]) { g.beginPath(); g.ellipse(k * 66, 14, 17, 10, 0, 0, 7); g.fill(); }
    // eyes
    const blink = !joy && t % 3.7 < 0.13;
    for (const k of [-1, 1]) {
      const x = k * 40, y = -10; g.lineWidth = 7;
      if (joy || blink || (mood === 'wink' && k > 0)) { g.beginPath(); if (blink && !joy) { g.moveTo(x - 13, y); g.lineTo(x + 13, y); } else g.arc(x, y + 8, 14, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); continue; }
      const big = mood === 'plead' || mood === 'cry';
      g.beginPath(); g.ellipse(x, y, big ? 17 : 12, big ? 20 : 15, 0, 0, 7); g.fillStyle = '#3a2426'; g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 5, y - 7, big ? 7 : 5, 0, 7); g.fill(); g.beginPath(); g.arc(x - 5, y + 7, big ? 4 : 2.5, 0, 7); g.fill();
      if (big) { g.beginPath(); g.moveTo(x - k * 15 - 10, y - 32 - k * 0); g.lineTo(x - k * 15 + 10, y - 32); g.save(); g.translate(x, y - 34); g.rotate(-k * -0.35); g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.lineWidth = 5; g.stroke(); g.restore(); }
      if (mood === 'cry') { const q = (t * 0.8 + (k > 0 ? 0.5 : 0)) % 1; g.globalAlpha = 1 - q; g.fillStyle = '#8fc7ea'; g.beginPath(); g.ellipse(x + k * 6, y + 26 + q * 40, 6, 9, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
    }
    // nose, mouth, whiskers
    g.fillStyle = '#e98a9b'; g.beginPath(); g.ellipse(0, 9, 7, 5, 0, 0, 7); g.fill(); g.lineWidth = 5;
    g.beginPath();
    if (joy) { g.moveTo(-15, 20); g.quadraticCurveTo(0, 48, 15, 20); g.closePath(); g.fillStyle = '#d6607a'; g.fill(); g.stroke(); }
    else if (mood === 'cry' || mood === 'plead') { g.arc(0, 32, 9, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
    else { g.arc(-9, 17, 9, 0.1, Math.PI * 0.95); g.moveTo(18, 18); g.arc(9, 17, 9, 0.05, Math.PI * 0.9); g.stroke(); }
    g.lineWidth = 4; for (const k of [-1, 1]) for (const d of [-7, 9]) { g.beginPath(); g.moveTo(k * 88, 12 + d * 0.6); g.lineTo(k * 122, 8 + d * 1.6); g.stroke(); }
    // the heart in its paws
    const beat = 1 + Math.pow(Math.max(0, Math.sin(t * 4.2)), 6) * 0.14;
    g.lineWidth = 6; heartPath(g, 0, 98, 25 * beat); g.fillStyle = '#d63d63'; fs(); g.fillStyle = '#fffdfa';
    for (const k of [-1, 1]) { g.beginPath(); g.ellipse(k * 32, 101, 17, 13, k * 0.4, 0, 7); fs(); }
    g.restore();
  }

  draw() {
    const g = this.g, u = this.u, t = this.t;
    g.globalAlpha = 1; g.fillStyle = CREAM; g.fillRect(0, 0, W, H);
    const q = g.createRadialGradient(W / 2, 330, 60, W / 2, 420, 950); q.addColorStop(0, '#fffaf1'); q.addColorStop(0.55, 'rgba(250,240,226,.6)'); q.addColorStop(1, 'rgba(240,214,204,.75)');
    g.fillStyle = q; g.fillRect(0, 0, W, H);
    const showHearts = Math.max(u.ask * 0.35, u.final);
    if (showHearts > 0) for (const h of this.hearts) {
      const y = 1.1 - ((h.y + t * h.v * (1 + u.final)) % 1.2); g.globalAlpha = showHearts * 0.32 * Math.min(1, (1.1 - y) * 5) * Math.min(1, Math.max(0, y + 0.05) * 5);
      heartPath(g, h.x * W + Math.sin(t * 0.8 + h.p) * 22, y * H, h.s * (1 + u.final * 0.4)); g.fillStyle = h.p % 3 ? '#e79aab' : '#b8476a'; g.fill();
    }
    if (u.title > 0) {
      g.globalAlpha = u.title;
      this.text('The Museum of Us', W / 2, 460, 170); this.text(TEXT.finalNames, W / 2, 610, 84, { color: WINE, style: 'italic' });
    }
    if (u.ask > 0) {
      g.globalAlpha = u.ask;
      this.cat(W / 2, 246, 1.42, this.mood);
      g.globalAlpha = u.ask * u.qPop; this.text(TEXT.question, W / 2, 540 + (1 - u.qPop) * 40, 112);
      if (u.msg > 0) { g.globalAlpha = u.ask * u.msg; this.text(this.message, W / 2, 648 + u.msgY, 72, { color: WINE }); }
      g.globalAlpha = u.ask; const r = this.rects();
      const pulse = this.live && !this.hover ? 1 + Math.sin(t * 3) * 0.012 : 1; r.yes.w *= pulse; r.yes.h *= pulse;
      this.button(r.yes, u.yes, TEXT.yes, true, 'yes'); this.button(r.no, u.no, TEXT.no, false, 'no');
    }
    if (u.final > 0) {
      g.globalAlpha = u.final; this.cat(W / 2, 270, 1.5, 'joy');
      g.globalAlpha = u.f1; this.text(TEXT.finalTitle, W / 2, 610 + (1 - u.f1) * 44, 148);
      g.globalAlpha = u.f2; this.text(TEXT.finalNames, W / 2, 755 + (1 - u.f2) * 34, 104, { color: WINE, style: 'italic' });
      g.globalAlpha = u.f3; this.text(TEXT.finalLine, W / 2, 868 + (1 - u.f3) * 26, 58, { color: '#5d4a4a' });
    }
    g.globalAlpha = 1; this.tex.needsUpdate = true;
  }

  update(dt, near) {
    this.t += dt; const idle = this.u.title === 1;
    const every = idle ? 1e9 : near ? 1 / 32 : 1 / 14;
    if (this.dirty || this.t - this.last > every) { this.draw(); this.last = this.t; this.dirty = false; }
  }
}
