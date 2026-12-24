import * as THREE from 'three';
import gsap from 'gsap';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource/figtree/latin-400.css';
import '@fontsource/figtree/latin-600.css';
import './style.css';
import { NAMES, TEXT, TELL } from './config.js';
import { createMuseum, SCREEN } from './museum.js';
import { loadCharacters, createRingBox } from './characters.js';
import { ProposalScreen } from './proposal.js';
import { Story, Hearts } from './animations.js';
import { CameraRig } from './camera.js';
import { createMusic } from './audio.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage'), veil = $('veil'), enter = $('enter'), bar = $('bar'), hint = $('hint');
const touch = matchMedia('(pointer: coarse)').matches;
const lite = touch || Math.min(innerWidth, innerHeight) < 600;

function fail(message) { $('status').textContent = message; $('progress').hidden = true; enter.hidden = true; }

async function boot() {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch { fail('This browser could not start 3D graphics. Please try the latest Chrome, Safari or Edge.'); return; }
  let ratio = Math.min(devicePixelRatio || 1, lite ? 1.75 : 2);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  stage.append(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); location.reload(); });

  const manager = new THREE.LoadingManager();
  manager.onProgress = (_, n, total) => { $('progress').firstElementChild.style.transform = `scaleX(${Math.min(1, n / Math.max(total, 14))})`; };
  await Promise.all(['100px "Instrument Serif"', 'italic 100px "Instrument Serif"', '600 60px "Figtree"'].map((f) => document.fonts.load(f).catch(() => {})));

  const museum = await createMuseum(renderer, { manager, lite });
  const { scene } = museum;
  const { shoaib, zahra } = await loadCharacters(scene, manager);
  const ring = createRingBox(scene), rig = new CameraRig(renderer.domElement), hearts = new Hearts(scene, lite);
  let story;
  const screen = new ProposalScreen(scene, {
    onNo: (n) => { story.nudge(n); $('live').textContent = screen.message; },
    onYes: () => {
      $('answers').hidden = true; $('live').textContent = `${TEXT.finalTitle} ${TEXT.finalNames}. ${TEXT.finalLine}`;
      if (rig.mode === 'explore') rig.inspect(screenFocus());
      story.celebrate({ confetti: hearts, cinematic: rig.mode === 'cinematic', onDone: () => { $('replay').hidden = false; $('tell').hidden = false; gsap.fromTo('#tell', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'back.out(2)' }); } });
    },
  });
  story = new Story({ shoaib, zahra, ring, screen, rig, lights: museum.lights });
  museum.pickables.push(screen.mesh);
  const screenFocus = () => ({ target: new THREE.Vector3(SCREEN.x, SCREEN.y, SCREEN.z), normal: new THREE.Vector3(0, 0, 1), size: [SCREEN.w, SCREEN.h] });

  /* ---------- size ---------- */
  const resize = () => { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h); rig.resize(w, h); };
  new ResizeObserver(resize).observe(stage); resize();

  $('tell').textContent = TELL.button;
  $('tell').href = `https://wa.me/${String(TELL.number).replace(/\D/g, '')}?text=${encodeURIComponent(TELL.message)}`;

  /* ---------- modes ---------- */
  const setMode = (m) => {
    for (const b of bar.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === m));
    document.body.dataset.mode = m;
  };
  const showHint = (text, top = false) => { hint.textContent = text; hint.classList.toggle('top', top); gsap.killTweensOf(hint); gsap.fromTo(hint, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.5 }); gsap.to(hint, { autoAlpha: 0, duration: 0.8, delay: 6 }); };
  const begin = () => {
    rig.toCinematic(); setMode('cinematic'); $('replay').hidden = true; $('tell').hidden = true; $('answers').hidden = true;
    gsap.killTweensOf(hint); gsap.set(hint, { autoAlpha: 0 });
    story.play({ onAsk: () => { $('answers').hidden = false; }, onScreen: () => { if (rig.mode === 'cinematic' && screen.clicks === 0 && !screen.answered) showHint('Tap your answer on the screen', true); } });
  };
  // Restarting happens behind a soft fade so nobody jumps across the room.
  const restart = () => gsap.timeline().to('#fade', { autoAlpha: 1, duration: 0.45 }).add(() => { story.reset(); hearts.reset(); begin(); }).to('#fade', { autoAlpha: 0, duration: 0.8 }, '+=0.15');
  const explore = () => {
    if (rig.mode === 'explore') return;
    rig.toExplore(new THREE.Vector3(rig.film.lx, rig.film.ly, rig.film.lz)); setMode('explore');
    showHint(touch ? 'Drag to look around, pinch to zoom, tap the floor to move' : 'Drag to look around, scroll to zoom, click the floor to move');
  };
  bar.addEventListener('click', (e) => { const m = e.target.closest('[data-mode]')?.dataset.mode; if (m === 'explore') explore(); else if (m === 'cinematic') { if (rig.mode !== 'cinematic' || story.phase === 'yes') restart(); } });
  $('replay').addEventListener('click', restart);

  /* ---------- pointing at things ---------- */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = null;
  const people = [[shoaib, NAMES.him], [zahra, NAMES.her]];
  const personHit = () => {
    let best = null;
    for (const [c] of people) { // a simple capsule-like box is plenty for tapping someone
      const s = c.s, b = new THREE.Box3(new THREE.Vector3(s.x - 0.26, 0, s.z - 0.26), new THREE.Vector3(s.x + 0.26, c.height + s.hip, s.z + 0.26)), p = ray.ray.intersectBox(b, new THREE.Vector3());
      if (p) { const d = p.distanceTo(ray.ray.origin); if (!best || d < best.d) best = { d, c }; }
    }
    return best;
  };
  const pick = (e) => {
    const r = renderer.domElement.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, rig.camera); return ray.intersectObjects(museum.pickables, false)[0];
  };
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => { down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; const h = pick(e), k = h?.object === screen.mesh && screen.hit(h.uv); if (k) gsap.to(screen.u[k], { press: 1, duration: 0.08 }); });
  addEventListener('pointerup', () => { for (const k of ['yes', 'no']) if (screen.u[k].press) gsap.to(screen.u[k], { press: 0, duration: 0.2 }); });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return; const h = pick(e); screen.hover = h?.object === screen.mesh ? screen.hit(h.uv) : null;
    el.style.cursor = screen.hover ? 'pointer' : rig.mode === 'explore' ? (h && h.object.userData.kind !== 'floor' ? 'zoom-in' : 'grab') : 'default';
  });
  el.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 9) { down = null; return; } const held = performance.now() - down.t; down = null;
    const h = pick(e), k = h?.object === screen.mesh ? screen.hit(h.uv) : null;
    if (k) { screen.press(k); return; }
    if (rig.mode !== 'explore' || held > 600) return;
    const who = personHit();
    if (who && (!h || who.d < h.distance)) {
      const s = who.c.s, y = (who.c.height + s.hip) * 0.62, t = new THREE.Vector3(s.x, y, s.z), n = rig.camera.position.clone().sub(t).setY(0); if (n.z < 0.6) n.z = 0.6; n.normalize();
      rig.flyTo(t.clone().addScaledVector(n, rig.aspect < 0.8 ? 2.9 : 2.3).setY(1.45), t); return;
    }
    if (!h) return; const u = h.object.userData;
    if (u.kind === 'screen') rig.inspect(screenFocus()); else if (u.kind === 'focus') { rig.inspect(u); showHint(u.title); } else if (u.kind === 'floor') rig.walkTo(h.point);
  });
  // The same two buttons for keyboards and screen readers.
  for (const k of ['yes', 'no']) { const b = $(`a11y-${k}`); b.addEventListener('click', () => screen.press(k)); b.addEventListener('focus', () => { screen.focus = b.matches(':focus-visible') ? k : null; }); b.addEventListener('blur', () => { screen.focus = null; }); }

  /* ---------- name tags ---------- */
  const tags = people.map(([c, name]) => { const d = document.createElement('div'); d.className = 'tag'; d.textContent = name; stage.append(d); return { c, d, a: 0 }; });
  const tv = new THREE.Vector3();
  const placeTags = (dt) => {
    for (const t of tags) {
      t.c.bone('head', tv); tv.y += 0.36; const far = rig.camera.position.distanceTo(tv); tv.project(rig.camera);
      const want = far > 2.9 && far < 9 && tv.z < 1 && Math.abs(tv.x) < 1 && story.phase !== 'waiting' && rig.camera.fov > 29 && !(rig.mode === 'cinematic' && story.main?.time() > 18) ? 1 : 0;
      t.a = THREE.MathUtils.damp(t.a, want, 6, dt); t.d.style.opacity = t.a.toFixed(3);
      t.d.style.transform = `translate(-50%,-100%) translate(${((tv.x + 1) / 2) * stage.clientWidth}px,${((1 - tv.y) / 2) * stage.clientHeight}px)`;
    }
  };

  /* ---------- frame loop, easing quality down on slower phones ---------- */
  const clock = new THREE.Clock(); let time = 0, slow = 0, frames = 0, level = 0;
  const frame = (dt) => {
    time += dt; rig.update(dt); shoaib.update(dt); zahra.update(dt); ring.update(shoaib, dt); hearts.update(dt, time);
    museum.rings.rotation.y = time * 0.15;
    screen.update(dt, rig.camera.position.distanceTo(screen.mesh.position) < 7.5); placeTags(dt);
    renderer.render(scene, rig.camera);
  };
  const loop = () => {
    const raw = clock.getDelta(), dt = Math.min(raw, 0.05); frame(dt);
    if (raw < 0.5 && ++frames > 90) { slow = raw > 1 / 32 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 45 && level < 3) { slow = 0; frames = 0; level++; if (level === 1) museum.reflection.visible = false; else { ratio = Math.max(ratio * 0.8, Math.min(devicePixelRatio || 1, 1) * 0.8); renderer.setPixelRatio(ratio); } } }
  };
  frame(0.016); renderer.compile(scene, rig.camera);
  gsap.ticker.lagSmoothing(200, 33);
  renderer.setAnimationLoop(loop);
  if (import.meta.env.DEV || location.hash === '#test') window.__museum = { renderer, scene, rig, story, screen, shoaib, zahra, hearts, ring, museum, gsap, frame, loop, begin, explore, restart, THREE };

  /* ---------- open the doors ---------- */
  const music = createMusic($('sound'));
  $('progress').hidden = true; $('status').textContent = ''; enter.hidden = false; enter.focus({ preventScroll: true });
  enter.addEventListener('click', () => { music.start(); document.body.classList.add('open'); gsap.to(veil, { autoAlpha: 0, duration: 1.4, ease: 'power2.inOut', onComplete: () => { veil.hidden = true; } }); gsap.fromTo(bar, { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.9, delay: 1.2 }); begin(); }, { once: true });
}
boot().catch((e) => { console.error(e); fail('Something did not load. Please check your connection and refresh the page.'); });
