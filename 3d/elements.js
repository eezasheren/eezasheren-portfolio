// Reusable 3D element kit: shapes, surfaces and animation styles.
// To add a new shape, surface or animation, add one entry to SHAPES, SURFACES or ANIMS below.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three/addons/RoundedBoxGeometry.js';
import { mergeVertices, mergeGeometries } from '../vendor/three/addons/BufferGeometryUtils.js';

export const PALETTE = ['#FF3B5C', '#FF7A1A', '#FFC400', '#2FD14B', '#00C2A8', '#1E8BFF', '#6B3BFF', '#FF4FD0', '#FFFFFF', '#16181D'];

// Colour themes: a small set of colours that every element draws from, so the lollipop looks like one family.
export const THEMES = {
  mine: { label: 'Blue, green, yellow, pink, purple', colors: ['#1673E6', '#0FA37F', '#F2B400', '#EE3FBE', '#7A3FF2'] },
  berry: { label: 'Berry', colors: ['#FF4FD0', '#6B3BFF', '#FF3B5C', '#FFFFFF'] },
  sunset: { label: 'Sunset', colors: ['#FF3B5C', '#FF7A1A', '#FFC400', '#FFFFFF'] },
  ocean: { label: 'Ocean', colors: ['#1E8BFF', '#00C2A8', '#6B3BFF', '#FFFFFF'] },
  citrus: { label: 'Citrus', colors: ['#FFC400', '#2FD14B', '#FF7A1A', '#FFFFFF'] },
  blues: { label: 'All blue', colors: ['#1E8BFF', '#0B4FCC', '#8CC4FF', '#FFFFFF'] },
  pinks: { label: 'All pink', colors: ['#FF4FD0', '#C2188F', '#FFB3EA', '#FFFFFF'] },
  all: { label: 'Every colour', colors: PALETTE }
};

export function rng(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

function place(geo, pos, quat) {
  geo.applyMatrix4(new THREE.Matrix4().compose(pos, quat || new THREE.Quaternion(), V(1, 1, 1)));
  return geo;
}
function ball(p, r) { return place(new THREE.SphereGeometry(r, 28, 18), p); }
function capsule(a, b, r) {
  const d = b.clone().sub(a);
  return place(new THREE.CapsuleGeometry(r, d.length(), 6, 20), a.clone().addScaledVector(d, 0.5),
    new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
}
function puffy(shape, depth = 0.3, bevel = 0.14) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 6, curveSegments: 20 });
  g.center(); return g;
}
function poly(points) {
  const s = new THREE.Shape();
  points.forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
  s.closePath(); return s;
}
// A polygon outline with each corner softened: `f` is how far along each edge the rounding starts (0 = sharp).
function roundPoly(pts, f) {
  const n = pts.length, sh = new THREE.Shape();
  const at = (i, j) => { const a = pts[(i + n) % n], b = pts[(j + n) % n]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
  sh.moveTo(...at(0, 1));
  for (let i = 1; i <= n; i++) { sh.lineTo(...at(i, i - 1)); sh.quadraticCurveTo(...pts[i % n], ...at(i, i + 1)); }
  return sh;
}
function smoothSphere(detail) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  return mergeVertices(g);
}
function displace(geo, fn) {
  const p = geo.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    v.multiplyScalar(fn(v));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
const dir = r => V(r() - 0.5, r() - 0.5, r() - 0.5).normalize();

// Each shape returns a list of geometries. `r` is a seeded random function, so "Shuffle" gives a new variation.
export const SHAPES = {
  bubbles: { label: 'Bubbles', morph: 0.7, build: r => Array.from({ length: 12 }, () => ball(dir(r).multiplyScalar(0.15 + r() * 0.42), 0.26 + r() * 0.24)) },
  pebble: { label: 'Wobbly pebble', morph: 1, build: r => { const a = r() * 6, b = r() * 6, c = r() * 6; return [displace(smoothSphere(22), n => 1 + 0.2 * Math.sin(3.1 * n.x + a) * Math.sin(2.7 * n.y + b) + 0.13 * Math.sin(5.2 * n.z + n.x * 2.4 + c) + 0.08 * Math.sin(7.3 * n.y + n.z * 3.1 + a))]; } },
  pixel: { label: 'Pixel blob', build: r => {
    const cell = 0.15, n = 6, a = r() * 6, b = r() * 6, out = [];
    const inside = (x, y, z) => Math.sqrt(x * x + y * y * 1.3 + z * z) + 0.2 * Math.sin(4.1 * x + a) * Math.sin(3.7 * y + b) + 0.16 * Math.sin(5.3 * z + x * 3 + a) < 0.72;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) {
      const x = i * cell, y = j * cell, z = k * cell;
      if (!inside(x, y, z)) continue;
      if (inside(x + cell, y, z) && inside(x - cell, y, z) && inside(x, y + cell, z) && inside(x, y - cell, z) && inside(x, y, z + cell) && inside(x, y, z - cell)) continue;
      out.push(place(new THREE.BoxGeometry(cell * 0.95, cell * 0.95, cell * 0.95), V(x, y, z)));
    }
    return out;
  } },
  burst: { label: 'Tube burst', morph: 0.5, build: r => { const out = [ball(V(0, 0, 0), 0.3)]; for (let i = 0; i < 7; i++) { const d = dir(r).multiplyScalar(0.55 + r() * 0.3); out.push(capsule(d.clone().negate(), d, 0.14 + r() * 0.05)); } return out; } },
  chain: { label: 'Linked chain', morph: 0.5, build: r => {
    const pts = [0.84, 0.42, 0, -0.42, -0.84].map((y, i) => V((i % 2 ? 0.32 : -0.36) + (r() - 0.5) * 0.12, y, (r() - 0.5) * 0.3));
    const out = pts.map(p => ball(p, 0.27));
    for (let i = 1; i < pts.length; i++) out.push(capsule(pts[i - 1], pts[i], 0.13));
    return out;
  } },
  // A burst of straight needles from a small core. Each spike is a true cone, so it ends in a hard point.
  spiky: { label: 'Spiky splash', build: r => {
    const out = [ball(V(0, 0, 0), 0.2)], n = 18, off = r() * 6.28;
    for (let i = 0; i < n; i++) {
      // Spread the spikes evenly round the core, then nudge each one so it does not look machine-made.
      const y = 1 - (i + 0.5) / n * 2, rad = Math.sqrt(1 - y * y), th = i * 2.399963 + off;
      const d = V(Math.cos(th) * rad, y, Math.sin(th) * rad).addScaledVector(dir(r), 0.22).normalize(), len = 0.55 + r() * 0.45;
      out.push(place(new THREE.ConeGeometry(0.085 + r() * 0.03, len, 20, 1), d.clone().multiplyScalar(len / 2 + 0.08), new THREE.Quaternion().setFromUnitVectors(UP, d)));
    }
    return out;
  } },
  // A plump star with rounded points. It stays rigid: flat-sided shapes split along their edges if they ripple.
  star: { label: 'Star', build: r => {
    const k = 5 + Math.floor(r() * 2), pts = [], sh = new THREE.Shape();
    for (let i = 0; i < k * 2; i++) { const a = i / (k * 2) * Math.PI * 2 + Math.PI / 2, rad = i % 2 ? 0.44 : 0.9; pts.push([Math.cos(a) * rad, Math.sin(a) * rad]); }
    // Soften only the very tip of each corner, so the points stay star-like.
    const n = pts.length, at = (i, j, f) => { const a = pts[(i + n) % n], b = pts[(j + n) % n]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
    sh.moveTo(...at(0, 1, 0.22));
    for (let i = 1; i <= n; i++) { sh.lineTo(...at(i, i - 1, 0.22)); sh.quadraticCurveTo(...pts[i % n], ...at(i, i + 1, 0.22)); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.17, bevelSegments: 12, curveSegments: 10 });
    g.center(); return [g];
  } },
  heart: { label: 'Heart', build: () => {
    const s = new THREE.Shape(); s.moveTo(0, -0.75);
    s.bezierCurveTo(-0.3, -0.45, -1.05, 0.05, -1.05, 0.5); s.bezierCurveTo(-1.05, 1.0, -0.35, 1.15, 0, 0.6);
    s.bezierCurveTo(0.35, 1.15, 1.05, 1.0, 1.05, 0.5); s.bezierCurveTo(1.05, 0.05, 0.3, -0.45, 0, -0.75);
    return [puffy(s, 0.3, 0.18)];
  } },
  flower: { label: 'Flower', morph: 0.7, build: r => { const k = 5 + Math.floor(r() * 3), out = [ball(V(0, 0, 0.2), 0.34)]; for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2; out.push(ball(V(Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0), 0.36)); } return out; } },
  // A wavy tube with rounded ends. Shuffle changes how many waves it has and how deep they are.
  squiggle: { label: 'Squiggle', morph: 0.5, build: r => {
    const waves = 1.5 + Math.floor(r() * 3) * 0.5, amp = 0.32 + r() * 0.14, pts = [];
    for (let i = 0; i <= 40; i++) { const u = i / 40; pts.push(V((u - 0.5) * 1.9, Math.sin(u * Math.PI * 2 * waves) * amp, Math.sin(u * Math.PI * 2 + 1) * 0.1)); }
    return [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.17, 20, false), ball(pts[0], 0.17), ball(pts[40], 0.17)];
  } },
  // An upright cylinder with softly rounded rims, so its edges catch the light.
  cylinder: { label: 'Cylinder', build: () => {
    const R = 0.58, H = 0.72, b = 0.14, pts = [new THREE.Vector2(0, -H), new THREE.Vector2(R - b, -H)];
    for (let i = 1; i <= 8; i++) { const t = i / 8 * Math.PI / 2; pts.push(new THREE.Vector2(R - b + Math.sin(t) * b, -H + b - Math.cos(t) * b)); }
    for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI / 2; pts.push(new THREE.Vector2(R - b + Math.cos(t) * b, H - b + Math.sin(t) * b)); }
    pts.push(new THREE.Vector2(0, H));
    return [new THREE.LatheGeometry(pts, 48)];
  } },
  ring: { label: 'Ring', build: () => [new THREE.TorusGeometry(0.62, 0.27, 24, 56)] },
  cube: { label: 'Soft cube', build: () => [new RoundedBoxGeometry(1.2, 1.2, 1.2, 5, 0.28)] },
  pill: { label: 'Pill', build: () => [capsule(V(-0.5, -0.3, 0), V(0.5, 0.3, 0), 0.42)] },
  cross: { label: 'Plus', build: () => [new RoundedBoxGeometry(1.7, 0.56, 0.56, 4, 0.2), new RoundedBoxGeometry(0.56, 1.7, 0.56, 4, 0.2)] },
  button: { label: 'Button', build: () => [new THREE.CylinderGeometry(0.85, 0.85, 0.2, 48).rotateX(Math.PI / 2), new THREE.TorusGeometry(0.72, 0.13, 16, 48),
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(p => ball(V(p[0] * 0.22, p[1] * 0.22, 0.1), 0.1))] },
  toggle: { label: 'Toggle', build: () => [capsule(V(-0.5, 0, 0), V(0.5, 0, 0), 0.5), ball(V(0.5, 0, 0.2), 0.42)] },
  cursor: { label: 'Cursor', build: () => [puffy(roundPoly([[0, 1.0], [0.66, -0.34], [0.16, -0.24], [0.16, -0.9], [-0.16, -0.9], [-0.16, -0.24], [-0.66, -0.34]], 0.16), 0.3, 0.1).rotateZ(0.5)] },
  chat: { label: 'Chat bubble', build: () => [new RoundedBoxGeometry(1.6, 1.1, 0.5, 4, 0.25), place(new THREE.ConeGeometry(0.28, 0.5, 20), V(-0.4, -0.72, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI)))] }
};

// One merged geometry per element, centred and scaled to fit a sphere of radius 1.
export function buildGeometry(shape, seed) {
  const def = SHAPES[shape] || SHAPES.bubbles;
  const parts = def.build(rng((seed | 0) * 7919 + 13)).map(g => {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  });
  const geo = parts.length > 1 ? mergeGeometries(parts) : parts[0];
  geo.computeBoundingSphere();
  const { center, radius } = geo.boundingSphere;
  geo.translate(-center.x, -center.y, -center.z);
  geo.scale(1 / radius, 1 / radius, 1 / radius);
  return geo;
}

// A chosen colour is the brightest the surface ever gets. Real objects are a bit darker than that and get
// their brightness from light, which is what gives them a lit side and a deeper, richer shaded side.
function body(c, k = 0.9) {
  const col = new THREE.Color(c), h = {}; col.getHSL(h);
  return col.setHSL(h.h, Math.min(1, h.s * 1.15), h.l).multiplyScalar(k); // pushed a little richer than the swatch
}

// Fur: thousands of thin, tapered strands growing out of the surface. Each strand leans a little, bends and
// droops, and goes from dark at the root to light at the tip. The shape underneath is drawn dark, like an undercoat.
const FUR_LENGTH = 0.3;
export function furGeometry(geo, count, seed = 1) {
  const r = rng(seed * 131 + 7), P = geo.attributes.position, N = geo.attributes.normal, tris = P.count / 3;
  const area = new Float32Array(tris), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), ab = V(0, 0, 0), ac = V(0, 0, 0);
  let total = 0, vol = 0;
  for (let i = 0; i < tris; i++) {
    a.fromBufferAttribute(P, i * 3); b.fromBufferAttribute(P, i * 3 + 1); c.fromBufferAttribute(P, i * 3 + 2);
    total += ab.subVectors(b, a).cross(ac.subVectors(c, a)).length(); area[i] = total;
    vol += a.dot(ac.crossVectors(b, c)) / 6;
  }
  // How chunky the shape is (1 = a ball, small = thin arms or spikes). Thin shapes get a shorter, tighter coat,
  // so the fur follows the shape instead of swallowing it.
  const chunky = Math.min(1, Math.max(0.3, 6 * Math.abs(vol) / total / 0.5)), spread = 0.25 + 0.25 * chunky;
  const pos = new Float32Array(count * 15), nor = new Float32Array(count * 15), col = new Float32Array(count * 15), idx = new Uint32Array(count * 9);
  const width = 0.8 / Math.sqrt(count) * (0.75 + 0.25 * chunky); // fewer strands are drawn thicker, so the coat stays full
  const p = V(0, 0, 0), n = V(0, 0, 0), d = V(0, 0, 0), side = V(0, 0, 0), q = V(0, 0, 0), na = V(0, 0, 0), nb = V(0, 0, 0), nc = V(0, 0, 0);
  for (let k = 0; k < count; k++) {
    // pick a triangle by area, then a random point on it
    const t = r() * total; let lo = 0, hi = tris - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (area[m] < t) lo = m + 1; else hi = m; }
    let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    a.fromBufferAttribute(P, lo * 3); b.fromBufferAttribute(P, lo * 3 + 1); c.fromBufferAttribute(P, lo * 3 + 2);
    na.fromBufferAttribute(N, lo * 3); nb.fromBufferAttribute(N, lo * 3 + 1); nc.fromBufferAttribute(N, lo * 3 + 2);
    p.copy(a).addScaledVector(ab.subVectors(b, a), u).addScaledVector(ac.subVectors(c, a), v);
    n.copy(na).addScaledVector(ab.subVectors(nb, na), u).addScaledVector(ac.subVectors(nc, na), v).normalize();
    // strands near each other lean the same way (combed), with a little scatter of their own
    d.set(Math.sin(p.y * 4 + p.z * 3), Math.sin(p.z * 4 + p.x * 3) - 0.35, Math.sin(p.x * 4 + p.y * 3)).multiplyScalar(0.3);
    d.x += (r() - 0.5) * spread; d.y += (r() - 0.5) * spread; d.z += (r() - 0.5) * spread; d.multiplyScalar(0.4 + 0.6 * chunky).add(n).normalize();
    side.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(d).normalize().multiplyScalar(width);
    const len = FUR_LENGTH * chunky * (0.6 + 0.4 * r()), tone = 0.82 + 0.3 * r(), o = k * 15;
    const put = (i, x, y, z, shade) => { pos[o + i * 3] = x; pos[o + i * 3 + 1] = y; pos[o + i * 3 + 2] = z; nor[o + i * 3] = n.x; nor[o + i * 3 + 1] = n.y; nor[o + i * 3 + 2] = n.z; col[o + i * 3] = col[o + i * 3 + 1] = col[o + i * 3 + 2] = shade * tone; };
    put(0, p.x - side.x, p.y - side.y, p.z - side.z, 0.62); put(1, p.x + side.x, p.y + side.y, p.z + side.z, 0.62);
    q.copy(p).addScaledVector(d, len * 0.55); q.y -= len * 0.05;
    put(2, q.x - side.x * 0.6, q.y - side.y * 0.6, q.z - side.z * 0.6, 1.0); put(3, q.x + side.x * 0.6, q.y + side.y * 0.6, q.z + side.z * 0.6, 1.0);
    q.copy(p).addScaledVector(d, len).addScaledVector(n, -len * 0.12); q.y -= len * 0.22;
    put(4, q.x, q.y, q.z, 1.3);
    const v0 = k * 5; idx.set([v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2, v0 + 2, v0 + 3, v0 + 4], k * 9);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
function furMaterial(color) {
  const base = new THREE.MeshStandardMaterial({ color: body(color, 0.55), roughness: 1 });
  base.userData.strand = new THREE.MeshStandardMaterial({ color: body(color, 1), roughness: 0.8, vertexColors: true, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.22 });
  return base;
}

// Glass: see-through tinted resin, built from three calm layers instead of the renderer's refraction pass (which
// flickered as pieces moved). The back wall is drawn first, glowing softly with the colour; the front wall goes
// on top, clear in the middle and more solid and reflective toward the edges, the way thick glass looks.
function glassMaterial(c) {
  const edgeAlpha = (lo, hi) => sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.6);
      diffuseColor.a = mix(${lo}, ${hi}, rim); diffuseColor.rgb *= 1.0 - 0.5 * rim;`);
  };
  const m = new THREE.MeshPhysicalMaterial({ color: body(c, 0.78), transparent: true, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.9, emissive: c, emissiveIntensity: 0.05 });
  m.onBeforeCompile = edgeAlpha('0.84', '1.0'); m.customProgramCacheKey = () => 'glass-front';
  const inner = new THREE.MeshPhysicalMaterial({ color: body(c, 0.5), side: THREE.BackSide, transparent: true, roughness: 0.2, envMapIntensity: 1.0, emissive: c, emissiveIntensity: 0.14 });
  inner.onBeforeCompile = edgeAlpha('0.85', '1.0'); inner.customProgramCacheKey = () => 'glass-back';
  inner.userData.renderOrder = -1;
  // A last layer adds only the reflections, at full strength, so the surface still gleams where it is see-through.
  const shine = new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 0.05, envMapIntensity: 0.16, specularIntensity: 1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  shine.userData.renderOrder = 1;
  m.userData.fur = [inner, shine]; m.userData.glass = true;
  return m;
}

// Gradient chrome: polished metal whose colour flows from a deeper shade at the bottom to a brighter neighbouring
// hue at the top, with a third, lighter hue catching on the edges, like anodised or holographic metal.
function gradientChrome(c) {
  const hsl = {}; new THREE.Color(c).getHSL(hsl);
  const shade = (dh, s, l) => new THREE.Color().setHSL((hsl.h + dh + 1) % 1, Math.min(1, hsl.s * s), Math.min(0.92, Math.max(0.08, hsl.l * l)));
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 1, roughness: 0.18, envMapIntensity: 1.6, clearcoat: 0.5, clearcoatRoughness: 0.14, emissive: c, emissiveIntensity: 0.22 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uA = { value: shade(-0.08, 1.2, 0.62) }; sh.uniforms.uB = { value: shade(0.1, 1.2, 1.0) }; sh.uniforms.uC = { value: shade(0.22, 1.1, 1.2) };
    sh.vertexShader = 'varying vec3 vObj;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = 'uniform vec3 uA;\nuniform vec3 uB;\nuniform vec3 uC;\nvarying vec3 vObj;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float flow = smoothstep(0.0, 1.0, vObj.y * 0.5 + 0.5 + 0.16 * sin(vObj.x * 2.4 + vObj.z * 1.7));
      float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0);
      diffuseColor.rgb = mix(mix(uA, uB, flow), uC, edge * 0.5);`);
  };
  m.customProgramCacheKey = () => 'gradchrome';
  return m;
}

export const SURFACES = {
  // Glossy = moulded plastic: a soft body colour under a sharp clear coat.
  glossy: { label: 'Glossy', make: c => new THREE.MeshPhysicalMaterial({ color: body(c, 1), roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.03, emissive: c, emissiveIntensity: 0.3, envMapIntensity: 0.55 }) },
  glass: { label: 'Glass', make: c => glassMaterial(c) },
  // Satin = silicone rubber: no sharp reflections, just a wide soft sheen.
  satin: { label: 'Satin', make: c => new THREE.MeshPhysicalMaterial({ color: body(c), roughness: 0.62, sheen: 0.7, sheenRoughness: 0.35, sheenColor: new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.3), emissive: c, emissiveIntensity: 0.12 }) },
  matte: { label: 'Matte', make: c => new THREE.MeshStandardMaterial({ color: body(c), roughness: 0.95, metalness: 0, emissive: c, emissiveIntensity: 0.12 }) },
  gradient: { label: 'Gradient chrome', make: c => gradientChrome(c) },
  fur: { label: 'Fur', make: c => furMaterial(c) },
  // Chrome = coloured mirror: the full colour tints every reflection, with a clear coat on top for white glints.
  chrome: { label: 'Chrome', make: c => new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: 0.16, envMapIntensity: 1.5, clearcoat: 0.5, clearcoatRoughness: 0.14, emissive: c, emissiveIntensity: 0.18 }) }
};
// Living shapes: a shape with `morph: <amount>` slowly swells, ripples and shifts within itself, like something
// soft, instead of staying rigid. 1 is the pebble's full amount; smaller numbers are gentler. Works with every
// surface. `time` is a shared { value } the stage advances each frame.
export function addMorph(material, time, amount = 1) {
  const all = [material, ...(material.userData.fur || [])].concat(material.userData.strand || []);
  all.forEach(m => {
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      sh.uniforms.uMorphT = time; sh.uniforms.uMorphA = { value: amount };
      sh.vertexShader = 'uniform float uMorphT;\nuniform float uMorphA;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        // swell in and out along the surface...
        transformed += normalize(normal) * uMorphA * (sin(position.x * 2.2 + uMorphT * 1.1 + sin(position.y * 1.7 + uMorphT * 0.7)) * 0.1
          + sin(position.z * 2.6 - uMorphT * 0.9 + position.y * 1.3) * 0.07);
        // ...and drift sideways, so neighbouring parts (petals, bubbles, arms) move against each other
        transformed += uMorphA * 0.09 * vec3(sin(position.y * 2.4 + uMorphT * 0.8), sin(position.z * 2.1 + uMorphT * 1.0 + 1.7), sin(position.x * 2.3 + uMorphT * 0.9 + 3.1));`);
    };
    m.customProgramCacheKey = () => key + '+morph';
  });
}

// On a dark background the bright studio light reflected along each piece's edge shows up as a pale outline.
// RIM.value (0 to 1, set by the stage from the background colour) fades that edge back to the piece's own colour.
export const RIM = { value: 0 };
function cutRim(material) {
  [material, ...(material.userData.fur || [])].concat(material.userData.strand || []).forEach(m => {
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      sh.uniforms.uRim = RIM;
      sh.fragmentShader = 'uniform float uRim;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
        float rimEdge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.5);
        outgoingLight = mix(outgoingLight, diffuseColor.rgb * 0.7 + totalEmissiveRadiance, rimEdge * uRim);
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => key + '+rim';
  });
  return material;
}
export function makeMaterial(surface, color) { return cutRim((SURFACES[surface] || SURFACES.glossy).make(color)); }

// Animation styles. g = the element, t = time in seconds (already multiplied by speed), k = strength 0..1.
// Keeps an ever-growing turn within one revolution, so fading an animation in or out never unwinds many spins.
const turn = a => a % (Math.PI * 2);
export const ANIMS = {
  spin: { label: 'Spin', fn: (g, t, k) => { g.rotation.y = turn(t * 0.9) * k; } },
  tumble: { label: 'Tumble', fn: (g, t, k) => { g.rotation.x = turn(t * 0.7) * k; g.rotation.y = turn(t * 0.5) * k; } },
  wobble: { label: 'Wobble', fn: (g, t, k) => { g.rotation.z = Math.sin(t * 2) * 0.35 * k; g.rotation.y = Math.sin(t * 1.3) * 0.45 * k; } },
  float: { label: 'Float', fn: (g, t, k) => { g.position.y = Math.sin(t * 1.2) * 0.22 * k; g.rotation.y = Math.sin(t * 0.6) * 0.5 * k; } },
  bounce: { label: 'Bounce', fn: (g, t, k) => { const b = Math.abs(Math.sin(t * 2.4)); g.position.y = (b * 0.6 - 0.25) * k; const sq = 1 - (1 - b) * 0.22 * k; g.scale.set(2 - sq, sq, 2 - sq); } },
  pulse: { label: 'Pulse', fn: (g, t, k) => { g.scale.setScalar(1 + Math.sin(t * 3) * 0.1 * k); g.rotation.y = turn(t * 0.3) * k; } },
  swing: { label: 'Swing', fn: (g, t, k) => { g.rotation.z = Math.sin(t * 1.8) * 0.6 * k; } },
  jelly: { label: 'Jelly', fn: (g, t, k) => { const s = Math.sin(t * 3.2) * 0.14 * k; g.scale.set(1 + s, 1 - s, 1 + s); g.rotation.y = turn(t * 0.25) * k; } },
  orbit: { label: 'Orbit', fn: (g, t, k) => { g.position.set(Math.cos(t * 1.4) * 0.25 * k, Math.sin(t * 1.4) * 0.25 * k, 0); g.rotation.y = turn(t * 0.6) * k; } },
  flip: { label: 'Flip', fn: (g, t, k) => { const c = t * 0.5 % 1, e = c < 0.5 ? 0 : (1 - Math.cos((c - 0.5) * 2 * Math.PI)) / 2; g.rotation.x = e * Math.PI * 2 * k; } },
  still: { label: 'Still', fn: () => {} }
};
export function applyAnim(g, style, t, k) {
  g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.set(1, 1, 1);
  (ANIMS[style] || ANIMS.spin).fn(g, t, k);
}

// The studio the surfaces reflect: a soft grey room, big softboxes with feathered edges (so highlights fade out
// the way they do in a product photo), and dark cards for chrome and glass.
export function studioEnv(renderer) {
  const s = new THREE.Scene();
  const cv = document.createElement('canvas'); cv.width = 8; cv.height = 256;
  const g = cv.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
  [[0, '#f2f2f2'], [0.35, '#c4c6ca'], [0.55, '#a2a4a9'], [0.75, '#b4b5b8'], [1, '#d2d2d2']].forEach(([o, c]) => grad.addColorStop(o, c));
  g.fillStyle = grad; g.fillRect(0, 0, 8, 256);
  const room = new THREE.CanvasTexture(cv); room.colorSpace = THREE.SRGBColorSpace;
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.MeshBasicMaterial({ map: room, side: THREE.BackSide })));
  // feathered square: solid in the middle, fading to nothing at the edge
  const fc = document.createElement('canvas'); fc.width = fc.height = 64;
  const fx = fc.getContext('2d'), img = fx.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const e = Math.min(x, y, 63 - x, 63 - y) / 14, a = Math.min(1, e); img.data.set([255, 255, 255, 255 * a * a * (3 - 2 * a)], (y * 64 + x) * 4);
  }
  fx.putImageData(img, 0, 0);
  const feather = new THREE.CanvasTexture(fc);
  const panel = (x, y, z, w, h, i, soft = true) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: THREE.DoubleSide, map: soft ? feather : null, transparent: soft, depthWrite: false }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  panel(-8, 0, 1, 5, 9, 0.03); panel(8, -2, -2, 5, 8, 0.03); panel(0, -1, 9, 3.5, 3.5, 0.08);
  panel(-4, 6.5, 5, 9, 9, 3.6); panel(6.5, 3, 3, 3, 8, 2.2); panel(0, 4, -8, 10, 4, 1.6);
  return new THREE.PMREMGenerator(renderer).fromScene(s, 0.06).texture;
}

export function starterLibrary() {
  const e = (name, shape, color, surface, anim, seed = 1) => ({ id: 'e' + Math.random().toString(36).slice(2, 9), name, shape, seed, color, surface, anim, speed: 1 });
  return {
    version: 1, background: '#FAFAF8', ball: '#6B3BFF',
    elements: [
      e('Bubbles', 'bubbles', '#FFC400', 'glossy', 'spin'), e('Pebble', 'pebble', '#6B3BFF', 'glass', 'wobble'),
      e('Pixels', 'pixel', '#FF7A1A', 'matte', 'tumble'), e('Burst', 'burst', '#FF3B5C', 'glossy', 'spin'),
      e('Chain', 'chain', '#FF4FD0', 'satin', 'swing'), e('Splash', 'spiky', '#1E8BFF', 'chrome', 'tumble'),
      e('Star', 'star', '#FFC400', 'satin', 'pulse'), e('Heart', 'heart', '#FF3B5C', 'glass', 'jelly'),
      e('Flower', 'flower', '#FF4FD0', 'glossy', 'spin'), e('Ring', 'ring', '#00C2A8', 'glass', 'tumble'),
      e('Toggle', 'toggle', '#2FD14B', 'glossy', 'wobble'), e('Cursor', 'cursor', '#16181D', 'matte', 'float'),
      e('Button', 'button', '#1E8BFF', 'satin', 'flip'), e('Chat', 'chat', '#00C2A8', 'matte', 'bounce'),
      e('Plus', 'cross', '#2FD14B', 'matte', 'spin'), e('Cube', 'cube', '#FF7A1A', 'glass', 'orbit')
    ]
  };
}
