// The stage. It shows the elements in a "form" (lollipop, ball, ring, heart or a float box)
// and can lay them out in a grid for editing. The flip wall is a tidy grid of floating pieces that change when clicked.
// Usage: const stage = new Stage(canvas, { onSelect, onMode }); stage.setLibrary(library);
// To add a new cluster form, add a slot generator to SLOTS and a label to FORMS.
import * as THREE from 'three';
import { rng, buildGeometry, makeMaterial, applyAnim, studioEnv, furGeometry, addMorph, SHAPES, RIM } from './elements.js';

export const FORMS = { lollipop: 'Lollipop', ball: 'Ball', ring: 'Ring', heart: 'Heart', wall: 'Flip wall', box: 'Float box' };
export const HOVERS = { repel: 'Repel', attract: 'Attract', swirl: 'Swirl', none: 'None' };
export const CLICKS = { multiply: 'Multiply', pop: 'Pop', crack: 'Crack', jump: 'Jump', none: 'Nothing' };
export const DRAGS = { fling: 'Grab and throw', stir: 'Stir, pieces jump' };
export const DEFAULT_SCENE = { form: 'lollipop', count: 230, hover: 'repel', click: 'multiply', drag: 'fling', gravity: true, size: 1,
  wallCols: 5, wallRows: 7, wallSize: 1, wallFill: 'mix', wallEl: '', wallClick: 'random' };
// Flip wall options: what fills the grid, and what a click changes.
export const WALL_FILLS = { mix: 'A mix of elements', same: 'All the same' };
export const WALL_CLICKS = { random: 'That piece changes', all: 'All change to one', none: 'Nothing' };

const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const backOut = x => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const CAM_Z = 10, FOV = 30, R = 0.9, STAGGER = 0.3, MAX_BOX = 320;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Seconds the pieces take to spread from a form into the edit grid, and back.
const SPREAD = 1.8;

// Slot generators: where each piece sits in a cluster form. light 1 = outer layer; lower = darker inner filler.
const SLOTS = {
  ball(N) {
    const nO = Math.round(N * 0.5), nM = Math.round(N * 0.33), nI = N - nO - nM;
    const scale = clamp(R * Math.sqrt(5.4 / nO), 0.07, 0.42), slots = [];
    [[nO, R - scale * 0.4, 1], [nM, R * 0.7, 0.42], [nI, R * 0.42, 0.2]].forEach(([count, radius, light]) => {
      for (let i = 0; i < count; i++) {
        const y = 1 - (i + 0.5) / count * 2, rad = Math.sqrt(1 - y * y), th = i * 2.399963 + radius * 7;
        const nrm = V(Math.cos(th) * rad, y, Math.sin(th) * rad);
        slots.push({ p: nrm.clone().multiplyScalar(radius), nrm, light });
      }
    });
    return { slots, scale };
  },
  ring(N) {
    const A = 1.05, b = 0.36, nO = Math.round(N * 0.68), nI = N - nO;
    const scale = clamp(Math.sqrt(6.1 / nO), 0.07, 0.34), slots = [];
    [[nO, b - scale * 0.35, 1], [nI, b * 0.4, 0.35]].forEach(([count, tube, light]) => {
      for (let i = 0; i < count; i++) {
        const u = Math.PI * 2 * (i + 0.5) / count, v = i * 2.399963;
        const nrm = V(Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u), Math.sin(v));
        slots.push({ p: V((A + tube * Math.cos(v)) * Math.cos(u), (A + tube * Math.cos(v)) * Math.sin(u), tube * Math.sin(v)), nrm, light });
      }
    });
    return { slots, scale };
  },
  heart(N, r) {
    const nO = Math.round(N * 0.7), scale = clamp(Math.sqrt(2.9 / nO), 0.07, 0.34), slots = [];
    let guard = 0;
    while (slots.length < N && guard++ < N * 40) {
      const x = (r() * 2 - 1) * 1.25, y = r() * 2.45 - 1.15;
      const f = Math.pow(x * x + y * y - 1, 3) - x * x * y * y * y;
      if (f >= 0) continue;
      const puff = 0.4 * Math.sqrt(Math.min(1, -f * 3)), outer = slots.length < nO, side = slots.length % 2 ? 1 : -1;
      const z = outer ? side * puff : (r() * 2 - 1) * puff * 0.5;
      slots.push({ p: V(x * 0.95, y * 0.95 - 0.05, z), nrm: V(x * 0.3, y * 0.3, outer ? side : z).normalize(), light: outer ? 1 : 0.35 });
    }
    return { slots, scale };
  }
};
SLOTS.lollipop = SLOTS.ball;
export class Stage {
  constructor(canvas, opts = {}) {
    this.canvas = canvas; this.opts = opts;
    this.reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // opts.transparent: draw on a see-through canvas, so the page behind shows (used when a form sits on a real page).
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: !!opts.transparent });
    // opts.maxPixelRatio and opts.fur (0-1, how full the fur coats are) let a page trade a little sharpness for speed.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, opts.maxPixelRatio || 2));
    this.scene = new THREE.Scene();
    this.scene.environment = studioEnv(this.renderer);
    // One key light casts real, soft shadows: piece on piece, and onto an invisible backdrop behind them.
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = opts.fastShadows ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; // steady under motion
    const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(-1.6, 3, 7); key.castShadow = true;
    key.shadow.mapSize.set(512, 512); key.shadow.bias = -0.002; key.shadow.normalBias = 0.06; // a small map keeps shadow edges soft
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 30 });
    this.scene.add(key);
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.2 }));
    this.back.receiveShadow = true; this.scene.add(this.back);
    this.keyDir = key.position.clone().normalize().negate();
    const gc = document.createElement('canvas'); gc.width = gc.height = 128;
    const gx = gc.getContext('2d'), gg = gx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gg.addColorStop(0, 'rgba(255,255,255,1)'); gg.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
    gx.fillStyle = gg; gx.fillRect(0, 0, 128, 128);
    this.glowTex = new THREE.CanvasTexture(gc); this.glowTex.colorSpace = THREE.SRGBColorSpace; this.glowGeo = new THREE.PlaneGeometry(2.3, 2.3);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
    this.camera.position.z = CAM_Z;

    this.cfg = { ...DEFAULT_SCENE };
    this.insts = []; this.mats = []; this.geoCache = new Map();
    this.mode = 'form'; this.m = 0; this.target = 0;
    this.hover = 0; this.hoverTarget = 0; this.cursorRay = new THREE.Ray(); this.cursorOn = false;
    this.angle = 0; this.spin = 0.4; this.spinTarget = 0.4;
    this.L = new THREE.Matrix4(); this.Lq = new THREE.Quaternion(); this.U = 1;
    this.gridQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, -0.45, 0.05));
    this.time = 0; this.morphT = { value: 0 }; this.clock = 0; this.cy = 1; this.cs = 1; this.hitR = R * 1.55;

    this.stick = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.5, 20), makeMaterial('satin', '#FFFFFF'));
    this.stick.position.y = 1 - R * 0.5 - 1.25; this.stick.castShadow = this.stick.receiveShadow = true;
    this.pop = new THREE.Group(); this.pop.matrixAutoUpdate = false; this.pop.add(this.stick); this.scene.add(this.pop);

    // Float box
    this.box = { w: 1, h: 1, rad: 0.3 }; this.pieceR = 0.25; this.grab = null;
    this.boxG = new THREE.Group(); this.scene.add(this.boxG);
    this.boxFill = new THREE.MeshBasicMaterial({ color: 0x16181D, transparent: true, opacity: 0.05, depthWrite: false });
    this.boxLine = new THREE.LineBasicMaterial({ color: 0x16181D, transparent: true, opacity: 0.22 });
    this.plane = new THREE.Plane(V(0, 0, 1), 0); this.cp = V(0, 0, 0); this.cpLast = V(0, 0, 0); this.cpOk = false;

    // Selection markers for the grid
    this.ringGeo = new THREE.RingGeometry(1.36, 1.39, 96); // a thin outline only, so the surface stays fully visible this.discGeo = new THREE.CircleGeometry(1.3, 72);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xB4B8C0, transparent: true, opacity: 0, depthWrite: false, depthTest: false });
    this.discMat = new THREE.MeshBasicMaterial({ color: 0x1E6BFF, transparent: true, opacity: 0, depthWrite: false, depthTest: false });
    this.rings = []; this.selected = new Set();

    this.ray = new THREE.Raycaster(); this.ptr = new THREE.Vector2();
    this._bind();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.resize();
    this.last = performance.now();
    requestAnimationFrame(t => this._frame(t));
  }

  get isBox() { return this.cfg.form === 'box'; }
  get isWall() { return this.cfg.form === 'wall'; }

  setLibrary(lib) {
    this.lib = lib;
    this.cfg = { ...DEFAULT_SCENE, ...(lib.scene || {}) };
    if (!FORMS[this.cfg.form]) this.cfg.form = 'lollipop';
    const bgc = new THREE.Color(lib.background || '#FAFAF8'); this.scene.background = this.opts.transparent ? null : bgc;
    // Dark backgrounds: fade the pale light reflected along each piece's edge, which would read as an outline.
    RIM.value = clamp((0.6 - (bgc.r * 0.3 + bgc.g * 0.59 + bgc.b * 0.11)) / 0.4, 0, 1);
    this._rebuild();
  }
  // Change scene settings. Only a new form or piece count rebuilds; the rest applies live.
  setScene(part) {
    const rebuild = ('form' in part && part.form !== this.cfg.form) || ('count' in part && part.count !== this.cfg.count)
      || ['wallCols', 'wallRows', 'wallFill', 'wallEl'].some(k => k in part && part[k] !== this.cfg[k] && (part.form || this.cfg.form) === 'wall');
    Object.assign(this.cfg, part);
    if (rebuild) this._rebuild();
  }
  reset() { this._rebuild(); }
  setMode(mode) {
    this.mode = mode === 'grid' ? 'grid' : 'form'; this.target = this.mode === 'grid' ? 1 : 0;
    if (this.opts.onMode) this.opts.onMode(this.mode);
  }
  toggle() { this.setMode(this.mode === 'grid' ? 'form' : 'grid'); }
  // Accepts one id or a list of ids.
  select(ids) { this.selected = new Set([].concat(ids || [])); }

  _geo(shape, seed) {
    const k = shape + ':' + seed;
    if (!this.geoCache.has(k)) this.geoCache.set(k, buildGeometry(shape, seed));
    return this.geoCache.get(k);
  }

  _make(def, index, primary, mat) {
    const mesh = new THREE.Mesh(this._geo(def.shape, def.seed), mat); mesh.castShadow = !mat.userData.glass; mesh.receiveShadow = !this.opts.fastShadows && !mat.userData.glass && !mat.metalness; // fastShadows: pieces shade the backdrop only, not each other
    // Fur is drawn as extra layers on top of the base shape.
    (mat.userData.fur || []).forEach(m => { const layer = new THREE.Mesh(mesh.geometry, m); layer.raycast = () => {}; layer.renderOrder = m.userData.renderOrder || 0; mesh.add(layer); });
    // Fur strands: a full coat for the main copy of each element, a lighter one for the small repeats in a packed form.
    if (mat.userData.strand) {
      const n = Math.round((primary || this.isBox || this.isWall ? 22000 : 4500) * (this.opts.fur || 1)), k = 'fur:' + def.shape + ':' + def.seed + ':' + n;
      if (!this.geoCache.has(k)) this.geoCache.set(k, furGeometry(mesh.geometry, n, def.seed));
      const coat = new THREE.Mesh(this.geoCache.get(k), mat.userData.strand); coat.raycast = () => {}; coat.receiveShadow = !this.opts.fastShadows; mesh.add(coat);
    }
    const anim = new THREE.Group(); anim.add(mesh);
    const holder = new THREE.Group(); holder.add(anim);
    const it = { def, index, primary, holder, anim, delay: Math.random(), phase: Math.random() * 6.28, push: V(0, 0, 0),
      x: 0, y: 0, z: (Math.random() - 0.5) * 0.3, vx: 0, vy: 0, rx: Math.random() * 6.28, ry: Math.random() * 6.28, ax: 0, size: 1, sc: 1, born: -9 };
    // Glass throws a soft pool of its own colour instead of a grey shadow.
    if (mat.userData.glass && (primary || this.isBox || this.isWall)) {
      it.glow = new THREE.Mesh(this.glowGeo, new THREE.MeshBasicMaterial({ map: this.glowTex, color: new THREE.Color(def.color).lerp(new THREE.Color('#ffffff'), 0.15), transparent: true, opacity: 0.6, depthWrite: false }));
      this.scene.add(it.glow);
    }
    mesh.userData.inst = it;
    this.scene.add(holder); this.insts.push(it);
    return it;
  }
  _remove(it) {
    this.scene.remove(it.holder); if (it.glow) { this.scene.remove(it.glow); it.glow.material.dispose(); }
    const i = this.insts.indexOf(it); if (i >= 0) this.insts.splice(i, 1);
    if (this.grab === it) this.grab = null;
  }

  _rebuild() {
    this.insts.forEach(i => { this.scene.remove(i.holder); if (i.glow) { this.scene.remove(i.glow); i.glow.material.dispose(); } });
    this.mats.forEach(m => { (m.userData.fur || []).forEach(x => x.dispose()); if (m.userData.strand) m.userData.strand.dispose(); m.dispose(); });
    this.insts = []; this.mats = []; this.grab = null;
    const form = this.cfg.form;
    this.cy = form === 'lollipop' ? 1 : 0; this.cs = form === 'lollipop' ? 1.16 : 1.25;
    this.hitR = form === 'ring' || form === 'heart' ? 1.5 : form === 'wall' ? 2 : R * 1.55;
    this._layout();
    const els = this.lib ? this.lib.elements : [], n = els.length;
    if (!n) return;
    els.forEach(def => {
      def._mat = makeMaterial(def.surface, def.color);
      def._deep = [0.42, 0.2].map(l => makeMaterial(def.surface === 'glass' ? 'glossy' : def.surface === 'fur' ? 'matte' : def.surface, '#' + new THREE.Color(def.color).multiplyScalar(l).getHexString()));
      const morph = (SHAPES[def.shape] || {}).morph; if (morph) [def._mat, ...def._deep].forEach(m => addMorph(m, this.morphT, morph));
      this.mats.push(def._mat, ...def._deep);
    });

    if (this.isBox) {
      els.forEach((def, ei) => {
        const it = this._make(def, ei, true, def._mat);
        it.x = (Math.random() * 2 - 1) * this.box.w * 0.7; it.y = (Math.random() * 2 - 1) * this.box.h * 0.7;
      });
      return;
    }

    if (this.isWall) { this._buildWall(els); return; }

    const N = Math.max(n, Math.round(this.cfg.count)), r = rng(4242);
    const { slots, scale } = SLOTS[form](N, r);
    const wall = form === 'wall';
    this.itemScale = scale;
    const order = slots.map((_, i) => i % n);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    // Each element's main copy (the one shown in the grid) must sit on the outer layer.
    for (let e = 0; e < n; e++) {
      const first = order.indexOf(e);
      if (slots[first].light !== 1) { const swap = order.findIndex((x, i) => slots[i].light === 1 && order.indexOf(x) !== i); if (swap >= 0) [order[first], order[swap]] = [order[swap], order[first]]; }
    }
    const seen = new Set(), Z = V(0, 0, 1);
    order.forEach((ei, i) => {
      const def = els[ei], slot = slots[i];
      // The main copy of each element (the one shown in the edit grid) always keeps its true colour, even when a
      // small form has too few outer places and it has to sit on a darker inner layer.
      const main = !seen.has(ei);
      const it = this._make(def, ei, main, main || slot.light === 1 ? def._mat : def._deep[slot.light > 0.3 ? 0 : 1]);
      seen.add(ei);
      it.delay = r(); it.phase = r() * 6.28; it.give = slot.light === 1 ? 1 : 0.25;
      // Each piece faces outward with a random twist and a slight tilt, like charms pressed into a ball.
      it.lquat = new THREE.Quaternion().setFromUnitVectors(Z, slot.nrm)
        .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * (wall ? 0.3 : 0.9), (r() - 0.5) * (wall ? 0.3 : 0.9), wall ? (r() - 0.5) * 0.5 : r() * 6.28)));
      it.lpos = slot.p.clone().addScaledVector(slot.nrm, wall ? 0 : (r() - 0.5) * scale * 0.25);
      if (form === 'lollipop') {
        // The head is an invisible round jar, full to the top. Pieces come in mixed sizes and each one slowly
        // circles inside it on its own tilted path (see _frame), so the surface keeps churning and gaps open and close.
        const ax = V(0.25 + (r() - 0.5) * 0.9, 1, 0.2 + (r() - 0.5) * 0.9).normalize();
        it.jar = { ax, sp: (0.07 + r() * 0.09) * (slot.light === 1 ? 1 : -0.7), size: 0.72 + r() * r() * 0.85 };
      }
    });
  }

  // ---- Flip wall ----
  // A tidy grid of pieces (columns x rows). The grid is fitted into a tall block, so more pieces means smaller ones.
  _buildWall(els) {
    const c = this.cfg, cols = clamp(Math.round(c.wallCols) || 5, 1, 12), rows = clamp(Math.round(c.wallRows) || 7, 1, 14), r = rng(4242);
    const cell = Math.min(2.4 / cols, 3.5 / rows);
    this.itemScale = cell * 0.42;
    const same = c.wallFill === 'same' ? (els.find(e => e.id === c.wallEl) || els[0]) : null;
    const order = Array.from({ length: cols * rows }, (_, i) => i % els.length);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const def = same || els[order[j * cols + i]], it = this._make(def, els.indexOf(def), false, def._mat), a = r() * 6.28;
      it.delay = r(); it.phase = r() * 6.28; it.give = 1; it.kick = -9; it.fax = V(Math.cos(a), Math.sin(a), 0);
      it.lpos = V((i - (cols - 1) / 2) * cell, ((rows - 1) / 2 - j) * cell, 0);
      it.lquat = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.3, (r() - 0.5) * 0.3, (r() - 0.5) * 0.5));
    }
    // One hidden copy of every element waits in the middle; these are the ones that open out into the edit grid.
    els.forEach((def, ei) => { const it = this._make(def, ei, true, def._mat); it.parked = true; it.give = 0; it.lpos = V(0, 0, 0); it.lquat = new THREE.Quaternion(); });
  }
  // The piece slowly turns away and shrinks while a new element turns in to take its place.
  _wallSwap(it, def) {
    if (!def || it.dieAt) return;
    const n = this._make(def, this.lib.elements.indexOf(def), false, def._mat);
    ['lpos', 'lquat', 'fax', 'phase', 'delay', 'give'].forEach(k => { n[k] = it[k]; });
    n.kick = this.clock + 0.55; it.dieAt = this.clock; it.swapAt = 0;
  }
  _wallClick(h) {
    const els = this.lib.elements, kind = this.cfg.wallClick, pick = not => { const o = els.length > 1 ? els.filter(d => d !== not) : els; return o[Math.floor(Math.random() * o.length)]; };
    if (kind === 'none' || h.dieAt) return;
    if (kind === 'all') {
      // Every piece becomes the same new element, spreading out from the one that was clicked.
      const to = pick(h.def);
      for (const it of this.insts) if (it.fax && !it.dieAt && it.def !== to) { it.swapAt = this.clock + it.lpos.distanceTo(h.lpos) * 0.5 / (this.itemScale * 2.4); it.swapTo = to; }
    } else this._wallSwap(h, pick(h.def));
  }

  resize() {
    const p = this.canvas.parentElement, w = p.clientWidth, h = p.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this._layout();
  }

  _layout() {
    const viewH = 2 * CAM_Z * Math.tan(FOV * Math.PI / 360), viewW = viewH * this.camera.aspect;
    this.U = Math.min(viewH / 5.9, viewW / 3.2);
    // Float box: a rounded rectangle the pieces stay inside.
    const b = this.box; b.w = viewW * 0.42; b.h = viewH * 0.36; b.rad = Math.min(b.w, b.h) * 0.4;
    this.boxG.children.slice().forEach(c => { this.boxG.remove(c); c.geometry.dispose(); });
    const s = new THREE.Shape(), { w, h, rad } = b, P = Math.PI;
    s.moveTo(-w + rad, -h); s.lineTo(w - rad, -h); s.absarc(w - rad, -h + rad, rad, -P / 2, 0, false);
    s.lineTo(w, h - rad); s.absarc(w - rad, h - rad, rad, 0, P / 2, false);
    s.lineTo(-w + rad, h); s.absarc(-w + rad, h - rad, rad, P / 2, P, false);
    s.lineTo(-w, -h + rad); s.absarc(-w + rad, -h + rad, rad, P, P * 1.5, false);
    const fill = new THREE.Mesh(new THREE.ShapeGeometry(s, 24), this.boxFill); fill.position.z = -0.45;
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(s.getPoints(24)), this.boxLine); line.position.z = -0.45;
    this.boxG.add(fill, line);

    const n = this.lib ? this.lib.elements.length : 0;
    this.cells = [];
    if (!n) return;
    // The grid normally fills most of the canvas. A page can pass opts.gridArea() returning { top, bottom } in pixels
    // from the top of the canvas, and the grid then fits inside that band and is centred in it.
    let aw = viewW * 0.92, ah = viewH * 0.82, midY = null;
    const ga = this.opts.gridArea && this.opts.gridArea(), ch = this.canvas.clientHeight;
    if (ga && ch && ga.bottom - ga.top > 40) { ah = viewH * (ga.bottom - ga.top) / ch; midY = viewH * (0.5 - (ga.top + ga.bottom) / 2 / ch); }
    let best = null;
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols), cell = Math.min(aw / cols, ah / rows);
      if (!best || cell > best.cell) best = { cols, rows, cell };
    }
    this.gridScale = best.cell * 0.31;
    this.cells = this.lib.elements.map((_, i) => {
      const c = i % best.cols, rr = Math.floor(i / best.cols);
      const inRow = rr === best.rows - 1 ? n - rr * best.cols : best.cols;
      return V((c - (inRow - 1) / 2) * best.cell, ((best.rows - 1) / 2 - rr) * best.cell + (midY === null ? -viewH * 0.02 : midY), 0);
    });
  }

  // ---- Float box ----
  _burst(src, count, size, speed, life) {
    for (let k = 0; k < count; k++) {
      const c = this._make(src.def, src.index, false, src.def._mat), a = Math.random() * 6.28;
      c.x = src.x; c.y = src.y; c.vx = Math.cos(a) * speed * (0.6 + Math.random()); c.vy = Math.sin(a) * speed * (0.6 + Math.random());
      c.ax = (Math.random() - 0.5) * 14; c.size = src.size * size; c.shard = true; c.born = this.clock; c.life = life * (0.8 + Math.random() * 0.4);
    }
  }
  _vanish(it, delay) { if (it.primary) it.goneUntil = this.clock + delay; else this._remove(it); }
  _boxClick(it) {
    const kind = this.cfg.click;
    if (kind === 'multiply') {
      // When the box is full it keeps multiplying: the oldest pieces make way for the new ones.
      const over = this.insts.filter(i => !i.shard).length + 2 - this._boxRoom();
      if (over > 0) this.insts.filter(i => !i.shard && !i.primary && i !== it).sort((a, b) => a.born - b.born).slice(0, over).forEach(o => this._remove(o));
      for (let k = 0; k < 2; k++) {
        // Each new piece is a different element picked at random, so one click grows a mix of shapes.
        const els = this.lib.elements, others = els.length > 1 ? els.filter(d => d !== it.def) : els, def = others[Math.floor(Math.random() * others.length)];
        const c = this._make(def, els.indexOf(def), false, def._mat), a = this.cfg.gravity ? Math.PI / 2 + (Math.random() - 0.5) * 1.6 : Math.random() * 6.28;
        c.x = it.x; c.y = it.y; c.vx = Math.cos(a) * 2.4; c.vy = Math.sin(a) * 2.4; c.ax = (Math.random() - 0.5) * 8; c.size = it.size; c.born = this.clock;
      }
      it.ax += 6;
    } else if (kind === 'pop') { this._burst(it, 9, 0.26, 4.2, 0.75); this._vanish(it, 1.4); }
    else if (kind === 'crack') { this._burst(it, 5, 0.52, 1.7, 2.6); this._vanish(it, 2.6); }
    else if (kind === 'jump') { const a = this.cfg.gravity ? Math.PI / 2 + (Math.random() - 0.5) : Math.random() * 6.28; it.vx += Math.cos(a) * 5; it.vy += Math.sin(a) * 5.5; it.ax += 10; }
  }

  // Pieces in the float box keep one size (set by the Piece size slider), so multiplying slowly fills the box.
  _boxR() { const b = this.box; return clamp(Math.sqrt(b.w * b.h * 1.6 / (Math.PI * 24)) * (this.cfg.size || 1), 0.05, Math.min(b.w, b.h) * 0.45); }
  // How many pieces of that size fit before the box is full.
  _boxRoom() { const b = this.box, d = this._boxR() * 2 * (this.cfg.gravity ? 0.58 : 0.86); return Math.max(4, Math.min(MAX_BOX, Math.floor(b.w * b.h * 4 * 0.92 / (d * d * 0.87)))); }

  _stepBox(dt) {
    const b = this.box, t = this.clock, cfg = this.cfg, P = this.insts;
    const want = this._boxR();
    this.pieceR += (want - this.pieceR) * Math.min(1, dt * 3);
    this.cpOk = this.cursorOn && !!this.cursorRay.intersectPlane(this.plane, this.cp);
    const reach = this.pieceR * 4.2;

    for (let i = P.length - 1; i >= 0; i--) {
      const it = P[i];
      if (it.shard && t - it.born > it.life) { this._remove(it); continue; }
      if (it.goneUntil) {
        if (t < it.goneUntil) { it.sc = 0; it.ghost = true; continue; }
        it.goneUntil = 0; it.ghost = false; it.born = t; it.vx = it.vy = 0;
        it.x = (Math.random() * 2 - 1) * b.w * 0.6; it.y = (Math.random() * 2 - 1) * b.h * 0.6;
      }
      it.sc = backOut(clamp((t - it.born) / 0.45, 0, 1));
      if (it.shard) { const k = clamp((t - it.born - it.life * 0.55) / (it.life * 0.45), 0, 1); it.sc *= 1 - k * k; }

      if (cfg.gravity) it.vy -= 18 * dt;
      else if (!this.reduce) { it.vx += Math.sin(t * 0.7 + it.phase) * 0.3 * dt; it.vy += Math.cos(t * 0.6 + it.phase * 1.7) * 0.3 * dt; }
      if (this.cpOk && this.mode === 'form' && !it.shard) {
        const dx = it.x - this.cp.x, dy = it.y - this.cp.y, d = Math.hypot(dx, dy);
        if (this.grab === it) { it.vx = (this.cp.x - it.x) * 14; it.vy = (this.cp.y - it.y) * 14; }
        else if (d < reach && d > 1e-4 && cfg.hover !== 'none' && !this.down) {
          const f = 1 - d / reach;
          if (cfg.hover === 'repel') { it.vx += dx / d * f * 7 * dt; it.vy += dy / d * f * 7 * dt; }
          else if (cfg.hover === 'attract') { it.vx -= dx / d * f * 5 * dt; it.vy -= dy / d * f * 5 * dt; }
          else if (cfg.hover === 'swirl') { it.vx += -dy / d * f * 7 * dt; it.vy += dx / d * f * 7 * dt; }
        }
      }
      const damp = Math.pow(cfg.gravity ? 0.3 : 0.22, dt);
      it.vx *= damp; it.vy *= damp; it.ax *= Math.pow(0.25, dt);
      it.x += it.vx * dt; it.y += it.vy * dt;
      it.rx += (0.25 + it.ax) * dt; it.ry += (0.35 + it.ax * 0.6) * dt;
    }

    // Keep pieces from overlapping.
    const solid = this.insts.filter(i => !i.shard && !i.ghost);
    // When pieces fall and pile up they pack tightly, nestling into each other like a heap of toys.
    const fit = cfg.gravity ? 0.58 : 0.86;
    for (let pass = 0; pass < (cfg.gravity ? 7 : 2); pass++) for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i], c = solid[j], dx = a.x - c.x, dy = a.y - c.y, min = this.pieceR * (a.size + c.size) * fit;
      const d = Math.hypot(dx, dy);
      if (d >= min) continue;
      const nx = d > 1e-5 ? dx / d : Math.cos(i), ny = d > 1e-5 ? dy / d : Math.sin(i), push = (min - d) / 2;
      a.x += nx * push; a.y += ny * push; c.x -= nx * push; c.y -= ny * push;
      const vn = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
      if (vn < 0) { a.vx -= nx * vn * 0.5; a.vy -= ny * vn * 0.5; c.vx += nx * vn * 0.5; c.vy += ny * vn * 0.5; }
    }
    // Rounded-rectangle walls.
    for (const it of this.insts) {
      const r = this.pieceR * it.size * (cfg.gravity ? 0.85 : 0.9), hx = Math.max(b.w - r, 0.01), hy = Math.max(b.h - r, 0.01), cr = Math.max(b.rad - r, 0.01);
      const sx = Math.sign(it.x) || 1, sy = Math.sign(it.y) || 1, qx = Math.abs(it.x) - (hx - cr), qy = Math.abs(it.y) - (hy - cr);
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy);
        if (l > cr) {
          const nx = qx / l * sx, ny = qy / l * sy;
          it.x = sx * (hx - cr + qx / l * cr); it.y = sy * (hy - cr + qy / l * cr);
          const vn = it.vx * nx + it.vy * ny; if (vn > 0) { it.vx -= nx * vn * 1.6; it.vy -= ny * vn * 1.6; }
        }
      } else {
        if (Math.abs(it.x) > hx) { it.x = sx * hx; if (it.vx * sx > 0) it.vx *= -0.6; }
        if (Math.abs(it.y) > hy) { it.y = sy * hy; if (it.vy * sy > 0) it.vy *= -0.6; }
      }
    }
  }

  _frame(now) {
    // Set stage.paused = true to stop drawing (for example while the canvas is scrolled out of view).
    if (this.paused) { this.last = now; requestAnimationFrame(tt => this._frame(tt)); return; }
    const dt = Math.min((now - this.last) / 1000, 0.05); this.last = now;
    this.clock += dt; if (!this.reduce) this.time += dt; this.morphT.value = this.time;
    this.m = this.reduce ? this.target : this.m + clamp(this.target - this.m, -dt / SPREAD, dt / SPREAD);
    this.spin += (this.spinTarget - this.spin) * Math.min(1, dt * 4);
    this.hover += (this.hoverTarget - this.hover) * Math.min(1, dt * 2);
    const eg = ease(this.m), box = this.isBox, t = this.time;

    if (box) this._stepBox(dt);
    else {
      // Round forms spin all the way; flat ones (ring, heart) only sway, so the shape always reads.
      const stick = this.cfg.form === 'lollipop', wall = this.cfg.form === 'wall', flat = wall || this.cfg.form === 'ring' || this.cfg.form === 'heart';
      if (flat) { if (!this.dragging) this.angle *= Math.pow(0.3, dt); }
      else if (!this.dragging && !this.reduce) this.angle += this.spin * dt * (1 - this.m);
      const yaw = flat ? this.angle + (this.reduce ? 0 : Math.sin(t * 0.7) * (wall ? 0.14 : 0.5)) : this.angle;
      this.Lq.setFromEuler(new THREE.Euler(flat ? Math.sin(t * 0.5) * 0.12 : stick && !this.reduce ? Math.sin(t * 0.37) * 0.07 : 0, yaw, stick ? -0.2 + (this.reduce ? 0 : Math.sin(t * 0.45) * 0.13) : 0, 'ZYX'));
      const bob = this.reduce ? 0 : Math.sin(t * 1.1) * 0.06, s = this.U * this.cs;
      this.L.compose(V(0, ((stick ? -0.12 : 0) + bob) * s, 0), this.Lq, V(s, s, s));
    }
    const ps = 1 - eg;
    this.pop.visible = this.cfg.form === 'lollipop' && ps > 0.002;
    if (this.pop.visible) this.pop.matrix.copy(this.L).scale(V(ps, ps, ps));
    this.boxG.visible = box && ps > 0.02;
    this.boxFill.opacity = 0.05 * ps; this.boxLine.opacity = 0.22 * ps;

    const pL = V(0, 0, 0), qL = new THREE.Quaternion(), tmpQ = new THREE.Quaternion(), jarQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = V(0, 0, 0);
    const hv = this.hover, mode = this.cfg.hover, wallGone = [], wallSwap = [];
    for (const it of this.insts) {
      let sF;
      if (box) {
        pL.set(it.x, it.y, it.z); qL.setFromEuler(tmpE.set(it.rx, it.ry, 0)); sF = this.pieceR * it.size * it.sc;
      } else {
        // On hover the pieces loosen: each drifts outward a little and bobs on its own.
        pL.copy(it.lpos);
        if (it.jar) {
          const ph = it.phase;
          jarQ.setFromAxisAngle(it.jar.ax, this.reduce ? 0 : t * it.jar.sp);
          pL.applyQuaternion(jarQ).multiplyScalar(1 + (this.reduce ? 0 : Math.sin(t * 0.33 + ph) * 0.035 + Math.sin(t * 0.17 + ph * 3) * 0.02));
        }
        if (hv > 0.001) {
          pL.multiplyScalar(1 + hv * (0.04 + it.delay * 0.04) + hv * 0.02 * Math.sin(t * 1.1 + it.phase));
          pL.x += Math.sin(t * 0.9 + it.phase * 2) * 0.025 * hv; pL.y += Math.cos(t * 0.7 + it.phase) * 0.025 * hv; pL.z += Math.sin(t + it.phase * 3) * 0.025 * hv;
        }
        pL.y += this.cy; pL.applyMatrix4(this.L);
        // Pieces near the cursor react (repel, attract or swirl), then spring back.
        tmpV.set(0, 0, 0);
        if (this.cursorOn && this.mode === 'form' && mode !== 'none') {
          this.cursorRay.closestPointToPoint(pL, tmpV); tmpV.subVectors(pL, tmpV);
          const d = tmpV.length(), reach = 1.0 * this.U * this.cs;
          if (d < reach && d > 1e-4) {
            const f = 1 - d / reach, k = f * f * (3 - 2 * f) * this.U * this.cs * it.give / d;
            if (mode === 'repel') tmpV.multiplyScalar(k * 0.52);
            else if (mode === 'attract') tmpV.multiplyScalar(-k * 0.3 * Math.min(1, d / 0.15));
            else tmpV.cross(this.cursorRay.direction).multiplyScalar(k * 0.44);
          } else tmpV.set(0, 0, 0);
        }
        it.push.lerp(tmpV, 1 - Math.exp(-dt * 4.5)); pL.add(it.push);
        qL.copy(this.Lq); if (it.jar) qL.multiply(jarQ); qL.multiply(it.lquat);
        if (hv > 0.001) qL.multiply(tmpQ.setFromEuler(tmpE.set(Math.sin(t * 0.9 + it.phase) * 0.14 * hv, Math.cos(t * 0.8 + it.phase * 2) * 0.14 * hv, 0)));
        sF = this.itemScale * this.U * this.cs * (it.jar ? it.jar.size : 1);
        if (it.parked) sF = 0;
        if (it.fax) {
          // Flip wall pieces just float: a slow drift and a gentle rock, each on its own rhythm, inside its own cell.
          const fl = this.reduce ? 0 : this.U * this.cs * this.itemScale * 2.2, ph = it.phase;
          pL.x += Math.sin(t * 0.5 + ph * 2) * 0.05 * fl; pL.y += Math.cos(t * 0.42 + ph * 3) * 0.06 * fl; pL.z += Math.sin(t * 0.6 + ph) * 0.09 * fl;
          if (fl) qL.multiply(tmpQ.setFromEuler(tmpE.set(Math.sin(t * 0.55 + ph) * 0.2, Math.cos(t * 0.47 + ph * 2) * 0.2, Math.sin(t * 0.3 + ph * 4) * 0.1)));
          sF *= clamp(this.cfg.wallSize || 1, 0.3, 2);
          // Changing element: the old piece turns away and shrinks, then the new one turns in and grows.
          if (it.dieAt) {
            const f = clamp((this.clock - it.dieAt) / 0.75, 0, 1), k = ease(f);
            qL.multiply(tmpQ.setFromAxisAngle(it.fax, k * Math.PI)); sF *= 1 - k;
            if (f >= 1) wallGone.push(it);
          } else {
            const g = clamp((this.clock - it.kick) / 0.95, 0, 1);
            if (g < 1) { const k = ease(g); qL.multiply(tmpQ.setFromAxisAngle(it.fax, (k - 1) * Math.PI)); sF *= k; }
            if (it.swapAt && this.clock >= it.swapAt) wallSwap.push(it);
          }
        }
      }
      // Going to the edit grid: only each element's main copy travels. The repeated extras simply shrink away where
      // they are, early on, so the move reads as a few clean paths instead of hundreds of pieces crossing.
      const smooth = u => u * u * u * (u * (u * 6 - 15) + 10);
      let e, s;
      if (it.primary) {
        e = smooth(clamp(this.m * (1 + STAGGER) - it.delay * STAGGER, 0, 1));
        it.holder.position.lerpVectors(pL, this.cells[it.index] || pL, e);
        it.holder.position.z += Math.sin(e * Math.PI) * 0.35;
        it.holder.quaternion.slerpQuaternions(qL, this.gridQ, e);
        s = sF + (this.gridScale - sF) * e;
      } else {
        e = smooth(clamp(this.m / 0.45 - it.delay * 0.35, 0, 1));
        it.holder.position.copy(pL); it.holder.quaternion.copy(qL);
        s = sF * (1 - e);
      }
      it.holder.visible = s > 0.002;
      it.holder.scale.setScalar(Math.max(s, 0.0001));
      if (it.primary) {
        // Each element's own animation starts from rest as it reaches the grid (its clock only runs there),
        // so pieces glide to their places instead of spinning round on the way.
        it.at = e > 0 ? (it.at || 0) + dt * (it.def.speed || 1) * (this.reduce ? 0 : 1) : 0;
        applyAnim(it.anim, it.def.anim, it.at, e);
      }
      if (it.glow) {
        const hp = it.holder.position, bz = this.back.position.z + 0.004, k = (bz - hp.z) / this.keyDir.z;
        it.glow.visible = it.holder.visible; it.glow.position.set(hp.x + this.keyDir.x * k, hp.y + this.keyDir.y * k, bz);
        it.glow.scale.setScalar(it.holder.scale.x);
      }
    }

    wallSwap.forEach(it => this._wallSwap(it, it.swapTo)); wallGone.forEach(it => this._remove(it));

    const els = this.lib ? this.lib.elements : [];
    this.ringMat.opacity = eg * 0.95; this.discMat.opacity = 0;
    els.forEach((d, i) => {
      if (!this.rings[i]) {
        const g = new THREE.Group(), ring = new THREE.Mesh(this.ringGeo, this.ringMat), disc = new THREE.Mesh(this.discGeo, this.discMat);
        ring.renderOrder = -1; disc.renderOrder = -2; disc.visible = false; g.add(disc, ring); this.scene.add(g); this.rings[i] = g;
      }
      const g = this.rings[i];
      g.visible = this.selected.has(d.id) && eg > 0.02 && !!this.cells[i];
      if (g.visible) { g.position.copy(this.cells[i]); g.scale.setScalar(this.gridScale * 1.02); }
    });
    for (let i = els.length; i < this.rings.length; i++) this.rings[i].visible = false;

    // The shadow backdrop sits just behind the pieces: close in the grid and float box, further back behind a form.
    const fz = this.isBox ? -0.47 : -1.5 * this.U * this.cs;
    this.back.position.z = fz + (-this.gridScale * 1.1 - fz) * eg;
    this.back.material.opacity = this.isBox ? 0.14 : 0.1 + 0.03 * eg;
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(tt => this._frame(tt));
  }

  // ---- Pointer ----
  _aim(ev) {
    const b = this.canvas.getBoundingClientRect();
    this.ptr.set((ev.clientX - b.left) / b.width * 2 - 1, -((ev.clientY - b.top) / b.height) * 2 + 1);
    this.ray.setFromCamera(this.ptr, this.camera);
    this.cursorRay.copy(this.ray.ray); this.cursorOn = true;
  }
  // True when the pointer is over the cluster, with some margin, so gaps between pieces still count.
  _overCluster() {
    return this.ray.ray.distanceToPoint(V(0, this.cy, 0).applyMatrix4(this.L)) < this.hitR * this.U * this.cs;
  }
  _hit() {
    const h = this.ray.intersectObjects(this.insts.filter(i => i.holder.visible && !i.shard && !i.dieAt).map(i => i.holder), true)[0];
    return h ? h.object.userData.inst : null;
  }

  _bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', e => {
      this._aim(e);
      this.down = { moved: 0 }; this.lastX = e.clientX; this.lastY = e.clientY; c.setPointerCapture(e.pointerId);
      this.cpLastOk = false;
      if (this.isBox && this.mode === 'form') this.down.hit = this._hit();
    });
    c.addEventListener('pointermove', e => {
      this._aim(e);
      const form = this.mode === 'form';
      if (this.down) {
        this.down.moved += Math.abs(e.clientX - this.lastX) + Math.abs(e.clientY - this.lastY);
        if (this.down.moved > 4 && form) {
          if (!this.isBox) { this.dragging = true; this.angle += (e.clientX - this.lastX) * 0.012; }
          else if (this.cfg.drag === 'fling') { if (this.down.hit && !this.grab) this.grab = this.down.hit; }
          else if (this.cursorRay.intersectPlane(this.plane, this.cp)) {
            // Stir: pieces near the cursor are kicked along the drag and hop.
            if (this.cpLastOk) {
              const dx = this.cp.x - this.cpLast.x, dy = this.cp.y - this.cpLast.y, len = Math.hypot(dx, dy), reach = this.pieceR * 3.6;
              for (const it of this.insts) {
                const d = Math.hypot(it.x - this.cp.x, it.y - this.cp.y);
                if (d < reach) { const f = 1 - d / reach; it.vx += dx * 20 * f; it.vy += dy * 20 * f + len * 12 * f; it.ax += 5 * f; }
              }
            }
            this.cpLast.copy(this.cp); this.cpLastOk = true;
          }
        }
        this.lastX = e.clientX; this.lastY = e.clientY;
        return;
      }
      const over = form ? (this.isBox ? !!this._hit() : this._overCluster()) : !!this._hit();
      c.style.cursor = over ? 'pointer' : 'default';
      this.hoverTarget = form && !this.isBox && this.cfg.form !== 'wall' && over ? 1 : 0;
      this.spinTarget = form && over ? 0.22 : 0.4;
    });
    c.addEventListener('pointerup', e => {
      const d = this.down; this.down = null; this.dragging = false; this.grab = null;
      if (!d || d.moved > 4) return;
      this._aim(e);
      if (this.mode === 'grid') {
        // In the studio a click picks an element to edit. On a page (no onSelect) any click folds the grid back into the form.
        if (!this.opts.onSelect) { this.setMode('form'); return; }
        const h = this._hit(); if (h) this.opts.onSelect(h.def.id, e); return;
      }
      if (this.isBox) { const h = this._hit(); if (h) this._boxClick(h); return; }
      if (this.cfg.form === 'wall') {
        // Flip wall: a click changes the piece under the cursor (or all of them), as set by wallClick.
        const h = this._hit(); if (h) this._wallClick(h);
        return;
      }
      if (this._overCluster() || this._hit()) { this.hoverTarget = 0; this.setMode('grid'); }
    });
    c.addEventListener('pointerleave', () => { this.spinTarget = 0.4; this.hoverTarget = 0; this.cursorOn = false; });
  }
}
