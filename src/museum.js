// The gallery: architecture, floor, light, frames, bench, plinths and the wall screen.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ARTWORK } from './config.js';

export const ROOM = { x0: -7, x1: 7, z0: -5, z1: 6, h: 4.4 };
export const SCREEN = { x: 1.0, y: 1.95, z: ROOM.z0 + 0.09, w: 3.5, h: 3.5 * 0.625 };

const asset = (p) => `${import.meta.env.BASE_URL}assets/${p}`;

function canvasTexture(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = 8;
  return t;
}

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function floorTexture() {
  return canvasTexture(1024, 1024, (g, w, h) => {
    const n = 2, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 190 + Math.round(rnd() * 9);
      g.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
      g.fillRect(i * s, j * s, s, s);
      g.save(); g.beginPath(); g.rect(i * s, j * s, s, s); g.clip();
      for (let k = 0; k < 26; k++) {
        const x = (i + rnd()) * s, y = (j + rnd()) * s, r = 40 + rnd() * 150;
        const q = g.createRadialGradient(x, y, 0, x, y, r), light = rnd() > 0.5;
        q.addColorStop(0, light ? 'rgba(255,252,246,.10)' : 'rgba(120,112,100,.06)');
        q.addColorStop(1, 'rgba(200,195,185,0)');
        g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.restore();
    }
    g.strokeStyle = 'rgba(120,114,104,.55)'; g.lineWidth = 2.5;
    for (let i = 0; i <= n; i++) {
      g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke();
    }
  }, { repeat: [14 / 2.8, 11 / 2.8] });
}

// Blurred, view-dependent reflection laid over the stone floor.
function polishedReflection(quality) {
  const shader = {
    name: 'PolishedFloor',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
    vertexShader: `
      uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
      void main(){ vUv = textureMatrix * vec4(position,1.); vW = (modelMatrix*vec4(position,1.)).xyz;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 vW;
      void main(){
        vec2 uv = vUv.xy / vUv.w; vec3 c = vec3(0.); float w = 0.;
        for(int i=0;i<12;i++){ float a = float(i)*2.4; float r = sqrt((float(i)+.5)/12.);
          vec2 o = vec2(cos(a),sin(a)*1.7)*r*.0085; float k = 1.-r*.5; c += min(texture2D(tDiffuse,uv+o).rgb,vec3(1.4))*k; w += k; }
        c /= w;
        vec3 v = normalize(cameraPosition - vW);
        float f = .07 + .5*pow(1.-clamp(v.y,0.,1.),3.2);
        gl_FragColor = vec4(c, f);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  };
  const r = new Reflector(new THREE.PlaneGeometry(14, 11), {
    shader, textureWidth: quality, textureHeight: quality, clipBias: 0.002, multisample: 0,
  });
  r.material.transparent = true;
  r.material.depthWrite = false;
  r.rotation.x = -Math.PI / 2;
  r.position.set(0, 0.003, 0.5);
  r.renderOrder = 1;
  return r;
}

const glowTex = () => canvasTexture(256, 512, (g, w, h) => {
  // soft scallop of light falling down a wall
  const im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = y / h, u = (x / w - 0.5) * 2, spread = 0.16 + Math.sqrt(v) * 0.78;
    const e = Math.max(0, 1 - Math.abs(u) / spread), s = e * e * (3 - 2 * e);
    const a = s * Math.min(1, v * 6) * Math.pow(1 - v, 0.9);
    const i = (y * w + x) * 4;
    im.data[i] = 255; im.data[i + 1] = 244; im.data[i + 2] = 226; im.data[i + 3] = a * 255;
  }
  g.putImageData(im, 0, 0);
});

const fadeTex = () => canvasTexture(4, 128, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 0, h);
  q.addColorStop(0, 'rgba(40,36,32,0)'); q.addColorStop(0.65, 'rgba(40,36,32,.10)'); q.addColorStop(1, 'rgba(40,36,32,.42)');
  g.fillStyle = q; g.fillRect(0, 0, w, h);
});

export async function createMuseum(renderer, { manager, lite }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1c1e21');
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.36;
  pm.dispose();

  const { x0, x1, z0, z1, h: H } = ROOM;
  const W = x1 - x0, D = z1 - z0, cz = (z0 + z1) / 2;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
  const blackMetal = std({ color: '#191a1c', roughness: 0.45, metalness: 0.5 });
  const plinthMat = std({ color: '#f3f2ef', roughness: 0.75 });
  const pickables = [];
  const mesh = (geo, mat, x, y, z, { cast = true, receive = true, ry = 0, parent = scene } = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = cast; m.receiveShadow = receive;
    parent.add(m); return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  /* ---------- shell ---------- */
  const floor = mesh(new THREE.PlaneGeometry(W, D), std({ map: floorTexture(), roughness: 0.42 }), 0, 0, cz, { cast: false });
  floor.rotation.x = -Math.PI / 2;
  floor.userData.kind = 'floor';
  pickables.push(floor);
  const reflection = polishedReflection(lite ? 512 : 1024);
  scene.add(reflection);

  const wall = (w, x, z, ry, lift = 0) => mesh(new THREE.PlaneGeometry(w, H), std({ color: '#efeeeb', emissive: '#efeae2', emissiveIntensity: lift }), x, H / 2, z, { cast: false, ry });
  // walls facing away from the window side get a touch of bounced light
  wall(W, 0, z0, 0); wall(W, 0, z1, Math.PI, 0.4); wall(D, x0, cz, Math.PI / 2, 0.1); wall(D, x1, cz, -Math.PI / 2, 0.32);

  // recessed skirting and soft corner shading, which is what sells the scale
  const fade = new THREE.MeshBasicMaterial({ map: fadeTex(), transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false });
  const skirt = std({ color: '#d9d7d2' });
  for (const [w, x, z, ry] of [[W, 0, z0, 0], [W, 0, z1, Math.PI], [D, x0, cz, Math.PI / 2], [D, x1, cz, -Math.PI / 2]]) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    mesh(box(w, 0.1, 0.02), skirt, 0, 0.05, 0.01, { parent: g, cast: false });
    mesh(new THREE.PlaneGeometry(w, 0.5), fade, 0, 0.25, 0.012, { parent: g, cast: false, receive: false });
    const top = mesh(new THREE.PlaneGeometry(w, 0.7), fade, 0, H - 0.35, 0.012, { parent: g, cast: false, receive: false });
    top.scale.y = -1; top.material = fade.clone(); top.material.side = THREE.DoubleSide; top.material.opacity = 0.7;
    const f = mesh(new THREE.PlaneGeometry(w, 0.8), fade, 0, 0.006, 0.4, { parent: g, cast: false, receive: false });
    f.rotation.x = -Math.PI / 2; f.scale.y = -1; f.material = top.material; f.renderOrder = 2;
  }

  /* ---------- ceiling: dark, with grid and track lights as in the reference ---------- */
  const ceil = mesh(new THREE.PlaneGeometry(W, D), std({ color: '#33373c', emissive: '#33373c', emissiveIntensity: 0.35 }), 0, H, cz, { cast: false, receive: false });
  ceil.rotation.x = Math.PI / 2;
  const grid = std({ color: '#16181a', roughness: 0.6 });
  for (let x = x0 + 1.4; x < x1; x += 2.8) mesh(box(0.05, 0.09, D), grid, x, H - 0.05, cz, { cast: false });
  for (let z = z0 + 1.1; z < z1; z += 2.2) mesh(box(W, 0.06, 0.04), grid, 0, H - 0.04, z, { cast: false });
  const lampGeo = new THREE.CylinderGeometry(0.05, 0.065, 0.2, 16);
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff3dd', toneMapped: false });
  const lamp = (x, z, tx, ty, tz) => {
    const g = new THREE.Group(); g.position.set(x, H - 0.24, z); scene.add(g);
    mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16), blackMetal, 0, 0.12, 0, { parent: g, cast: false });
    const head = new THREE.Group(); g.add(head); head.lookAt(new THREE.Vector3(tx, ty, tz));
    const b = mesh(lampGeo, blackMetal, 0, 0, 0, { parent: head, cast: false }); b.rotation.x = -Math.PI / 2;
    const l = mesh(new THREE.CircleGeometry(0.045, 20), bulbMat, 0, 0, 0.102, { parent: head, cast: false }); l.receiveShadow = false;
  };

  /* ---------- light ---------- */
  const hemi = new THREE.HemisphereLight('#ffffff', '#cfc6ba', 0.8);
  scene.add(hemi);
  const key = new THREE.DirectionalLight('#fff1df', 2.0);
  key.position.set(2.6, 7.2, 3.4); key.target.position.set(-0.6, 0, -1.9);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(lite ? 1536 : 2048);
  Object.assign(key.shadow.camera, { left: -7.5, right: 7.5, top: 6.5, bottom: -6.5, near: 0.5, far: 16 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.025; key.shadow.radius = 5;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight('#dfe8ff', 0.4);
  fill.position.set(-5, 4, 5); scene.add(fill);
  const romance = new THREE.PointLight('#ff9fb0', 0, 9, 1.6);
  romance.position.set(-1.6, 2.6, -2.2); scene.add(romance);

  /* ---------- framed artwork ---------- */
  const glow = glowTex();
  const loader = new THREE.TextureLoader(manager);
  const frameMats = [std({ color: '#1d1c1b', roughness: 0.5 }), std({ color: '#a98459', roughness: 0.6 })];
  const matBoard = std({ color: '#fbfaf6' });
  const spots = {
    feature: [-5.0, 1.75, -3.44, 0, 1.75, 1.7], back: [4.75, 1.8, z0 + 0.03, 0, 1.45, 1.3],
    'left-1': [x0 + 0.03, 1.75, -1.2, Math.PI / 2, 1.3, 1.45], 'left-2': [x0 + 0.03, 1.75, 1.3, Math.PI / 2, 1.5, 1.3], 'left-3': [x0 + 0.03, 1.75, 3.8, Math.PI / 2, 1.3, 1.45],
    'right-1': [x1 - 0.03, 1.75, -2.6, -Math.PI / 2, 1.3, 1.45], 'right-2': [x1 - 0.03, 1.75, 0.2, -Math.PI / 2, 1.5, 1.3], 'right-3': [x1 - 0.03, 1.75, 3.0, -Math.PI / 2, 1.3, 1.45],
  };
  const label = (title, parent, x, y) => {
    const t = canvasTexture(512, 160, (g, w, h) => {
      g.fillStyle = '#fbfaf7'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b2826';
      let s = 50; do { g.font = `${s--}px "Instrument Serif", Georgia, serif`; } while (g.measureText(title).width > w - 60);
      g.textBaseline = 'middle'; g.fillText(title, 30, h / 2);
    });
    mesh(box(0.3, 0.094, 0.008), [plinthMat, plinthMat, plinthMat, plinthMat, std({ map: t }), plinthMat], x, y, 0.008, { parent });
  };

  await Promise.all(ARTWORK.map(async (a, i) => {
    const s = spots[a.place]; if (!s) return;
    let tex = null;
    try { tex = await loader.loadAsync(asset(`images/${a.file}`)); } catch { console.warn(`Could not load picture ${a.file}`); }
    let ar = 0.8;
    if (tex) { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; ar = tex.image.width / tex.image.height; }
    let w = s[4], h = w / ar; if (h > s[5]) { h = s[5]; w = h * ar; }
    const g = new THREE.Group(); g.position.set(s[0], s[1], s[2]); g.rotation.y = s[3]; scene.add(g);
    const b = 0.045, m = a.place === 'feature' ? 0.05 : 0.09, d = 0.05, FW = w + 2 * (m + b), FH = h + 2 * (m + b);
    const fm = frameMats[i % 2];
    mesh(box(FW, b, d), fm, 0, FH / 2 - b / 2, d / 2, { parent: g }); mesh(box(FW, b, d), fm, 0, -FH / 2 + b / 2, d / 2, { parent: g });
    mesh(box(b, FH, d), fm, FW / 2 - b / 2, 0, d / 2, { parent: g }); mesh(box(b, FH, d), fm, -FW / 2 + b / 2, 0, d / 2, { parent: g });
    mesh(new THREE.PlaneGeometry(FW - b, FH - b), matBoard, 0, 0, 0.012, { parent: g, cast: false });
    const pic = mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, color: tex ? '#ffffff' : '#d8cfc4', roughness: 0.65 }), 0, 0, 0.018, { parent: g, cast: false });
    const n = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), s[3]);
    pic.userData = { kind: 'focus', title: a.title, target: g.position.clone(), normal: n, size: [FW, FH] };
    pickables.push(pic);
    if (a.place !== 'feature') label(a.title, g, FW / 2 + 0.26, -FH / 2 + 0.05);
    const gl = mesh(new THREE.PlaneGeometry(2.5, 3.5), new THREE.MeshBasicMaterial({ map: glow, transparent: true, opacity: a.place === 'feature' ? 0.2 : 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 0, 0.55, 0.004, { parent: g, cast: false, receive: false });
    gl.renderOrder = -1;
    if (a.place === 'feature') gl.scale.set(1, 0.78, 1);
    const lp = g.position.clone().addScaledVector(n, 1.5); lamp(lp.x, lp.z, g.position.x, 1.5, g.position.z);
  }));

  /* ---------- dark feature wall and its plinth ---------- */
  mesh(box(3.0, 3.1, 0.3), std({ color: '#24262a', roughness: 0.85 }), -5.0, 1.55, -3.6);
  mesh(box(2.94, 0.32, 0.55), plinthMat, -5.0, 0.16, -3.2);
  {
    const g = new THREE.Group(); g.position.set(-5, 0.42, -3.05); g.rotation.x = -0.5; scene.add(g);
    const title = ARTWORK.find((a) => a.place === 'feature')?.title || '';
    const t = canvasTexture(640, 200, (c, w, h) => { c.fillStyle = '#1d1f22'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2ece4'; c.font = '66px "Instrument Serif", Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(title, w / 2, h / 2); });
    mesh(box(0.64, 0.2, 0.02), [blackMetal, blackMetal, blackMetal, blackMetal, std({ map: t, roughness: 0.6 }), blackMetal], 0, 0, 0, { parent: g });
  }

  /* ---------- bench ---------- */
  const bench = new THREE.Group(); bench.position.set(0.95, 0, -1.55); bench.rotation.y = 0.06; scene.add(bench);
  const wood = canvasTexture(1024, 128, (g, w, h) => {
    g.fillStyle = '#b9966c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${rnd() > 0.5 ? '92,62,34' : '226,196,152'},${0.06 + rnd() * 0.13})`; g.lineWidth = 0.6 + rnd() * 2; const y = rnd() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + rnd() * 14 - 7, w * 0.7, y + rnd() * 14 - 7, w, y + rnd() * 8 - 4); g.stroke(); }
  });
  const woodMat = std({ map: wood, roughness: 0.55 });
  for (const z of [-0.155, 0.155]) mesh(box(1.95, 0.065, 0.285), woodMat, 0, 0.445, z, { parent: bench });
  for (const x of [-0.68, 0.68]) mesh(box(0.06, 0.41, 0.46), blackMetal, x, 0.205, 0, { parent: bench });
  mesh(box(1.36, 0.04, 0.05), blackMetal, 0, 0.39, 0, { parent: bench });

  /* ---------- sculpture: two linked rings ---------- */
  mesh(box(0.62, 1.0, 0.62), plinthMat, 5.4, 0.5, -3.3);
  const rings = new THREE.Group(); rings.position.set(5.4, 1.31, -3.3); scene.add(rings);
  const brass = std({ color: '#c9a063', metalness: 1, roughness: 0.26 }), rose = std({ color: '#c98f84', metalness: 1, roughness: 0.3 });
  const tg = new THREE.TorusGeometry(0.2, 0.026, 20, 72);
  mesh(tg, brass, -0.1, 0, 0, { parent: rings }).rotation.set(0, 0.35, 0);
  mesh(tg, rose, 0.1, 0.02, 0, { parent: rings }).rotation.set(0.4, 1.35, 0);

  /* ---------- wall lettering ---------- */
  const lettering = canvasTexture(2048, 512, (g, w, h) => {
    g.fillStyle = '#2b2826'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '260px "Instrument Serif", Georgia, serif'; g.fillText('The Museum of Us', w / 2, h / 2);
  });
  mesh(new THREE.PlaneGeometry(5.6, 1.4), new THREE.MeshStandardMaterial({ map: lettering, transparent: true, roughness: 0.9 }), 0, 2.15, z1 - 0.02, { cast: false, ry: Math.PI });

  /* ---------- the framed digital display ---------- */
  const disp = new THREE.Group(); disp.position.set(SCREEN.x, SCREEN.y, z0); scene.add(disp);
  const bz = 0.07, { w: sw, h: sh } = SCREEN;
  mesh(box(sw + bz * 2, sh + bz * 2, 0.07), blackMetal, 0, 0, 0.04, { parent: disp });
  const lip = std({ color: '#0f1012', roughness: 0.35, metalness: 0.4 });
  mesh(box(sw + bz * 2, bz, 0.035), lip, 0, sh / 2 + bz / 2, 0.09, { parent: disp }); mesh(box(sw + bz * 2, bz, 0.035), lip, 0, -sh / 2 - bz / 2, 0.09, { parent: disp });
  mesh(box(bz, sh, 0.035), lip, sw / 2 + bz / 2, 0, 0.09, { parent: disp }); mesh(box(bz, sh, 0.035), lip, -sw / 2 - bz / 2, 0, 0.09, { parent: disp });
  const screenLight = new THREE.PointLight('#ffeedd', 1.6, 5, 1.8); screenLight.position.set(SCREEN.x, SCREEN.y, z0 + 1.1); scene.add(screenLight);

  return { scene, pickables, reflection, lights: { hemi, key, fill, romance, screenLight }, rings, bulbMat };
}
