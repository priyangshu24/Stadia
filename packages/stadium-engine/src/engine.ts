// @ts-nocheck — straight port of the STADIA 3D prototype (stadia-3d/index.html, three r128), kept close to
// the original for traceability. Entry points: buildLayout(key), createEngine(container, callbacks); React wrapper: ./stadia3d-view.tsx.
/*
 * Changes from the prototype:
 *  - three r187: colour management (Color(hex) is already linear), outputColorSpace/colorSpace instead of
 *    encodings, physical light units (legacy intensities × π), OrbitControls from three/examples/jsm.
 *  - No random sold/held seats, no "Book selected", no "simulate live updates": seat state, selection and
 *    prices come from the app (demo data is labelled there). Scoreboards show STADIA branding, not a score.
 *  - Seats are exported as a GeneratedLayout so the explorer, 2D map, pricing and seat metrics work on them.
 *  - Camera modes are driven by the explorer's commands; hover/click/preview are callbacks.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const TAU = Math.PI * 2, V3 = THREE.Vector3, K = (x) => new THREE.Color(x), PI = Math.PI;
const hsh = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const pad = (n, l) => String(n).padStart(l, "0");
const NB = 40, EYE = 1.2, AISLE = 1.1, TN = { L: "Lower", M: "Middle", U: "Upper", T: "Top", H: "Hospitality" };
export const TIER_NAMES = TN;

function mk(a) {
  let prev = null;
  return a.map((s) => {
    const c = s[0], Hh = c == "H", t = { c, rows: Hh ? 2 : s[1], rise: Hh ? 0.5 : s[2], tread: Hh ? 1.1 : 0.8, w: Hh ? 0.62 : 0.5 };
    if (!prev) { t.d0 = 2; t.h0 = 0.9; } else if (Hh) { t.d0 = prev.d1 + 0.4; t.h0 = prev.top + 1.5; } else if (prev.c == "H") { t.d0 = prev.d1 + 0.6; t.h0 = prev.top + 4.6; } else { t.d0 = prev.d1 - 1.6; t.h0 = prev.top + 3.4; }
    t.d1 = t.d0 + t.tread * t.rows; t.top = t.h0 + t.rise * (t.rows - 1); t.par = prev ? 1 : 0; t.vom = t.rows >= 14 ? Math.floor(t.rows * 0.45) : -9; prev = t; return t;
  });
}
const BLUE = K(0x004d98), GAR = K(0xa50044), NAVY = K(0x14264f), RED = K(0xd0101f), DRED = K(0x9e0f24), SRED = K(0xda121a), WHT = K(0xf2f2ef), YEL = K(0xfdd000), BYEL = K(0xfde100), BLK = K(0x1a1a1a), ORG = K(0xf07d1a), GRN = K(0x23924a), BL2 = K(0x1f5fbf), RMB = K(0x1c4fa0), SKB = K(0x3f8fd6), DGR = K(0x3d4147), DBL = K(0x12295a), LFC = K(0xc8102e), MUR = K(0xda291c), FCB = K(0xdc052d), AZR = K(0xe30613), AUR = K(0x1d8a5a), AUR2 = K(0x146b45), MAR = K(0x1f6fb2);

/* ---------------- bowl geometry (superellipse) ---------------- */
let Geo, SIDE;
function makeGeo(B) {
  const e = 2 / B.n, M = 4000, ts = new Float64Array(M + 1), ls = new Float64Array(M + 1);
  const P = (t, d) => { const c = Math.cos(t), s = Math.sin(t); return [(B.AX + d) * Math.sign(c) * Math.pow(Math.abs(c), e), (B.AZ + d) * Math.sign(s) * Math.pow(Math.abs(s), e)]; };
  let acc = 0, pv = P(0, 0);
  for (let i = 0; i <= M; i++) { const t = (i / M) * TAU, q = P(t, 0); acc += Math.hypot(q[0] - pv[0], q[1] - pv[1]); ls[i] = acc; ts[i] = t; pv = q; }
  for (let i = 0; i <= M; i++) ls[i] /= acc;
  const T = (u) => { u -= Math.floor(u); let lo = 0, hi = M; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ls[m] < u) lo = m; else hi = m; } return ts[lo] + (ts[hi] - ts[lo]) * ((u - ls[lo]) / (ls[hi] - ls[lo] || 1)); };
  const pt = (u, d) => P(T(u), d), QC = ls[M / 8], cw = 0.03;
  SIDE = { S: [QC + cw, 0.5 - QC - cw], W: [0.5 - QC + cw, 0.5 + QC - cw], N: [0.5 + QC + cw, 1 - QC - cw], E: [-(QC - cw), QC - cw] };
  return { P, T, pt, QC, stand: (u) => { u -= Math.floor(u); return u < QC - cw || u >= 1 - QC + cw ? "E" : u < QC + cw ? "SE" : u < 0.5 - QC - cw ? "S" : u < 0.5 - QC + cw ? "SW" : u < 0.5 + QC - cw ? "W" : u < 0.5 + QC + cw ? "NW" : u < 1 - QC - cw ? "N" : "NE"; } };
}

/** Seat lettering mask (rasterised text). Server-side (no canvas) → no lettering, same seats. */
function txt(str, w, h) {
  if (typeof document === "undefined") return () => false;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.font = "bold " + h + "px Arial, sans-serif"; x.textBaseline = "middle"; x.textAlign = "center"; x.fillText(str, w / 2, h / 2 + 1, w - 2);
  const d = x.getImageData(0, 0, w, h).data;
  return (fx, fy) => fx >= 0 && fx < 1 && fy >= 0 && fy < 1 && d[(Math.floor(fy * h) * w + Math.floor(fx * w)) * 4 + 3] > 90;
}
const Lt = (str, side, tc, base, ink) => { const f = txt(str, 150, 12), a = SIDE[side][0], b = SIDE[side][1]; return (s) => { if (s.c !== tc) return base(s); const u = side == "E" && s.u > 0.5 ? s.u - 1 : s.u, x = ((u - a) / (b - a) - 0.08) / 0.84, y = (1 - (s.r + 0.5) / s.n) * 1.3 - 0.15; return f(x, y) ? ink : base(s); }; };

/* ---------------- render helpers (module state of the single live engine) ---------------- */
let R, S, Mt, MC = {}, ST, RF, EX, WK, SEATS, ROOT, OCCS = [], OCCL = [], NF = [], RTP = [], CFG, roofClosedState = false, needRender = () => {};
const WH = new THREE.Color(1, 1, 1), DM = new THREE.Object3D(), UB = new THREE.BoxGeometry(1, 1, 1);
const SM = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: K(c), roughness: 0.9, side: THREE.DoubleSide }, o || {}));
const MM = (c, o) => { const k = c + JSON.stringify(o || {}); return MC[k] || (MC[k] = SM(c, o)); };
function sweep(prof, cf, u0, u1, n, hOff) {
  u0 = u0 || 0; u1 = u1 === undefined ? 1 : u1; n = n || Math.max(8, Math.round(320 * (u1 - u0)));
  const m = prof.length, pts = [], pos = [], col = [];
  for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n, t = Geo.T(u), row = []; for (let j = 0; j < m; j++) { const q = Geo.P(t, prof[j][0]); row.push([q[0], prof[j][1] + (hOff ? hOff(u, j) : 0), q[1]]); } pts.push(row); }
  for (let i = 0; i < n; i++) {
    const um = u0 + ((u1 - u0) * (i + 0.5)) / n;
    for (let j = 0; j < m - 1; j++) {
      const c = cf ? cf(um, j) : WH, a = pts[i][j], b = pts[i + 1][j], e = pts[i + 1][j + 1], d = pts[i][j + 1];
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2], b[0], b[1], b[2], e[0], e[1], e[2], d[0], d[1], d[2]);
      for (let q = 0; q < 6; q++) col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
function add(g, geo, mat, cast) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast !== false; m.receiveShadow = true; g.add(m); return m; }
function box(g, w, h, d, x, y, z, mat, ry) { const m = new THREE.Mesh(UB, mat); m.scale.set(w, h, d); m.position.set(x, y, z); if (ry) m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; }
function cyl(g, x, z, r, h, mat) { const m = add(g, new THREE.CylinderGeometry(r, r, h, 20), mat); m.position.set(x, h / 2, z); return m; }
function helix(g, x, z, r, h, turns, mat) { const p = []; for (let i = 0; i <= 200; i++) { const a = (i / 200) * TAU * turns; p.push(new V3(x + r * Math.cos(a), (i / 200) * h, z + r * Math.sin(a))); } add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 220, 1, 6, false), mat); }
function bars(g, L, w, mat) {
  if (!L.length) return;
  const im = new THREE.InstancedMesh(UB, mat, L.length);
  L.forEach((b, i) => { DM.position.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2); DM.rotation.set(0, 0, 0); DM.scale.set(1, 1, 1); DM.lookAt(b[3], b[4], b[5]); DM.scale.set(b[6] || w, b[7] || b[6] || w, Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2])); DM.updateMatrix(); im.setMatrixAt(i, DM.matrix); });
  im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.raycast = () => {}; g.add(im);
}
function posts(g, d, h, n, w, dp, mat, y0, u0, u1) {
  u0 = u0 || 0; u1 = u1 === undefined ? 1 : u1;
  const im = new THREE.InstancedMesh(UB, mat, n);
  for (let i = 0; i < n; i++) { const u = u0 + ((u1 - u0) * (i + 0.5)) / n, q = Geo.pt(u, d), a = Geo.pt(u - 0.0005, d), b = Geo.pt(u + 0.0005, d); DM.position.set(q[0], (y0 || 0) + h / 2, q[1]); DM.rotation.set(0, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), 0); DM.scale.set(w, h, dp); DM.updateMatrix(); im.setMatrixAt(i, DM.matrix); }
  im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.raycast = () => {}; g.add(im);
}
function cap(g, pr, u, mat) {
  const t = Geo.T(u), v = pr.map((p) => { const q = Geo.P(t, p[0]); return [q[0], p[1], q[1]]; }), pos = [];
  for (let i = 1; i < v.length - 1; i++) pos.push(v[0][0], v[0][1], v[0][2], v[i][0], v[i][1], v[i][2], v[i + 1][0], v[i + 1][1], v[i + 1][2]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); add(g, geo, mat);
}
function crane(g, x, z, rot, h) {
  const c = new THREE.Group(), Yl = MM(0xe2b021);
  box(c, 2.2, h, 2.2, 0, h / 2, 0, Yl); box(c, 64, 1.8, 1.8, 20, h, 0, Yl); box(c, 6, 4, 4, -10, h - 2, 0, Mt.dark); box(c, 2, 7, 2, 0, h + 3.5, 0, Yl);
  bars(c, [[0, h + 7, 0, 50, h + 0.9, 0], [0, h + 7, 0, -11, h + 0.9, 0], [34, h, 0, 34, h - 30, 0]], 0.18, Mt.dark);
  c.position.set(x, 0, z); c.rotation.y = rot; g.add(c);
}
function initMaterials() {
  if (Mt) return;
  Mt = {
    vc: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, side: THREE.DoubleSide }),
    vcf: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide }),
    conc: SM(0xbdb8ad), concD: SM(0x8f8b83), steel: SM(0xdfe3e6, { metalness: 0.85, roughness: 0.38 }), steelD: SM(0x8a8d92, { metalness: 0.6, roughness: 0.5 }), dark: SM(0x1b1d21, { roughness: 0.6 }),
    glass: SM(0x9fc0d0, { transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.2, depthWrite: false }), glassO: SM(0x6f8ea3, { roughness: 0.12, metalness: 0.25 }),
    roofC: SM(0xdcebf2, { transparent: true, opacity: 0.4, roughness: 0.2, depthWrite: false }),
    plastic: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide }),
    fabric: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, side: THREE.DoubleSide }),
    lit: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.5, 1.3), side: THREE.DoubleSide }),
    led: new THREE.MeshStandardMaterial({ color: K(0x0e1426), emissive: K(0x2a56c8), emissiveIntensity: 0.9, side: THREE.DoubleSide }),
    brand: new THREE.MeshStandardMaterial({ color: K(0x111111), emissive: K(0x2a56c8), emissiveIntensity: 0.75, side: THREE.DoubleSide }),
    lounge: new THREE.MeshStandardMaterial({ color: K(0x6b5236), emissive: K(0xffb866), emissiveIntensity: 0.15, side: THREE.DoubleSide }),
    white: SM(0xf2f3f4, { roughness: 0.5 }),
  };
}

/* ---------------- seat geometry (near: shaped seat, VIP armchair; far: 4-triangle card) ---------------- */
function mergeParts(parts) {
  const p = [], n = [], c = [];
  parts.forEach((a) => { const g = a[0].toNonIndexed(), P_ = g.attributes.position.array, N_ = g.attributes.normal.array, k = a[1] === undefined ? 1 : a[1]; for (let i = 0; i < P_.length; i++) { p.push(P_[i]); n.push(N_[i]); c.push(k); } });
  const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); o.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); return o;
}
let SeatGeo;
function seatGeo() {
  if (SeatGeo) return SeatGeo;
  const far = new THREE.BufferGeometry();
  far.setAttribute("position", new THREE.Float32BufferAttribute([-0.22, 0.42, -0.18, 0.22, 0.42, 0.2, 0.22, 0.42, -0.18, -0.22, 0.42, -0.18, -0.22, 0.42, 0.2, 0.22, 0.42, 0.2, -0.22, 0.42, -0.2, 0.22, 0.42, -0.2, 0.22, 0.86, -0.25, -0.22, 0.42, -0.2, 0.22, 0.86, -0.25, -0.22, 0.86, -0.25], 3));
  far.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0.1, 1, 0, 0.1, 1, 0, 0.1, 1, 0, 0.1, 1, 0, 0.1, 1, 0, 0.1, 1], 3));
  far.setAttribute("color", new THREE.Float32BufferAttribute(new Array(36).fill(1), 3));
  const bend = (g, f) => { const a = g.attributes.position; for (let i = 0; i < a.count; i++) f(a, i); return g; };
  const near = (vip) => {
    const pan = bend(new THREE.BoxGeometry(0.44, vip ? 0.09 : 0.05, 0.4, 6, 1, 2), (a, i) => { const x = a.getX(i) / 0.22, z = a.getZ(i); a.setY(i, a.getY(i) + 0.03 * x * x - 0.015 - (z > 0.1 ? (z - 0.1) * (z - 0.1) * 2 : 0)); }).translate(0, 0.42, 0);
    const back = bend(new THREE.BoxGeometry(0.44, 0.44, vip ? 0.07 : 0.04, 6, 3, 1), (a, i) => { const x = a.getX(i) / 0.22; a.setZ(i, a.getZ(i) + 0.05 * x * x); }).rotateX(-0.14).translate(0, 0.68, -0.22);
    const parts = [[pan], [back], [new THREE.BoxGeometry(0.03, 0.3, 0.3).translate(-0.2, 0.26, -0.05), 0.18], [new THREE.BoxGeometry(0.03, 0.3, 0.3).translate(0.2, 0.26, -0.05), 0.18], [new THREE.BoxGeometry(0.5, 0.06, 0.08).translate(0, 0.13, -0.14), 0.18], [new THREE.BoxGeometry(0.07, 0.13, 0.12).translate(0, 0.07, -0.27), 0.18]];
    if (vip) parts.push([new THREE.BoxGeometry(0.05, 0.04, 0.34).translate(-0.25, 0.62, -0.02), 0.3], [new THREE.BoxGeometry(0.05, 0.04, 0.34).translate(0.25, 0.62, -0.02), 0.3], [new THREE.BoxGeometry(0.03, 0.2, 0.04).translate(-0.25, 0.52, 0.1), 0.18], [new THREE.BoxGeometry(0.03, 0.2, 0.04).translate(0.25, 0.52, 0.1), 0.18], [new THREE.CylinderGeometry(0.045, 0.04, 0.07, 10, 1, true).translate(0.25, 0.61, 0.2), 0.12]);
    return mergeParts(parts);
  };
  SeatGeo = { far, std: near(false), vip: near(true) };
  return SeatGeo;
}

/* ---------------- stadium definitions (from the prototype; app venue keys) ---------------- */
const STAND_NAMES = { N: "North Stand", S: "South Stand", E: "East Stand", W: "West Stand", NE: "North-East corner", NW: "North-West corner", SE: "South-East corner", SW: "South-West corner" };
const D = {
  "camp-nou": {
    code: "CNU", nm: "Spotify Camp Nou", bowl: { AX: 64, AZ: 46, n: 3.2 }, R: 82, brand: 0xa50044, works: 1,
    names: { N: "Tribuna (Main)", S: "Lateral (East)", E: "Gol Sud", W: "Gol Nord" },
    tiers: () => ({ A: mk([["L", 32, 0.33], ["M", 26, 0.5], ["H"], ["U", 22, 0.62]]) }), has: (s) => s.c != "U" || (s.z < -12 && s.b % 3 != 0),
    pal() {
      const mo = (s) => (((s.b >> 1) + Math.floor(s.r / 6)) % 2 ? GAR : BLUE), m2 = (s) => (s.b % 5 == 0 ? GAR : BLUE), a = SIDE.N[0], b = SIDE.N[1];
      const cr = (base) => (s) => { const x = (s.u - a) / (b - a); if (x < 0.43 || x > 0.57) return base(s); const c = Math.floor(((x - 0.43) / 0.14) * 12), y = s.r / s.n; if (c == 0 || c == 11 || y < 0.08 || y > 0.92) return YEL; return y > 0.5 ? (c % 2 ? SRED : YEL) : c % 2 ? BLUE : GAR; };
      const mm = Lt("MÉS QUE UN CLUB", "S", "M", cr(m2), YEL), uu = cr((s) => (s.b % 2 ? SRED : YEL));
      return (s) => (s.c == "U" ? uu(s) : s.c == "M" ? mm(s) : s.c == "H" ? DGR : mo(s));
    },
    ext(run) {
      const e = run.back + 5, U = run.tiers[3];
      run.slabs.concat([U.top - 4]).forEach((y) => add(EX, sweep([[e + 0.1, y - 0.8], [e + 0.1, y + 0.6]], (u) => { const h = hsh(Math.floor(u * 110), y); return h < 0.42 ? NAVY : h < 0.84 ? GAR : BLUE; }, 0, 1, 440), Mt.vcf));
      posts(EX, e - 0.6, U.top, 64, 1, 1.3, Mt.conc);
      posts(RF, e + 2, U.top + 9, 48, 2, 2.8, Mt.conc); add(RF, sweep([[e - 1, U.top + 7.5], [e + 5, U.top + 7.5], [e + 5, U.top + 11], [e - 1, U.top + 11], [e - 1, U.top + 7.5]], null, 0.02, 0.995), Mt.steelD);
      const L = []; for (let i = 0; i < 150; i++) { const u = i / 150, a = Geo.pt(u, U.d0 + 4), b = Geo.pt(u + 1 / 150, U.d0 + 4); [4, 9, 14].forEach((o) => { const q = Geo.pt(u, U.d0 + o); L.push([q[0], U.h0 + o * 0.78, q[1], q[0], U.top + 6, q[1]]); }); [U.top - 2, U.top + 2, U.top + 6].forEach((y) => L.push([a[0], y, a[1], b[0], y, b[1]])); }
      bars(WK, L, 0.22, MM(0xc98a2e));
      crane(WK, -165, 60, 0.5, 92); crane(WK, 140, -120, 2.4, 98); crane(WK, 50, 145, -1.9, 88); crane(WK, -80, -140, 1.1, 84);
    },
  },
  wembley: {
    code: "WEM", nm: "Wembley Stadium", bowl: { AX: 62, AZ: 44, n: 5 }, R: 74, brand: 0xd0101f,
    tiers: () => ({ A: mk([["L", 34, 0.3], ["M", 15, 0.42], ["H"], ["U", 26, 0.56]]) }), roof: { A: { di: 6, dout: 70, hi: 52, ho: 49, cl: 16 } },
    pal() { return (s) => (s.c == "M" ? DRED : s.c == "H" ? DGR : RED); },
    ext(run) {
      const p = [], L = [];
      for (let i = 0; i <= 40; i++) { const s = -1 + (2 * i) / 40, y = 133 * (1 - s * s), v = new V3(150 * s, y * Math.cos(0.38), -(30 + y * Math.sin(0.38))); p.push(v); if (i > 5 && i < 35 && i % 2 == 0) L.push([v.x, v.y, v.z, v.x * 0.42, 52.6, -50], [v.x, v.y, v.z, v.x * 0.55, 50.5, -(74 + (v.x * v.x) / 500)]); }
      const am = new THREE.MeshStandardMaterial({ color: K(0xfafafa), roughness: 0.4, emissive: K(0xffffff), emissiveIntensity: 0 }); NF.push((g) => (am.emissiveIntensity = g * 0.8));
      add(RF, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 160, 3.7, 12, false), am); bars(RF, L, 0.3, Mt.white);
      const f = add(EX, sweep([[run.back + 5, 0], [run.back + 5, 44]]), Mt.glassO); OCCL.push(f);
      [11, 22, 33, 43].forEach((y) => add(EX, sweep([[run.back + 5.3, y], [run.back + 5.3, y + 1.4]]), Mt.white)); posts(EX, run.back + 5.5, 45, 150, 0.4, 1.4, Mt.white);
    },
  },
  bernabeu: {
    code: "BER", nm: "Santiago Bernabéu", bowl: { AX: 60, AZ: 41.5, n: 5 }, R: 66, brand: 0x1c4fa0, rt: 1,
    names: { N: "Lateral Oeste (Castellana)", S: "Lateral Este", E: "Fondo Norte", W: "Fondo Sur" },
    tiers: () => ({ A: mk([["L", 22, 0.36], ["M", 14, 0.5], ["H"], ["U", 15, 0.58], ["T", 15, 0.64]]) }), roof: { A: { di: 0, dout: 60, hi: 57, ho: 59, cl: 0, col: 0xd9dde2 } },
    pal() { const b = (s) => (s.b % 8 == 0 ? DBL : RMB); return Lt("REAL MADRID", "S", "U", (s) => (s.c == "H" ? DGR : b(s)), WHT); },
    ext(run) {
      add(RF, sweep([[0.8, 51.5], [0.8, 55.5]]), Mt.led, false);
      RTP = []; for (let i = 0; i < 10; i++) RTP.push(box(RF, 11.9, 1.1, 85, 0, 59, 0, Mt.white)); setRt(roofClosedState);
      const e = run.back + 4.5, w = add(EX, sweep([[e, 0], [e, 56]]), MM(0x2c333b, { roughness: 0.4 })); OCCL.push(w);
      const sv = [K(0xd9dde2), K(0xc4c9cf), K(0xe6e9ec)];
      for (let k = 0; k < 17; k++) { const h = 2 + k * 3.2, bl = 5 * Math.sin((Math.PI * (h + 1)) / 58); add(EX, sweep([[e + 1 + bl, h], [e + 1.9 + bl, h + 2.4]], (u) => sv[Math.floor(hsh(Math.floor(u * 60), k) * 3)], 0, 1, 200, (u) => 2.2 * Math.sin(u * TAU * 3 + k * 0.5)), Mt.vcf); }
    },
  },
  "old-trafford": {
    code: "OTR", nm: "Old Trafford", bowl: { AX: 60, AZ: 41.5, n: 10 }, R: 66, brand: 0xda291c,
    names: { N: "Sir Alex Ferguson Stand", S: "Sir Bobby Charlton Stand", E: "East Stand", W: "Stretford End", NE: "North-East Quadrant", NW: "North-West Quadrant", SE: "South-East corner", SW: "South-West corner" },
    seg: (s) => (s == "N" ? "N" : s[0] == "S" ? "S" : s.indexOf("E") >= 0 ? "E" : "W"),
    tiers: () => ({ N: mk([["L", 24, 0.36], ["M", 12, 0.48], ["H"], ["U", 22, 0.6]]), E: mk([["L", 24, 0.36], ["U", 24, 0.52]]), W: mk([["L", 24, 0.36], ["U", 24, 0.52]]), S: mk([["L", 30, 0.36]]) }),
    roof: { N: { di: 3, dout: 57, hi: 46, ho: 44, cl: 8, fas: 0xda291c, ribs: 8 }, E: { di: 3, dout: 45, hi: 31, ho: 29.5, cl: 6, fas: 0xda291c, ribs: 5 }, W: { di: 3, dout: 45, hi: 31, ho: 29.5, cl: 6, fas: 0xda291c, ribs: 5 }, S: { di: 3, dout: 32, hi: 18.5, ho: 17.5, fas: 0xda291c } },
    wall: { N: 0x93392f, E: 0x6d8797, W: 0x93392f, S: 0x93392f },
    pal() { const r = (s) => (s.c == "H" ? DGR : MUR); return Lt("STRETFORD END", "W", "U", Lt("MANCHESTER UNITED", "N", "U", r, WHT), WHT); },
  },
  anfield: {
    code: "ANF", nm: "Anfield", bowl: { AX: 60, AZ: 41.5, n: 10 }, R: 64, brand: 0xc8102e,
    names: { S: "Main Stand", N: "Kenny Dalglish Stand", E: "The Kop", W: "Anfield Road Stand" },
    seg: (s) => (s.length == 1 ? s : null),
    tiers: () => ({ S: mk([["L", 22, 0.36], ["M", 10, 0.46], ["H"], ["U", 24, 0.6]]), N: mk([["L", 22, 0.36], ["U", 16, 0.5]]), E: mk([["L", 44, 0.42]]), W: mk([["L", 22, 0.36], ["U", 20, 0.55]]) }),
    roof: { S: { di: 3, dout: 55, hi: 46, ho: 44, cl: 8, ribs: 7, col: 0xc9cdd1 }, N: { di: 3, dout: 37, hi: 26, ho: 24.5, col: 0xb4b8bd, ribs: 3 }, E: { di: 3, dout: 43, hi: 26, ho: 24.5, col: 0xb4b8bd, fas: 0xc8102e, ribs: 3 }, W: { di: 3, dout: 41, hi: 30, ho: 28.5, cl: 5, col: 0xc9cdd1, ribs: 4 } },
    wall: { S: 0x9a3b30, N: 0x9a3b30, E: 0x9a3b30, W: 0xa8acb1 },
    pal() { return Lt("L.F.C.", "E", "L", (s) => (s.c == "M" ? DRED : s.c == "H" ? DGR : LFC), WHT); },
  },
  "allianz-arena": {
    code: "ALZ", nm: "Allianz Arena", bowl: { AX: 65, AZ: 47, n: 3 }, R: 70, brand: 0xdc052d,
    names: { N: "Osttribüne", S: "Westtribüne", E: "Südkurve", W: "Nordkurve" },
    tiers: () => ({ A: mk([["L", 26, 0.33], ["M", 16, 0.46], ["H"], ["U", 22, 0.6]]) }),
    pal() { return Lt("MIA SAN MIA", "N", "U", Lt("FC BAYERN MÜNCHEN", "S", "U", (s) => (s.c == "M" ? DRED : s.c == "H" ? DGR : FCB), WHT), WHT); },
    ext(run) {
      const am = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide, emissive: K(0xdc052d), emissiveIntensity: 0 }); NF.push((g) => (am.emissiveIntensity = g * 0.9));
      roofB(run, { di: 6, dout: 58, hi: 45, ho: 49, cl: 16, mat: am });
      const b = run.back, b0 = [[b + 4, 3], [b + 8, 11], [b + 10, 23], [b + 9, 35], [b + 6, 44], [b + 1.5, 49.5]], pr = [];
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) pr.push([b0[i][0] + ((b0[i + 1][0] - b0[i][0]) * j) / 3, b0[i][1] + ((b0[i + 1][1] - b0[i][1]) * j) / 3]);
      pr.push(b0[5]);
      const sh = [K(0xf8f9fb), K(0xe9edf1), K(0xdbe1e7)], f = add(EX, sweep(pr, (u, j) => sh[Math.floor(hsh(Math.floor(u * 120), j) * 3)], 0, 1, 240), am); OCCL.push(f);
      const L = []; for (let i = 0; i < 120; i++) for (let j = 0; j < pr.length - 1; j++) { const a = Geo.pt(i / 120, pr[j][0] + 0.15), c = Geo.pt((i + 1) / 120, pr[j + 1][0] + 0.15), d = Geo.pt((i + 1) / 120, pr[j][0] + 0.15), e = Geo.pt(i / 120, pr[j + 1][0] + 0.15); L.push([a[0], pr[j][1], a[1], c[0], pr[j + 1][1], c[1]], [d[0], pr[j][1], d[1], e[0], pr[j + 1][1], e[1]]); }
      bars(EX, L, 0.16, MM(0x9aa4ae)); add(EX, sweep([[b + 3.6, 0], [b + 3.6, 3]]), Mt.dark);
    },
  },
  "signal-iduna-park": {
    code: "SIP", nm: "Signal Iduna Park", bowl: { AX: 60, AZ: 41.5, n: 10 }, R: 60, brand: 0xfde100,
    names: { N: "Osttribüne", S: "Westtribüne (Main)", W: "Südtribüne", E: "Nordtribüne" },
    seg: (s) => (s == "W" ? "W" : "A"), tiers: () => ({ A: mk([["L", 24, 0.36], ["U", 26, 0.56]]), W: mk([["L", 48, 0.6]]) }),
    roof: { A: { di: 3, dout: 47, hi: 35, ho: 34, cl: 8, col: 0xcfd3d7, st: 0xfde100, fas: 0xfde100 }, W: { di: 3, dout: 47, hi: 35, ho: 34, cl: 8, col: 0xcfd3d7, st: 0xfde100, fas: 0xfde100 } },
    wall: { A: 0x50565d, W: 0x50565d },
    pal() { return Lt("BVB 09", "S", "U", Lt("BORUSSIA DORTMUND", "N", "U", (s) => (s.sc == "W" ? (s.r % 4 == 0 ? BYEL : DGR) : BYEL), BLK), BLK); },
    ext(run) {
      if (run.key != "A") return;
      const ym = MM(0xfde100, { roughness: 0.5 }), L = [];
      ["N", "S", "E", "W"].forEach((k) => { const a = SIDE[k]; [0.12, 0.88].forEach((f) => { const u = a[0] + (a[1] - a[0]) * f, q = Geo.pt(u, 54); box(RF, 2.2, 62, 2.2, q[0], 31, q[1], ym); [-0.03, 0, 0.03].forEach((o) => { const e = Geo.pt(u + o, 24); L.push([q[0], 61, q[1], e[0], 35, e[1]]); }); const e2 = Geo.pt(u, 46); L.push([q[0], 37, q[1], e2[0], 34.5, e2[1], 1.2, 1.6]); }); });
      bars(RF, L, 0.3, ym); [12, 26].forEach((h) => add(EX, sweep([[46.6, h], [46.6, h + 2.4]]), ym));
    },
  },
  "san-siro": {
    code: "SSI", nm: "San Siro (Giuseppe Meazza)", bowl: { AX: 60, AZ: 41.5, n: 4.5 }, R: 68, brand: 0xc0272d,
    names: { S: "Tribuna Rossa (West)", N: "Tribuna Arancio (East)", E: "Curva Nord", W: "Curva Sud" },
    seg: (s) => (s == "N" ? "B" : "A"), tiers: () => ({ A: mk([["L", 22, 0.36], ["M", 20, 0.5], ["U", 20, 0.62]]), B: mk([["L", 22, 0.36], ["M", 20, 0.5]]) }),
    roof: { A: { di: 2, dout: 55, hi: 47, ho: 48.5, st: 0xc0272d, clr: 1 }, B: { di: 2, dout: 55, hi: 47, ho: 48.5, st: 0xc0272d, clr: 1 } },
    pal() { return (s) => { const k = s.sc.length == 2 ? s.sc[1] : s.sc; return k == "S" ? RED : k == "N" ? ORG : k == "E" ? GRN : BL2; }; },
    ext(run) {
      const tw = MM(0xbab3a4), d = run.back + 5.5, Lr = [], n = Math.round(run.nb * 0.9);
      for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const u = run.u0 + ((run.u1 - run.u0) * (i + j)) / (n + 3), u2 = run.u0 + ((run.u1 - run.u0) * (i + j + 1)) / (n + 3), a = Geo.pt(u, d), b = Geo.pt(u2, d); Lr.push([a[0], 3 + j * 4.6, a[1], b[0], 3 + (j + 1) * 4.6, b[1], 1.6, 1.9]); }
      bars(EX, Lr, 1.6, tw);
      if (run.key != "A") return;
      const cs = [Geo.QC, 0.5 - Geo.QC, 0.5 + Geo.QC, 1 - Geo.QC].map((u) => Geo.pt(u, 52));
      cs.forEach((c) => { cyl(EX, c[0], c[1], 6, 58, tw); helix(EX, c[0], c[1], 7.6, 40, 6, tw); });
      [["N", [1 / 3, 2 / 3], 48], ["S", [0.25, 0.5, 0.75], 62], ["E", [0.5], 62], ["W", [0.5], 62]].forEach((a) => { const s = SIDE[a[0]]; a[1].forEach((f) => { const c = Geo.pt(s[0] + (s[1] - s[0]) * f, a[2]); cyl(EX, c[0], c[1], 4.6, 46, tw); helix(EX, c[0], c[1], 6.2, 44, 6, tw); }); });
      const rm = MM(0xc0272d, { roughness: 0.5 }), Lg = [];
      for (let i = 0; i < 4; i++) { const a = cs[i], b = cs[(i + 1) % 4]; Lg.push([a[0], 54, a[1], b[0], 54, b[1], 3.5, 6]); }
      [-45, -15, 15, 45].forEach((x) => Lg.push([x, 52.5, cs[0][1], x, 52.5, cs[3][1], 1.6, 2.6])); bars(RF, Lg, 2, rm);
    },
  },
  maracana: {
    code: "MRC", nm: "Maracanã", bowl: { AX: 76, AZ: 58, n: 2.2 }, R: 68, brand: 0x3f8fd6,
    names: { N: "Setor Oeste", S: "Setor Leste", E: "Setor Norte", W: "Setor Sul" },
    tiers: () => ({ A: mk([["L", 30, 0.3], ["H"], ["U", 30, 0.46]]) }), roof: { A: { di: 4, dout: 62, hi: 35, ho: 37.5, col: 0xfafaf7 } },
    pal() { return (s) => { if (s.c == "H") return DGR; const h = hsh(Math.floor(s.u * 900), s.r + (s.c == "U" ? 40 : 0)), f = (s.r + (s.c == "U" ? s.n : 0)) / (s.n * 2); return h < 0.12 ? WHT : h < 0.2 + f * 0.6 ? SKB : YEL; }; },
    ext(run) {
      const cm = MM(0xe4dfd3), e = run.back + 7; posts(EX, e, 36, 60, 1.6, 6.5, cm);
      add(EX, sweep([[e - 6, 36], [e + 3, 36], [e + 3, 39], [e - 6, 39], [e - 6, 36]]), cm);
      run.slabs.forEach((y) => add(EX, sweep([[run.back + 5.1, y - 0.2], [run.back + 5.1, y + 1]]), MM(0x2f6fb5)));
      const L = []; for (let i = 0; i < 120; i++) { const a = Geo.pt(i / 120, 4), b = Geo.pt(i / 120, 62); L.push([a[0], 35.5, a[1], b[0], 38.1, b[1]]); } bars(RF, L, 0.14, Mt.steelD);
    },
  },
  azteca: {
    code: "AZT", nm: "Estadio Azteca (Estadio Banorte)", bowl: { AX: 62, AZ: 43.5, n: 4 }, R: 72, brand: 0xe30613,
    names: { N: "Tribuna Poniente", S: "Tribuna Oriente", E: "Cabecera Norte", W: "Cabecera Sur" },
    tiers: () => ({ A: mk([["L", 40, 0.36], ["H"], ["U", 28, 0.58]]) }), roof: { A: { di: 30, dout: 67, hi: 45, ho: 42, col: 0xd9dcdf, fas: 0xe30613, fh: 5, ribs: 4 } },
    pal() { return (s) => (s.c == "H" ? DGR : s.r > s.n * 0.78 || s.b % 6 == 0 ? WHT : AZR); },
    ext(run) {
      const cm = MM(0xcfcabf), e = run.back + 6; posts(EX, e, 41, 56, 2.4, 4.5, cm);
      const L = []; for (let i = 0; i < 28; i++) for (let j = 0; j < 3; j++) { const u = i / 28 + j / 84, p = Geo.pt(u, e + 1.5), q = Geo.pt(u + 1 / 84, e + 1.5); L.push([p[0], 2 + j * 7, p[1], q[0], 9 + j * 7, q[1], 2.2, 1.2]); }
      bars(EX, L, 2, cm);
    },
  },
  // STADIA's fictional demo venues, built with the same engine.
  aurora: {
    code: "AUR", nm: "Aurora Arena", bowl: { AX: 62, AZ: 44, n: 4 }, R: 70, brand: 0x2bf07f,
    tiers: () => ({ A: mk([["L", 28, 0.34], ["H"], ["U", 22, 0.56]]) }), roof: { A: { di: 8, dout: 60, hi: 40, ho: 42, cl: 10, col: 0xe1e6ea, fas: 0x1d8a5a, ribs: 4 } },
    pal() { return (s) => (s.c == "H" ? DGR : s.b % 5 == 0 ? AUR2 : AUR); },
  },
  marina: {
    code: "MAR", nm: "Marina Oval", cricket: 1, bowl: { AX: 82, AZ: 70, n: 2.1 }, R: 66, brand: 0x1f6fb2,
    tiers: () => ({ A: mk([["L", 26, 0.32], ["U", 18, 0.52]]), B: mk([["L", 26, 0.32], ["U", 18, 0.52]]) }), seg: (s) => (s == "N" || s == "S" ? "B" : "A"),
    roof: { B: { di: 14, dout: 46, hi: 26, ho: 27, col: 0xf4f4f1, fas: 0x1f6fb2, ribs: 3 } },
    pal() { return (s) => (s.b % 4 == 0 ? WHT : MAR); },
  },
};
// STADIA Arena — the bookable demo venue. Football and cricket configurations reuse the demo bowls
// with their own seat-code prefixes (ARF / ARC), so seat IDs are stable per configuration.
D["stadia-arena-football"] = { ...D.aurora, code: "ARF", nm: "STADIA Arena" };
D["stadia-arena-cricket"] = { ...D.marina, code: "ARC", nm: "STADIA Arena" };
export const ENGINE_VENUES = Object.keys(D);

/* ---------------- seat generation (pure; shared by the layout export and the renderer) ---------------- */
const dataCache = new Map();
function generate(key) {
  if (dataCache.has(key)) { const d = dataCache.get(key); Geo = d.Geo; SIDE = d.SIDE; return d; }
  const cfg = D[key] || D.aurora;
  Geo = makeGeo(cfg.bowl);
  const cnt = {}, tdef = cfg.tiers(), blocks = [];
  for (let b = 0; b < NB; b++) { const s = Geo.stand(b / NB); cnt[s] = (cnt[s] || 0) + 1; blocks.push({ stand: s, no: cnt[s], key: cfg.seg ? cfg.seg(s) : "A" }); }
  const keys = blocks.map((b) => b.key), full = keys.every((k) => k === keys[0]), runs = [];
  if (full) runs.push({ key: keys[0], b0: 0, nb: NB, full: true });
  else {
    let s = 0; for (let b = 0; b < NB; b++) if (keys[b] !== keys[(b + NB - 1) % NB]) { s = b; break; }
    let b = s, c = 0; while (c < NB) { const k = keys[b % NB]; let n = 0; while (c + n < NB && keys[(b + n) % NB] === k) n++; if (k) runs.push({ key: k, b0: b, nb: n, full: false }); b += n; c += n; }
  }
  runs.forEach((r) => { r.u0 = (r.b0 - 0.5) / NB; r.u1 = r.u0 + r.nb / NB; r.tiers = tdef[r.key]; r.slabs = []; const l = r.tiers[r.tiers.length - 1]; r.back = l.d1 + 0.6; });
  const X = [], Y = [], Z = [], RT = [], SX = [], TC = [], TO = [], BL = [], RW = [], NM = [], CT = [], CH = [], VC = [], chunks = [];
  const m = 12, cu = new Float64Array(m + 1), pal = cfg.pal();
  runs.forEach((run) => run.tiers.forEach((t, ti) => {
    for (let j = 0; j < run.nb; j++) {
      const b = (run.b0 + j) % NB, bk = blocks[b], uA = run.u0 + j / NB, uB = uA + 1 / NB, start = X.length;
      let cat = 0;
      if (t.c == "H") cat = 3; else if (ti == 1 && (Math.abs(b - NB / 4) <= 2 || Math.abs(b - (3 * NB) / 4) <= 2)) cat = 1; else if (ti == 0 && Math.abs(b - NB / 4) <= 1) cat = 2;
      for (let r = 0; r < t.rows; r++) {
        const d = t.d0 + t.tread * (r + 0.55), y = t.h0 + t.rise * r;
        let p = Geo.pt(uA, d); cu[0] = 0;
        for (let q = 1; q <= m; q++) { const pq = Geo.pt(uA + ((uB - uA) * q) / m, d); cu[q] = cu[q - 1] + Math.hypot(pq[0] - p[0], pq[1] - p[1]); p = pq; }
        const L = cu[m], ac = ti == 0 && r == t.rows - 1 && b % 4 == 2, w = ac ? 1 : t.w, n = Math.floor((L - AISLE) / w), off = (L - n * w) / 2, vom = t.vom >= 0 && r >= t.vom && r < t.vom + 3;
        let num = 0;
        for (let k = 0; k < n; k++) {
          const a = off + (k + 0.5) * w, f = a / L;
          if (vom && Math.abs(f - 0.5) < 0.115) continue;
          num++;
          let q = Math.min(m - 1, Math.floor(f * m)); while (q > 0 && cu[q] > a) q--; while (q < m - 1 && cu[q + 1] < a) q++;
          const u = uA + ((uB - uA) * (q + (a - cu[q]) / (cu[q + 1] - cu[q]))) / m, pp = Geo.pt(u, d), si = { u: u - Math.floor(u), r, n: t.rows, c: t.c, b, sc: bk.stand, z: pp[1], x: pp[0] };
          if (cfg.has && !cfg.has(si)) continue;
          const q1 = Geo.pt(u - 0.0004, d), q2 = Geo.pt(u + 0.0004, d), vc = pal(si), jt = 0.94 + 0.1 * hsh(k, r + ti * 40);
          X.push(pp[0]); Y.push(y); Z.push(pp[1]); RT.push(Math.atan2(-(q2[1] - q1[1]), q2[0] - q1[0])); SX.push(w / 0.5); TC.push(ti); TO.push(t); BL.push(b); RW.push(r); NM.push(num); CT.push(ac ? 4 : cat); CH.push(chunks.length); VC.push(vc.r * jt, vc.g * jt, vc.b * jt);
        }
      }
      const count = X.length - start;
      if (count) {
        let cx = 0, cy = 0, cz = 0; for (let i = start; i < X.length; i++) { cx += X[i]; cy += Y[i]; cz += Z[i]; } cx /= count; cy /= count; cz /= count;
        let rad = 0; for (let i = start; i < X.length; i++) rad = Math.max(rad, Math.hypot(X[i] - cx, Y[i] - cy, Z[i] - cz));
        chunks.push({ start, count, cat, cx, cy, cz, rad: rad + 1.2, b, t, ti });
      }
    }
  }));
  const N = X.length;
  const d = { key, cfg, Geo, SIDE, blocks, runs, chunks, N, X: new Float32Array(X), Y: new Float32Array(Y), Z: new Float32Array(Z), RT: new Float32Array(RT), SX, TC, TO, BL, RW, NM, CT, CH, VCOL: new Float32Array(VC) };
  d.layout = toLayout(d);
  dataCache.set(key, d);
  return d;
}
const sidOf = (d, i) => { const b = d.blocks[d.BL[i]]; return b.stand + pad(b.no, 2) + "-" + d.TO[i].c + "-" + pad(d.RW[i] + 1, 2) + "-" + pad(d.NM[i], 3); };
/** Green Guide C-value (mm) for the spectator at seat i, as in the prototype's sightline panel. */
function cValue(d, i) {
  const ex = d.X[i], ey = d.Y[i] + EYE, ez = d.Z[i], t = d.TO[i], fx = Math.max(-52.5, Math.min(52.5, ex)), fz = Math.max(-34, Math.min(34, ez)), Dd = Math.hypot(ex - fx, ez - fz);
  return ((Dd * (t.rise + ey)) / (Dd + t.tread) - ey) * 1000;
}
/** Export as the app's GeneratedLayout shape (sections = stands/corners, blocks = stand block × tier). */
function toLayout(d) {
  const names = { ...STAND_NAMES, ...(d.cfg.names || {}) };
  const secOrder = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const present = new Set(d.chunks.map((c) => d.blocks[c.b].stand));
  const sections = secOrder.filter((s) => present.has(s)).map((s, index) => ({ code: s, name: names[s], index }));
  const rows = [], seats = [];
  const blocks = d.chunks.map((c, bi) => {
    const bk = d.blocks[c.b], code = `${bk.stand}${pad(bk.no, 2)}-${c.t.c}`;
    const rowStart = rows.length, rowIdx = new Map();
    for (let i = c.start; i < c.start + c.count; i++) {
      const r = d.RW[i];
      if (!rowIdx.has(r)) {
        rowIdx.set(r, rows.length);
        const ey = d.Y[i] + EYE, fx = Math.max(-52.5, Math.min(52.5, d.X[i])), fz = Math.max(-34, Math.min(34, d.Z[i]));
        rows.push({ index: rows.length, blockIndex: bi, number: r + 1, y: d.Y[i], eyeHeight: ey, distanceToField: Math.hypot(d.X[i] - fx, d.Z[i] - fz), cValueMm: r === 0 ? null : Math.round(cValue(d, i)) });
      }
      seats.push({
        index: i, code: `${d.cfg.code}-${sidOf(d, i)}`,
        label: `${names[bk.stand]} · ${TN[c.t.c]} tier · Block ${bk.stand}${pad(bk.no, 2)} · Row ${r + 1} · Seat ${d.NM[i]}`,
        blockIndex: bi, rowIndex: rowIdx.get(r), row: r + 1, number: d.NM[i], x: d.X[i], y: d.Y[i], z: d.Z[i], yaw: d.RT[i], flags: d.CT[i] === 4 ? 1 : 0, cat: d.CT[i], tierCode: c.t.c,
      });
    }
    const l = Math.hypot(c.cx, c.cz) || 1;
    return {
      index: bi, code, label: `Block ${bk.stand}${pad(bk.no, 2)} · ${TN[c.t.c]}`, sectionCode: bk.stand, sectionName: names[bk.stand],
      tier: c.ti + 1, number: bk.no, seatStart: c.start, seatCount: c.count, rowStart, rowCount: rows.length - rowStart,
      centroid: [c.cx, c.cy, c.cz], facing: [-c.cx / l, -c.cz / l], tierCode: c.t.c,
    };
  });
  return { algorithm: "bowl-v1", stadiumCode: d.cfg.code, version: 1, sections, blocks, rows, seats, seatCount: d.N, checksum: "" };
}
export function buildLayout(key) { return generate(key).layout; }
export function engineHasVenue(key) { return key in D; }
export function venueFeatures(key) { const c = D[key]; return { retractableRoof: !!c?.rt, works: !!c?.works, cricket: !!c?.cricket }; }

/* ---------------- roof builder ---------------- */
function setRt(cl) {
  roofClosedState = cl;
  RTP.forEach((m, i) => { if (cl) m.position.set(-53.55 + 11.9 * i, 59, 0); else { const e = i < 5 ? -1 : 1, k = i < 5 ? i : i - 5; m.position.set(e * (CFG.bowl.AX + 28), 60.4 + k * 1.3, 0); } });
  if (R) R.shadowMap.needsUpdate = true;
  needRender();
}
function roofB(run, rf) {
  const u0 = run.u0, u1 = run.u1, ry = (d) => rf.hi + ((rf.ho - rf.hi) * (d - rf.di)) / (rf.dout - rf.di), cl = rf.cl || 0, dm = rf.di + cl, n = run.nb * 8, st = rf.st ? MM(rf.st, { metalness: 0.5, roughness: 0.45 }) : Mt.steel;
  run.ry = ry;
  if (cl) add(RF, sweep([[rf.di, rf.hi], [dm, ry(dm)]], null, u0, u1, n), Mt.roofC, false);
  const pm = rf.clr ? Mt.roofC : rf.mat || MM(rf.col || 0xe6e9ec, { roughness: 0.55, metalness: 0.1 });
  const rp = add(RF, sweep([[dm, ry(dm)], [rf.dout, rf.ho], [rf.dout, rf.ho - 0.5], [dm, ry(dm) - 0.3], [dm, ry(dm)]], null, u0, u1, n), pm, !rf.clr); OCCS.push(rp); OCCL.push(rp);
  add(RF, sweep([[rf.dout + 0.1, rf.ho - (rf.fh || 3)], [rf.dout + 0.1, rf.ho + 0.4]], null, u0, u1, n), rf.fas ? MM(rf.fas, { roughness: 0.5 }) : Mt.white);
  add(RF, sweep([[rf.di + 0.5, rf.hi - 0.9], [rf.di + 2.5, rf.hi - 1]], null, u0, u1, n), Mt.lit, false);
  for (let k = 1; k <= 3; k++) { const d = rf.di + ((rf.dout - rf.di) * k) / 4; add(RF, sweep([[d, ry(d) - 0.9], [d + 0.25, ry(d) - 0.9], [d + 0.25, ry(d) - 0.55], [d, ry(d) - 0.55], [d, ry(d) - 0.9]], null, u0, u1, n), st); }
  const TR = [], dep = 1.8 + (rf.ribs || 2) * 0.35;
  for (let i = 0; i <= run.nb * 2; i++) {
    const t = Geo.T(u0 + ((u1 - u0) * i) / (run.nb * 2)), tp = [], bp = [];
    for (let k = 0; k <= 5; k++) { const d = rf.di + ((rf.dout - rf.di) * k) / 5, q = Geo.P(t, d), y = ry(d); tp.push([q[0], y - 0.3, q[1]]); bp.push([q[0], y - 0.9 - (dep * k) / 5, q[1]]); }
    for (let k = 0; k <= 5; k++) { TR.push([tp[k][0], tp[k][1], tp[k][2], bp[k][0], bp[k][1], bp[k][2]]); if (k < 5) TR.push([bp[k][0], bp[k][1], bp[k][2], tp[k + 1][0], tp[k + 1][1], tp[k + 1][2]], [bp[k][0], bp[k][1], bp[k][2], bp[k + 1][0], bp[k + 1][1], bp[k + 1][2], 0.3], [tp[k][0], tp[k][1], tp[k][2], tp[k + 1][0], tp[k + 1][1], tp[k + 1][2], 0.3]); }
  }
  bars(RF, TR, 0.2, st);
  posts(RF, rf.di + 1.5, 0.5, run.nb * 6, 0.9, 1.2, Mt.dark, rf.hi - 1.7, u0, u1);
  const sd = rf.di + (rf.dout - rf.di) * 0.3; posts(RF, sd, 1.4, run.nb, 0.9, 0.9, Mt.dark, ry(sd) - 3.4, u0, u1);
}

/* ---------------- engine ---------------- */
const LP = {
  day: { sun: [220, 300, 140], sc: 0xfff1d6, si: 1.7, hi: 0.3, tint: [1, 1, 1], fl: 0, exp: 0.98, gl: 0.15, g: 0 },
  evening: { sun: [-320, 75, 120], sc: 0xff9a55, si: 1.15, hi: 0.22, tint: [1, 0.66, 0.5], fl: 0.7, exp: 1.05, gl: 0.6, g: 0.5 },
  night: { sun: [100, 300, 100], sc: 0x8899cc, si: 0.03, hi: 0.05, tint: [0.03, 0.04, 0.07], fl: 1.5, exp: 1.1, gl: 1, g: 1 },
};
const STATE_COL = { avail: K(0x22d36b), sel: K(0x3da9ff), locked: K(0xffc53d), booked: K(0x4a5260), unavail: K(0x232a33) };

export function createEngine(container, cb) {
  initMaterials();
  let W = container.clientWidth || 800, H = container.clientHeight || 560;
  R = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  R.setPixelRatio(Math.min(window.devicePixelRatio, 1.75)); R.setSize(W, H);
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
  R.domElement.style.touchAction = "none"; R.domElement.style.display = "block"; container.appendChild(R.domElement);
  S = new THREE.Scene();
  const FOG = K(0xcfdfec); S.fog = new THREE.Fog(FOG.clone(), 700, 2600);
  const C = new THREE.PerspectiveCamera(38, W / H, 1, 3200), O = new OrbitControls(C, R.domElement); O.enableDamping = true;
  const PC = new THREE.PerspectiveCamera(60, 1, 0.08, 3200); // hover preview camera
  const skyGeo = (r) => { const g = new THREE.SphereGeometry(r, 32, 16), p = g.attributes.position, c = [], a = K(0xd8e5ef), b = K(0x4a8ad0), gr = K(0x6f7466); for (let i = 0; i < p.count; i++) { const f = p.getY(i) / r, q = f < 0 ? gr : a.clone().lerp(b, Math.pow(Math.min(1, f * 1.6), 0.6)); c.push(q.r, q.g, q.b); } g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); return g; };
  const SKY = new THREE.Mesh(skyGeo(2800), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); S.add(SKY);
  const ES = new THREE.Scene(), ENVD = new THREE.Mesh(skyGeo(50), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })); ES.add(ENVD);
  const PM = new THREE.PMREMGenerator(R); let envRT = null;
  const HL = new THREE.HemisphereLight(K(0xe4eeff), K(0x8a8674), 0.3 * PI); S.add(HL);
  const SUN = new THREE.DirectionalLight(0xffffff, 1.7 * PI); SUN.castShadow = true; SUN.shadow.mapSize.set(2048, 2048);
  Object.assign(SUN.shadow.camera, { left: -260, right: 260, top: 260, bottom: -260, near: 20, far: 1100 }); SUN.shadow.bias = -0.0005; SUN.shadow.normalBias = 0.6; S.add(SUN);
  const FLa = new THREE.DirectionalLight(0xffffff, 0), FLb = new THREE.DirectionalLight(0xffffff, 0); FLa.position.set(40, 220, 160); FLb.position.set(-40, 220, -160); S.add(FLa, FLb);

  let need = true, raf = 0, disposed = false;
  needRender = () => { need = true; };

  /* pitch: football / cricket canvas textures + goals */
  const Pitch = (() => {
    const PW = 132, PH = 96, s = 2048 / PW;
    const mkT = (draw) => { const c = document.createElement("canvas"); c.width = 2048; c.height = Math.round(PH * s); const x = c.getContext("2d"); draw(x, (m) => (m + PW / 2) * s, (m) => (m + PH / 2) * s, c); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); return t; };
    const noise = (x, c) => { for (let i = 0; i < 16000; i++) { x.fillStyle = i % 2 ? "rgba(0,0,0,.05)" : "rgba(255,255,200,.04)"; x.fillRect(Math.random() * 2048, Math.random() * c.height, 3, 3); } };
    const fb = mkT((x, X_, Z_, c) => {
      for (let i = -3; i < 21; i++) { x.fillStyle = i % 2 ? "#3f9a3c" : "#348a33"; x.fillRect(X_(-52.5 + (i * 105) / 18), 0, (105 / 18) * s + 1, c.height); }
      for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? "rgba(0,0,0,.05)" : "rgba(255,255,255,.03)"; x.fillRect(0, (i * c.height) / 16, 2048, c.height / 16); }
      noise(x, c);
      x.strokeStyle = "#f8f8f4"; x.fillStyle = "#f8f8f4"; x.lineWidth = 0.13 * s; x.strokeRect(X_(-52.5), Z_(-34), 105 * s, 68 * s);
      x.beginPath(); x.moveTo(X_(0), Z_(-34)); x.lineTo(X_(0), Z_(34)); x.stroke(); x.beginPath(); x.arc(X_(0), Z_(0), 9.15 * s, 0, TAU); x.stroke(); x.beginPath(); x.arc(X_(0), Z_(0), 0.22 * s, 0, TAU); x.fill();
      [-1, 1].forEach((g) => {
        x.strokeRect(g < 0 ? X_(-52.5) : X_(36), Z_(-20.16), 16.5 * s, 40.32 * s); x.strokeRect(g < 0 ? X_(-52.5) : X_(47), Z_(-9.16), 5.5 * s, 18.32 * s);
        x.beginPath(); x.arc(X_(g * 41.5), Z_(0), 0.22 * s, 0, TAU); x.fill(); x.beginPath();
        if (g < 0) x.arc(X_(-41.5), Z_(0), 9.15 * s, -0.926, 0.926); else x.arc(X_(41.5), Z_(0), 9.15 * s, Math.PI - 0.926, Math.PI + 0.926); x.stroke();
        [-1, 1].forEach((t) => { const b = (g < 0 ? (t < 0 ? 0 : 1.5) : t < 0 ? 0.5 : 1) * Math.PI; x.beginPath(); x.arc(X_(g * 52.5), Z_(t * 34), s, b, b + Math.PI / 2); x.stroke(); });
        x.setLineDash([8, 8]); x.strokeRect(X_(g < 0 ? -17 : 3), Z_(35), 14 * s, 3.6 * s); x.setLineDash([]);
      });
    });
    const ck = mkT((x, X_, Z_, c) => {
      x.fillStyle = "#348a33"; x.fillRect(0, 0, 2048, c.height);
      for (let i = 9; i > 0; i--) { x.fillStyle = i % 2 ? "#3f9a3c" : "#37903a"; x.beginPath(); x.ellipse(X_(0), Z_(0), (58 * s * i) / 9, (40 * s * i) / 9, 0, 0, TAU); x.fill(); }
      noise(x, c);
      x.strokeStyle = "#f8f8f4"; x.lineWidth = 0.3 * s; x.beginPath(); x.ellipse(X_(0), Z_(0), 58 * s, 40 * s, 0, 0, TAU); x.stroke();
      x.lineWidth = 0.12 * s; x.setLineDash([6, 10]); x.beginPath(); x.arc(X_(10.06), Z_(0), 27.43 * s, -Math.PI / 2, Math.PI / 2); x.arc(X_(-10.06), Z_(0), 27.43 * s, Math.PI / 2, Math.PI * 1.5); x.closePath(); x.stroke(); x.setLineDash([]);
      x.fillStyle = "#c9b178"; x.fillRect(X_(-11.5), Z_(-1.525), 23 * s, 3.05 * s);
      x.lineWidth = 0.06 * s; [-1, 1].forEach((g) => { const bx = X_(g * 10.06), px = X_(g * 8.84); x.beginPath(); x.moveTo(bx, Z_(-1.32)); x.lineTo(bx, Z_(1.32)); x.moveTo(px, Z_(-1.83)); x.lineTo(px, Z_(1.83)); x.stroke(); });
    });
    const mat = new THREE.MeshStandardMaterial({ map: fb, roughness: 1 }), p = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), mat); p.rotation.x = -Math.PI / 2; p.position.y = 0.05; p.receiveShadow = true; S.add(p);
    const FB = new THREE.Group(), CK = new THREE.Group(), CM = new THREE.Group(); S.add(FB, CK, CM); CK.visible = false;
    const wm = SM(0xffffff, { roughness: 0.4 }), nm = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.5 });
    [-1, 1].forEach((g) => {
      [-1, 1].forEach((t) => { box(FB, 0.07, 1.5, 0.07, 52.5 * g, 0.75, 34 * t, wm); box(FB, 0.12, 2.44, 0.12, 52.5 * g, 1.22, 3.66 * t, wm); });
      box(FB, 0.12, 0.12, 7.44, 52.5 * g, 2.44, 0, wm); const n = new THREE.Mesh(new THREE.BoxGeometry(2, 2.44, 7.32, 4, 6, 16), nm); n.position.set(53.5 * g, 1.22, 0); FB.add(n); box(FB, 0.25, 0.95, 58, 57.2 * g, 0.5, 0, Mt.brand);
      box(FB, 11, 2.2, 2.2, 10 * g, 1.1, 40.4, Mt.dark); box(FB, 11.4, 0.12, 2.8, 10 * g, 2.3, 40.1, Mt.glass); box(FB, 10, 0.5, 0.6, 10 * g, 0.5, 40, Mt.brand);
      [-0.11, 0, 0.11].forEach((z) => box(CK, 0.035, 0.71, 0.035, 10.06 * g, 0.36, z, wm));
    });
    [-1, 1].forEach((t) => box(FB, 104, 0.95, 0.25, 0, 0.5, 38.2 * t, Mt.brand));
    const gp = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), SM(0x8f9483, { roughness: 1 })); gp.rotation.x = -Math.PI / 2; gp.position.y = -0.2; gp.receiveShadow = true; S.add(gp);
    return { ground: gp, set(k) { mat.map = k == "cricket" ? ck : fb; mat.needsUpdate = true; FB.visible = k != "cricket"; CK.visible = k == "cricket"; }, dispose() { fb.dispose(); ck.dispose(); } };
  })();

  /* ---- per-venue state ---- */
  let d = null, chunks = [], MX, COL, hover = -1;
  const app = { paint: "neutral", blockColors: null, state: null, selected: new Set(), focusedBlock: null, preview: null, previewRect: null, inset: null, showRoof: true };

  function disposeTree(g) { g.traverse((o) => { if (o.geometry && o.geometry !== UB) o.geometry.dispose(); if (o.isInstancedMesh && o.dispose) o.dispose(); }); S.remove(g); }

  function build(key) {
    d = generate(key); CFG = d.cfg;
    if (ROOT) disposeTree(ROOT);
    RTP = []; NF = []; OCCS = []; OCCL = []; hover = -1;
    ROOT = new THREE.Group(); ST = new THREE.Group(); RF = new THREE.Group(); EX = new THREE.Group(); WK = new THREE.Group(); SEATS = new THREE.Group(); ROOT.add(ST, RF, EX, WK, SEATS); S.add(ROOT);
    Mt.brand.emissive.copy(K(CFG.brand));
    const N = d.N, runs = d.runs;
    runs.forEach((r) => { r.slabs = []; r.ry = undefined; });
    MX = new Float32Array(N * 16); COL = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const c = Math.cos(d.RT[i]), s = Math.sin(d.RT[i]), sx = d.SX[i], k = i * 16; MX[k] = c * sx; MX[k + 2] = -s * sx; MX[k + 5] = 1; MX[k + 8] = s; MX[k + 10] = c; MX[k + 12] = d.X[i]; MX[k + 13] = d.Y[i]; MX[k + 14] = d.Z[i]; MX[k + 15] = 1; }
    const sg = seatGeo();
    chunks = d.chunks.map((c0) => {
      const c = { ...c0, near: false, dirty: false };
      const sph = new THREE.Sphere(new V3(c.cx, c.cy, c.cz), c.rad), mkG = (b) => { const g = new THREE.BufferGeometry(); g.attributes = b.attributes; g.boundingSphere = sph; return g; }, lux = c.cat == 2 || c.cat == 3;
      c.gFar = mkG(sg.far); c.gNear = mkG(lux ? sg.vip : sg.std);
      const im = new THREE.InstancedMesh(c.gFar, lux ? Mt.fabric : Mt.plastic, 1);
      im.count = c.count; im.instanceMatrix = new THREE.InstancedBufferAttribute(MX.subarray(c.start * 16, (c.start + c.count) * 16), 16);
      im.instanceColor = new THREE.InstancedBufferAttribute(COL.subarray(c.start * 3, (c.start + c.count) * 3), 3);
      im.matrixAutoUpdate = false; im.receiveShadow = true; im.raycast = () => {}; im.frustumCulled = false; c.mesh = im; SEATS.add(im);
      return c;
    });
    const cc = [K(0xbfbab0), K(0xb6b1a6), K(0xc7c2b8)], cR = K(0x8d897f), cA = K(0xdad6cc), cV = K(0x121214), cY = K(0xe8c21a), VW = [], HR = [], FRM = [];
    runs.forEach((run) => {
      const ts = run.tiers, last = ts[ts.length - 1], u0 = run.u0, u1 = run.u1, e = run.back + 5, capM = CFG.wall ? MM(CFG.wall[run.key]) : Mt.conc;
      ts.forEach((t, ti) => {
        const p = [];
        if (t.par) p.push([t.d0 - 0.15, t.h0 - 1], [t.d0 - 0.15, t.h0 + 0.7], [t.d0, t.h0 + 0.7]); else p.push([t.d0 - 0.15, 0], [t.d0 - 0.15, t.h0], [t.d0, t.h0]);
        p.push([t.d0, t.h0]);
        for (let r = 0; r < t.rows; r++) { p.push([t.d0 + t.tread * (r + 1), t.h0 + t.rise * r]); if (r < t.rows - 1) p.push([t.d0 + t.tread * (r + 1), t.h0 + t.rise * (r + 1)]); }
        p.push([t.d1, t.top + 1.1], [t.d1 + 0.2, t.top + 1.1]); p.push(t.par ? [t.d1 + 0.2, t.top - 1.2] : [t.d1 + 0.2, 0]); p.push(p[0]);
        OCCS.push(add(ST, sweep(p, (u, j) => { const k = j - 3; if (k < 0 || k > 2 * t.rows - 2) return cc[0]; const r = k >> 1, f = u * NB + 0.5, fl = Math.floor(f), fr = f - fl; if (t.vom >= 0 && r >= t.vom && r < t.vom + 3 && Math.abs(fr - 0.5) < 0.115) return cV; if (fr < 0.055 || fr > 0.945) return k % 2 ? cY : cA; return k % 2 ? cR : cc[(((r + fl) % 3) + 3) % 3]; }, u0, u1, run.nb * 20), Mt.vc));
        if (t.par) add(ST, sweep([[t.d0 - 0.18, t.h0 - 0.95], [t.d0 - 0.18, t.h0 + 0.65]], null, u0, u1, run.nb * 8), t.c == "H" ? Mt.glass : Mt.led, false);
        if (!run.full) { const cp = [[t.d1 + 0.2, 0], [t.d0 - 0.15, 0]].concat(p.slice(1, p.length - 2)); cap(ST, cp, u0, capM); cap(ST, cp, u1, capM); }
        if (ti > 0) { const pv = ts[ti - 1], y = t.h0 - 1.4, a = pv.d1 + 0.3; run.slabs.push(y); add(ST, sweep([[a, y], [e, y], [e, y - 0.45], [a, y - 0.45], [a, y]], null, u0, u1, run.nb * 8), Mt.conc); }
        if (t.c == "H") { add(ST, sweep([[t.d1 + 0.2, t.top + 0.6], [t.d1 + 0.2, t.top + 3.1]], null, u0, u1, run.nb * 8), Mt.glass, false); add(ST, sweep([[t.d1 + 5, t.h0 - 1], [t.d1 + 5, t.top + 3.1]], null, u0, u1, run.nb * 8), Mt.lounge); posts(ST, t.d1 + 2.6, 3.6, run.nb * 2, 0.15, 4.7, Mt.concD, t.top - 0.4, u0, u1); }
        for (let j = 0; j <= run.nb; j++) {
          const ua = u0 + j / NB, a = Geo.pt(ua, t.d0 + 0.3), b2 = Geo.pt(ua, t.d1 - 0.3);
          if (t.rows > 4) HR.push([a[0], t.h0 + 1, a[1], b2[0], t.top + 1, b2[1]]);
          if (t.par) { const r1 = Geo.pt(ua, t.d0), r2 = Geo.pt(ua, t.d1); FRM.push([r1[0], t.h0 - 1.3, r1[1], r2[0], t.top - 1.5, r2[1], 0.6, 1]); }
          if (t.vom >= 0 && j < run.nb) { const uc = ua + 0.5 / NB, ua1 = uc - 0.115 / NB, ub1 = uc + 0.115 / NB, dA = t.d0 + t.tread * t.vom, dB = t.d0 + t.tread * (t.vom + 3), hA = t.h0 + t.rise * t.vom, hT = t.h0 + t.rise * (t.vom + 3) + 1, yc = (hA + hT) / 2, hh = hT - hA, p1 = Geo.pt(ua1, dA), p2 = Geo.pt(ua1, dB), p3 = Geo.pt(ub1, dB), p4 = Geo.pt(ub1, dA); VW.push([p1[0], yc, p1[1], p2[0], yc, p2[1], 0.2, hh], [p2[0], yc, p2[1], p3[0], yc, p3[1], 0.2, hh], [p4[0], yc, p4[1], p3[0], yc, p3[1], 0.2, hh]); }
        }
      });
      add(ST, sweep([[run.back, 0], [run.back, last.top + 1.3]], null, u0, u1, run.nb * 8), capM);
      const rf = CFG.roof && CFG.roof[run.key]; if (rf) roofB(run, rf);
      for (let j = 0; j <= run.nb; j++) { const c1 = Geo.pt(u0 + j / NB, run.back + 0.7), hc = run.ry ? run.ry(run.back + 0.7) - 0.6 : last.top + 1.5; FRM.push([c1[0], 0, c1[1], c1[0], hc, c1[1], 0.9]); }
      if (CFG.wall) {
        const wm = MM(CFG.wall[run.key], { roughness: 0.8 }), wt = run.ry ? run.ry(e) - 0.4 : last.top + 1.3, w = add(EX, sweep([[e, 0], [e, wt]], null, u0, u1, run.nb * 8), wm); OCCL.push(w);
        add(EX, sweep([[e + 0.15, 3], [e + 0.15, Math.min(9, wt - 2)]], null, u0 + 0.004, u1 - 0.004, run.nb * 8), Mt.glassO);
        if (!run.full) { cap(EX, [[e, 0], [run.back, 0], [run.back, wt], [e, wt]], u0, wm); cap(EX, [[e, 0], [run.back, 0], [run.back, wt], [e, wt]], u1, wm); }
      }
      if (CFG.ext) CFG.ext(run);
    });
    bars(ST, VW, 0.2, Mt.conc); bars(ST, HR, 0.06, Mt.steel); bars(ST, FRM, 0.8, Mt.conc);
    // Scoreboards under the roof at both ends: STADIA branding (no invented match score).
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 192; const cx = cv.getContext("2d");
    cx.fillStyle = "#070b18"; cx.fillRect(0, 0, 512, 192); cx.fillStyle = "#fff"; cx.textAlign = "center"; cx.font = "bold 40px Arial"; cx.fillText(CFG.nm.toUpperCase(), 256, 60, 490);
    cx.font = "bold 64px Arial"; cx.fillStyle = "#2bf07f"; cx.fillText("STADIA", 256, 132, 480); cx.font = "26px Arial"; cx.fillStyle = "#cfd6df"; cx.fillText("Find your seat · demo", 256, 174);
    const sct = new THREE.CanvasTexture(cv); sct.colorSpace = THREE.SRGBColorSpace; const scm = new THREE.MeshBasicMaterial({ map: sct });
    [0, NB / 2].forEach((b) => {
      const run = runs.find((r) => { for (let j = 0; j < r.nb; j++) if ((r.b0 + j) % NB == b) return true; return false; }), rf = run && CFG.roof && CFG.roof[run.key];
      if (!rf || rf.di > 8) return;
      const q = Geo.pt(b / NB, 10), s = Math.sign(q[0]), y = run.ry(10) - 6.5, bx = box(RF, 1.2, 9, 24, q[0], y, 0, Mt.dark); OCCS.push(bx); OCCL.push(bx);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(23, 8.2), scm); p.position.set(q[0] - s * 0.65, y, 0); p.rotation.y = (-s * Math.PI) / 2; RF.add(p);
    });
    add(EX, sweep([[-50, 0.03], [1.9, 0.03]]), MM(0x388a36, { roughness: 1 }), false);
    add(EX, sweep([[30, 0.02], [CFG.R + 48, 0.02]]), MM(0xb9b4a6, { roughness: 1 }), false);
    add(EX, sweep([[CFG.R + 48, 0.04], [CFG.R + 62, 0.04]]), MM(0x3a3c40, { roughness: 1 }), false);
    const nt = 110, tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.4, 1, 6), MM(0x5d4a36), nt), cr = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), MM(0x4e7a3a, { roughness: 1 }), nt);
    for (let i = 0; i < nt; i++) { const q = Geo.pt(hsh(i, 1), CFG.R + (i % 2 ? 12 + hsh(i, 2) * 32 : 68 + hsh(i, 2) * 60)), h = 3 + hsh(i, 3) * 3, r = 2.6 + hsh(i, 4) * 2; DM.rotation.set(0, 0, 0); DM.position.set(q[0], h / 2, q[1]); DM.scale.set(1, h, 1); DM.updateMatrix(); tr.setMatrixAt(i, DM.matrix); DM.position.set(q[0], h + r * 0.7, q[1]); DM.scale.set(r, r * 1.1, r); DM.updateMatrix(); cr.setMatrixAt(i, DM.matrix); }
    tr.castShadow = cr.castShadow = true; tr.frustumCulled = cr.frustumCulled = false; EX.add(tr, cr);
    RF.visible = app.showRoof; WK.visible = true;
    Pitch.set(CFG.cricket ? "cricket" : "football");
    C.near = 1; C.fov = 38; C.updateProjectionMatrix(); Cam.tw = null; Cam.go("overview", true);
    paintAll(); applyLight(); R.shadowMap.needsUpdate = true; need = true;
  }

  /* ---- seat colours: the app's state/selection/price, or the stadium's real paint ---- */
  const tmp = new THREE.Color(), HOV = 0.5;
  function colourOf(i) {
    if (app.selected.has(i)) return STATE_COL.sel;
    if (app.paint === "neutral") return tmp.setRGB(d.VCOL[i * 3], d.VCOL[i * 3 + 1], d.VCOL[i * 3 + 2]);
    if (app.paint === "price" && app.blockColors) return tmp.set(app.blockColors[d.CH[i]] || "#888888");
    const s = app.state ? app.state[i] : 0;
    return s === 1 ? STATE_COL.locked : s === 2 ? STATE_COL.booked : s === 3 ? STATE_COL.unavail : STATE_COL.avail;
  }
  function paint(i) {
    const c = colourOf(i), k = i * 3, h = i === hover ? HOV : 0;
    COL[k] = c.r + (1 - c.r) * h; COL[k + 1] = c.g + (1 - c.g) * h; COL[k + 2] = c.b + (1 - c.b) * h;
    chunks[d.CH[i]].dirty = true; need = true;
  }
  function paintAll() { if (!d) return; for (let i = 0; i < d.N; i++) paint(i); }
  function flush() { chunks.forEach((c) => { if (c.dirty) { c.mesh.instanceColor.needsUpdate = true; c.dirty = false; } }); }
  function setHover(i) { const o = hover; hover = i; if (o >= 0 && o < d.N) paint(o); if (i >= 0) paint(i); }

  /* ---- level of detail: detailed seats for the 6 nearest chunks within 34 m ---- */
  const LOD = { update() { const arr = chunks.map((c) => [Math.hypot(c.cx - C.position.x, c.cy - C.position.y, c.cz - C.position.z) - c.rad, c]); arr.sort((a, b) => a[0] - b[0]); arr.forEach((e, i) => { const nr = i < 6 && e[0] < 34; if (e[1].near !== nr) { e[1].near = nr; e[1].mesh.geometry = nr ? e[1].gNear : e[1].gFar; } }); } };

  /* ---- surroundings (city): added from outside, never part of the stadium build ---- */
  let city = null; // { group, setNight(v), dispose() }
  const CITY_FOG = { day: [1100, 6500], evening: [900, 5000], night: [700, 3600] };
  function setSurroundings(c) {
    if (city && city !== c) city.group.removeFromParent();
    city = c || null;
    if (city) S.add(city.group);
    Pitch.ground.visible = !city;
    const far = city ? 14000 : 3200; C.far = far; PC.far = far; C.updateProjectionMatrix(); PC.updateProjectionMatrix();
    SKY.renderOrder = -1; // drawn first so distant hills beyond the dome still show
    applyLight();
  }

  /* ---- lighting presets ---- */
  let lightKey = "day";
  function applyLight() {
    const p = LP[lightKey];
    SUN.position.set(p.sun[0], p.sun[1], p.sun[2]); SUN.color.copy(K(p.sc)); SUN.intensity = p.si * PI; HL.intensity = p.hi * PI; FLa.intensity = FLb.intensity = p.fl * PI;
    SKY.material.color.setRGB(p.tint[0], p.tint[1], p.tint[2]); ENVD.material.color.setRGB(p.tint[0], p.tint[1], p.tint[2]);
    S.fog.color.setRGB(FOG.r * p.tint[0], FOG.g * p.tint[1], FOG.b * p.tint[2]);
    const fr = city ? CITY_FOG[lightKey] : [700, 2600]; S.fog.near = fr[0]; S.fog.far = fr[1];
    if (city) city.setNight(lightKey === "day" ? 0 : lightKey === "evening" ? 0.55 : 1);
    const o = envRT; envRT = PM.fromScene(ES, 0.04); S.environment = envRT.texture; if (o) o.dispose();
    R.toneMappingExposure = p.exp; Mt.lounge.emissiveIntensity = p.gl; NF.forEach((f) => f(p.g)); R.shadowMap.needsUpdate = true; need = true;
  }

  /* ---- camera ---- */
  const FINE = typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;
  const LOOK_YAW = 1.1, LOOK_PITCH = 0.5; // max head turn from the seat's pitch-facing direction (rad)
  function lookAim(x, y) {
    const L = Cam.look; if (!L) return;
    const r = el.getBoundingClientRect(), nx = Math.max(-1, Math.min(1, ((x - r.left) / r.width) * 2 - 1)), ny = Math.max(-1, Math.min(1, ((y - r.top) / r.height) * 2 - 1));
    L.ty = L.y0 - nx * LOOK_YAW; L.tp = Math.max(-1.35, Math.min(1.2, L.p0 - ny * LOOK_PITCH));
  }
  function lookStep() {
    const L = Cam.look; if (!L || Cam.tw || !FINE) return false;
    const dy = L.ty - L.y, dp = L.tp - L.p; if (Math.abs(dy) < 1e-4 && Math.abs(dp) < 1e-4) return false;
    L.y += dy * 0.14; L.p += dp * 0.14;
    const cp = Math.cos(L.p); O.target.set(L.eye.x + Math.sin(L.y) * cp * 0.5, L.eye.y + Math.sin(L.p) * 0.5, L.eye.z + Math.cos(L.y) * cp * 0.5);
    C.position.copy(L.eye); C.lookAt(O.target); return true;
  }
  const Cam = {
    tw: null, lock: false, look: null,
    free() { O.enabled = true; O.enableZoom = O.enablePan = true; O.minDistance = 1.2; O.maxDistance = 900; O.minPolarAngle = 0; O.maxPolarAngle = 1.54; O.rotateSpeed = 1; },
    fly(p, t, o) {
      o = o || {};
      this.tw = { t0: performance.now(), dur: o.instant ? 0 : o.dur || 950, sp: C.position.clone(), st: O.target.clone(), ep: new V3(p[0], p[1], p[2]), et: new V3(t[0], t[1], t[2]), sf: C.fov, ef: o.fov || 38 };
      this.look = null; this.lock = !!o.lock; C.near = o.near || 1; O.enabled = false; O.minDistance = 0.01; O.maxDistance = 3000; O.minPolarAngle = 0; O.maxPolarAngle = Math.PI; need = true;
    },
    step(now) {
      const w = this.tw; if (!w) return false;
      const k = w.dur ? Math.min(1, (now - w.t0) / w.dur) : 1, e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      C.position.lerpVectors(w.sp, w.ep, e); O.target.lerpVectors(w.st, w.et, e); C.fov = w.sf + (w.ef - w.sf) * e; C.updateProjectionMatrix(); C.lookAt(O.target);
      if (k >= 1) { this.tw = null; if (this.lock) {
          O.enableZoom = O.enablePan = false; O.minDistance = O.maxDistance = 0.5; O.minPolarAngle = 0.15; O.maxPolarAngle = Math.PI - 0.15; O.rotateSpeed = -0.35;
          // Mouse: the view follows the cursor (head-turn), no drag needed. Touch screens keep drag-to-look.
          const f = O.target.clone().sub(C.position).normalize(), y0 = Math.atan2(f.x, f.z), p0 = Math.asin(f.y);
          this.look = { eye: C.position.clone(), y0, p0, y: y0, p: p0, ty: y0, tp: p0 };
          O.enabled = !FINE;
        } else this.free(); }
      return true;
    },
    go(preset, instant) {
      const B = CFG.bowl, o = instant ? { instant: true } : {};
      if (preset === "overview") this.fly([(B.AX + CFG.R) * 1.25 + 110, 150, (B.AZ + CFG.R) * 1.25 + 135], [0, 8, 0], o);
      else if (preset === "city") this.fly([B.AX + CFG.R + 300, 260, B.AZ + CFG.R + 340], [0, 0, 0], o);
      else if (preset === "broadcast") this.fly([0, 42, B.AZ + 48], [0, 0, -6], o);
      else { const u = { E: 0, S: 0.25, W: 0.5, N: 0.75 }[preset], q = Geo.pt(u, 22), l = Math.hypot(q[0], q[1]), ox = q[0] / l, oz = q[1] / l; this.fly([q[0] - ox * 92, 28, q[1] - oz * 92], [q[0], 14, q[1]], o); }
    },
    block(bi) { const c = chunks[bi]; if (!c) return; const l = Math.hypot(c.cx, c.cz) || 1, fx = -c.cx / l, fz = -c.cz / l; this.fly([c.cx + fx * 26, c.cy + 9, c.cz + fz * 26], [c.cx, c.cy, c.cz]); },
    seat(i) {
      const fx = Math.sin(d.RT[i]), fz = Math.cos(d.RT[i]), ex = d.X[i] + fx * 0.05, ey = d.Y[i] + EYE, ez = d.Z[i] + fz * 0.05, l = Math.hypot(ex, ey, ez);
      this.fly([ex, ey, ez], [ex - (ex / l) * 0.5, ey - (ey / l) * 0.5, ez - (ez / l) * 0.5], { fov: 64, near: 0.08, lock: true });
    },
  };

  /* ---- picking: CPU ray vs seat points per chunk, rejecting seats hidden behind roof/walls ---- */
  const RC = new THREE.Raycaster(), mv = new THREE.Vector2();
  function pick(px, py) {
    if (!d) return -1;
    const r = R.domElement.getBoundingClientRect(); mv.set(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1); RC.setFromCamera(mv, C);
    const o = RC.ray.origin, dr = RC.ray.direction; let best = -1, bt = 1e9;
    for (let k = 0; k < chunks.length; k++) {
      const c = chunks[k], ox = c.cx - o.x, oy = c.cy - o.y, oz = c.cz - o.z, tc = ox * dr.x + oy * dr.y + oz * dr.z;
      if (ox * ox + oy * oy + oz * oz - tc * tc > c.rad * c.rad || tc < -c.rad || tc - c.rad > bt) continue;
      for (let i = c.start, e = c.start + c.count; i < e; i++) { const a = d.X[i] - o.x, b = d.Y[i] + 0.5 - o.y, g = d.Z[i] - o.z, t = a * dr.x + b * dr.y + g * dr.z; if (t < 0.25 || t >= bt) continue; if (a * a + b * b + g * g - t * t < 0.1) { bt = t; best = i; } }
    }
    if (best >= 0) { RC.far = bt - 0.4; if (RC.intersectObjects(OCCL.filter((q) => q.parent.visible), false).length) best = -1; RC.far = Infinity; }
    return best;
  }

  /* ---- pointer ---- */
  let pm = null, dn = null;
  const el = R.domElement;
  const onDown = (e) => { dn = [e.clientX, e.clientY]; };
  const onMove = (e) => { pm = [e.clientX, e.clientY, e.pointerType]; if (e.pointerType === "mouse") lookAim(e.clientX, e.clientY); };
  const onLeave = () => { pm = null; if (hover >= 0) { setHover(-1); cb.onHover?.(null, 0, 0); } };
  const onUp = (e) => {
    if (!dn || Cam.tw) { dn = null; return; }
    if (Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) < 6) { const i = pick(e.clientX, e.clientY); if (i >= 0) cb.onSeatClick?.(i); else cb.onMissed?.(); }
    dn = null;
  };
  const onWheel = (e) => { if (!Cam.lock || Cam.tw) return; e.preventDefault(); C.fov = Math.max(18, Math.min(75, C.fov + e.deltaY * 0.03)); C.updateProjectionMatrix(); need = true; };
  el.addEventListener("pointerdown", onDown); el.addEventListener("pointermove", onMove); el.addEventListener("pointerleave", onLeave); el.addEventListener("pointerup", onUp); el.addEventListener("wheel", onWheel, { passive: false });
  function hoverStep() {
    if (!pm || Cam.tw || pm[2] === "touch") return;
    const i = pick(pm[0], pm[1]);
    if (i !== hover) setHover(i);
    cb.onHover?.(i >= 0 ? i : null, pm[0], pm[1]);
    pm = null;
  }

  /* ---- sizing / inset (stadium centred between overlay panels) ---- */
  function resize() {
    W = container.clientWidth || W; H = container.clientHeight || H;
    R.setSize(W, H); C.aspect = W / H;
    const sh = app.inset ? (app.inset.left - app.inset.right) / 2 : 0;
    if (sh) C.setViewOffset(W, H, -sh, 0, W, H); else C.clearViewOffset();
    C.updateProjectionMatrix(); need = true;
  }
  const ro = new ResizeObserver(resize); ro.observe(container);

  /* ---- loop ---- */
  let fc = 0;
  function loop(now) {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    if (!d) return;
    hoverStep();
    const moving = Cam.step(now) || lookStep() || (O.enabled && O.update());
    if (moving) need = true;
    if (!need) return;
    if (fc++ % 8 == 0) LOD.update();
    flush();
    // Sky dome follows the camera so it never crosses the far plane.
    SKY.position.copy(C.position);
    R.setScissorTest(false); R.setViewport(0, 0, W, H); R.render(S, C);
    // Hover preview: the same scene from the hovered seat's eye, drawn into the card's rectangle.
    const pr = app.previewRect, ps = app.preview;
    if (pr && ps !== null && ps >= 0 && ps < d.N) {
      const fx = Math.sin(d.RT[ps]), fz = Math.cos(d.RT[ps]), ex = d.X[ps] + fx * 0.05, ey = d.Y[ps] + EYE, ez = d.Z[ps] + fz * 0.05;
      PC.position.set(ex, ey, ez); PC.aspect = pr.w / pr.h; PC.updateProjectionMatrix(); PC.lookAt(ex * 0.15, 0, ez * 0.15);
      const y = H - pr.y - pr.h;
      R.setScissorTest(true); R.setScissor(pr.x, y, pr.w, pr.h); R.setViewport(pr.x, y, pr.w, pr.h);
      const rv = RF.visible; RF.visible = true; SKY.position.copy(PC.position); R.render(S, PC); RF.visible = rv;
      R.setScissorTest(false); R.setViewport(0, 0, W, H);
    }
    need = false;
  }
  raf = requestAnimationFrame(loop);

  return {
    load(key) { build(key); },
    layout() { return d?.layout; },
    setPaint(p, blockColors) { app.paint = p; app.blockColors = blockColors || null; paintAll(); },
    setState(st) { app.state = st; paintAll(); },
    setSelected(sel) { app.selected = sel || new Set(); paintAll(); },
    setLight(k) { lightKey = LP[k] ? k : "day"; applyLight(); },
    setRoofVisible(v) { app.showRoof = v; if (RF) { RF.visible = v; R.shadowMap.needsUpdate = true; need = true; } },
    setRoofClosed(v) { setRt(v); },
    setInset(inset) { app.inset = inset || null; resize(); },
    setSurroundings(c) { setSurroundings(c); },
    /** Slow turntable for non-interactive showcases (degrees/sec-ish; 0 = off). */
    setAutoRotate(v) { O.autoRotate = !!v; O.autoRotateSpeed = v || 0; need = true; },
    setPreview(seat, rect) { app.preview = seat; app.previewRect = rect; need = true; },
    command(cmd) {
      if (!d || !cmd) return;
      if (cmd.kind === "preset") Cam.go(cmd.preset);
      else if (cmd.kind === "block") Cam.block(cmd.block);
      else if (cmd.kind === "seat") Cam.seat(cmd.seat);
    },
    dispose() {
      disposed = true; cancelAnimationFrame(raf); ro.disconnect();
      el.removeEventListener("pointerdown", onDown); el.removeEventListener("pointermove", onMove); el.removeEventListener("pointerleave", onLeave); el.removeEventListener("pointerup", onUp); el.removeEventListener("wheel", onWheel);
      if (ROOT) disposeTree(ROOT); ROOT = null; Pitch.dispose(); envRT?.dispose(); PM.dispose(); O.dispose(); R.dispose(); R.forceContextLoss(); el.remove(); R = null; needRender = () => {};
    },
  };
}
