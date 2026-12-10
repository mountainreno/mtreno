/* MTreno — Floor plans
   Sketch a plan in 2D (walls, rooms, doors, windows, fixtures, furniture), see it live in 3D
   (orbit, top view or walk through), pick finishes, get a takeoff, layout checks and AI ideas.
   Plans are saved as records of kind 'plan' (ids start with 'p-'). Units are feet; x right, y down. */
window.MTPlans = (() => {
let A = null; // app helpers, handed over by app.js
const init = api => { A = api; };
const esc = v => window.MRR.esc(v);
const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const TH = 0.375, EXT = 0.5417; // 4.5" interior, 6.5" exterior wall
const R2 = Math.PI / 180;

/* ---------- lengths ---------- */
const ft = f => { const neg = f < 0, t = Math.round(Math.abs(f) * 12), F = Math.floor(t / 12), I = t % 12;
  return (neg ? '-' : '') + (F ? F + '′' : '') + (I || !F ? (F ? ' ' : '') + I + '″' : ''); };
const parseLen = s => { s = String(s || '').trim().replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/ft|feet/gi, "'").replace(/in(ch(es)?)?$/i, '"'); if (!s) return NaN;
  let m = s.match(/^(\d+(?:\.\d+)?)\s*'\s*-?\s*(?:(\d+(?:\.\d+)?)\s*"?)?$/); if (m) return +m[1] + (m[2] ? +m[2] / 12 : 0);
  m = s.match(/^(\d+(?:\.\d+)?)\s*"$/); if (m) return +m[1] / 12;
  m = s.match(/^(\d+)\s+(\d+(?:\.\d+)?)$/); if (m) return +m[1] + +m[2] / 12;
  m = s.match(/^\d+(?:\.\d+)?$/); return m ? +s : NaN; };
const r1 = v => Math.round(v * 10) / 10;
const usd = v => '$' + Math.round(+v || 0).toLocaleString('en-US');
const sqft = v => Math.round(v).toLocaleString('en-US') + ' sq ft';

/* ---------- catalog: [key, label, width, depth, height, flags] — front of every item faces local +y ---------- */
const CAT = [
  ['Bath', [
    ['toilet', 'Toilet', 1.67, 2.33, 2.5, {wall: 1, front: 1.75}],
    ['vanity30', 'Vanity 30″', 2.5, 1.75, 2.83, {cab: 1, ctop: 1, sinks: 1, wall: 1, front: 1.75}],
    ['vanity36', 'Vanity 36″', 3, 1.75, 2.83, {cab: 1, ctop: 1, sinks: 1, wall: 1, front: 1.75}],
    ['vanity48', 'Vanity 48″', 4, 1.83, 2.83, {cab: 1, ctop: 1, sinks: 1, wall: 1, front: 1.75}],
    ['vanity72', 'Double vanity 72″', 6, 1.83, 2.83, {cab: 1, ctop: 1, sinks: 2, wall: 1, front: 1.75}],
    ['tub', 'Bathtub 60″', 5, 2.5, 1.67, {wall: 1}],
    ['freetub', 'Freestanding tub', 5.5, 2.67, 1.83, {}],
    ['shower', 'Shower 60×36', 5, 3, 0.25, {wall: 1, front: 2, frontW: 2, glass: 1}],
    ['shower36', 'Shower 36×36', 3, 3, 0.25, {wall: 1, front: 2, frontW: 2, glass: 1}],
    ['linen', 'Linen cabinet', 1.5, 1.5, 7, {cab: 1, wall: 1}],
  ]],
  ['Kitchen', [
    ['base', 'Base cabinet 36″', 3, 2, 3, {cab: 1, ctop: 1, wall: 1}],
    ['base24', 'Base cabinet 24″', 2, 2, 3, {cab: 1, ctop: 1, wall: 1}],
    ['base18', 'Base cabinet 18″', 1.5, 2, 3, {cab: 1, ctop: 1, wall: 1}],
    ['sinkbase', 'Sink base 36″', 3, 2, 3, {cab: 1, ctop: 1, sinks: 1, wall: 1, front: 3}],
    ['upper', 'Wall cabinet 36″', 3, 1, 2.5, {cab: 1, wall: 1, z: 4.5, upper: 1}],
    ['upper24', 'Wall cabinet 24″', 2, 1, 2.5, {cab: 1, wall: 1, z: 4.5, upper: 1}],
    ['range', 'Range 30″', 2.5, 2.17, 3, {wall: 1, front: 3, appl: 1}],
    ['fridge', 'Refrigerator 36″', 3, 2.5, 5.83, {wall: 1, front: 3, appl: 1}],
    ['dw', 'Dishwasher', 2, 2, 2.83, {wall: 1, front: 2.5, appl: 1}],
    ['hood', 'Range hood 30″', 2.5, 1.67, 2.5, {wall: 1, z: 5.25, upper: 1, hood: 1}],
    ['pantry', 'Pantry cabinet', 2, 2, 7, {cab: 1, wall: 1, front: 3}],
    ['island', 'Island 6×3', 6, 3, 3, {cab: 1, ctop: 1, around: 3.5}],
    ['island8', 'Island 8×4 with seating', 8, 4, 3, {cab: 1, ctop: 1, around: 3.5, seats: 1}],
  ]],
  ['Living & dining', [
    ['sofa', 'Sofa', 7, 3, 2.75, {wall: 1, soft: 1}],
    ['loveseat', 'Loveseat', 5, 3, 2.75, {wall: 1, soft: 1}],
    ['chair', 'Armchair', 2.75, 2.75, 2.75, {soft: 1}],
    ['coffee', 'Coffee table', 4, 2, 1.5, {table: 1}],
    ['tv', 'TV console', 5, 1.5, 2, {wall: 1, wood: 1}],
    ['dining', 'Dining table (6)', 6, 3.5, 2.5, {table: 1, chairs: 1}],
    ['roundtable', 'Round table (4)', 4, 4, 2.5, {table: 1, round: 1, chairs: 1}],
    ['rug', 'Area rug 8×10', 10, 8, 0.03, {rug: 1}],
    ['fireplace', 'Fireplace', 5, 1.5, 4.5, {wall: 1}],
  ]],
  ['Bedroom', [
    ['king', 'King bed', 6.33, 6.92, 2, {bed: 1, wall: 1}],
    ['queen', 'Queen bed', 5, 6.67, 2, {bed: 1, wall: 1}],
    ['full', 'Full bed', 4.5, 6.25, 2, {bed: 1, wall: 1}],
    ['twin', 'Twin bed', 3.25, 6.25, 2, {bed: 1, wall: 1}],
    ['nightstand', 'Nightstand', 2, 1.5, 2, {wall: 1, wood: 1}],
    ['dresser', 'Dresser', 5, 1.67, 2.75, {wall: 1, wood: 1, front: 2.5}],
    ['desk', 'Desk', 4, 2, 2.5, {wall: 1, table: 1}],
    ['wardrobe', 'Closet / wardrobe', 4, 2, 7, {wall: 1, wood: 1, front: 2.5}],
  ]],
  ['Utility & other', [
    ['washer', 'Washer', 2.25, 2.5, 3.25, {wall: 1, appl: 1, front: 3}],
    ['dryer', 'Dryer', 2.25, 2.5, 3.25, {wall: 1, appl: 1, front: 3}],
    ['wh', 'Water heater', 2, 2, 5, {round: 1}],
    ['furnace', 'Furnace', 2.5, 2.5, 4.5, {wall: 1, front: 2.5}],
    ['stairs', 'Stairs', 3, 10, 8, {stairs: 1}],
    ['column', 'Post / column', 0.75, 0.75, 8, {}],
    ['plant', 'Plant', 1.5, 1.5, 4, {round: 1, plant: 1}],
  ]],
];
const TYPES = {}; CAT.forEach(([g, l]) => l.forEach(([k, label, w, d, h, f]) => TYPES[k] = {k, g, label, w, d, h, ...f}));

/* ---------- finishes & selections ---------- */
// Floors: [label, base color, pattern]. Group = text before " — ".
const FLOORS = {
  lvp_oak: ['LVP — natural oak', '#c9a57d', 'plank'], lvp_white: ['LVP — whitewashed oak', '#ddd2c0', 'plank'], lvp_grey: ['LVP — weathered gray', '#a8a29a', 'plank'],
  lvp_hickory: ['LVP — rustic hickory', '#a5774f', 'plank'], lvp_espresso: ['LVP — espresso', '#4f3a2c', 'plank'],
  hw_white: ['Hardwood — white oak', '#d9c3a0', 'plank'], hw_walnut: ['Hardwood — walnut', '#6e4b32', 'plank'], hw_herring: ['Hardwood — oak herringbone', '#c79f72', 'herring'], hw_herring_dk: ['Hardwood — dark herringbone', '#6b4c35', 'herring'],
  tile_white: ['Tile — white 12×24', '#e9e6e1', 'tile'], tile_greige: ['Tile — greige 24×24', '#cdc5b8', 'tile24'], tile_marble: ['Tile — marble look', '#efeeea', 'marble'],
  tile_slate: ['Tile — dark slate', '#5c6166', 'tile'], tile_wood: ['Tile — wood-look plank', '#b08a64', 'plank'], tile_hex: ['Tile — small hex (bath)', '#f2f2f0', 'small'],
  tile_checker: ['Tile — black & white checker', '#efefea', 'checker'], tile_terra: ['Tile — terracotta', '#b8673f', 'tile24'],
  carpet: ['Carpet — beige', '#c9bba4', 'carpet'], carpet_gray: ['Carpet — soft gray', '#a9aaa8', 'carpet'],
  concrete: ['Other — polished concrete', '#a3a29e', 'plain'], none: ['Other — subfloor / unfinished', '#cdbb98', 'plain'],
};
const floorOpts = cur => { const g = {}; Object.entries(FLOORS).forEach(([k, f]) => { const [grp] = f[0].split(' — '); (g[grp] = g[grp] || []).push([k, (n => n[0].toUpperCase() + n.slice(1))(f[0].split(' — ')[1] || f[0])]); });
  return Object.entries(g).map(([grp, l]) => `<optgroup label="${esc(grp)}">${l.map(([k, n]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join(''); };
const floorName = k => (FLOORS[k] || FLOORS.none)[0];
const PAINT_GROUPS = [
  ['Whites', [['Bright white', '#f6f5f1'], ['Warm white', '#efe9dd'], ['Alabaster', '#ede6d6'], ['Swiss coffee', '#e9e2d3']]],
  ['Neutrals', [['Greige', '#d6cfc4'], ['Agreeable beige', '#d2c6b5'], ['Mushroom', '#bdb1a2'], ['Taupe', '#a39383']]],
  ['Grays', [['Soft gray', '#c9ccca'], ['Repose gray', '#c3c1bb'], ['Silver', '#adb0b0'], ['Slate', '#7c8287']]],
  ['Blues', [['Mist blue', '#c9d6dd'], ['Coastal blue', '#9db4c0'], ['Denim', '#5d7a92'], ['Navy', '#2e3f57']]],
  ['Greens', [['Sage', '#b9c3a8'], ['Eucalyptus', '#9caf9a'], ['Olive', '#7d7e5c'], ['Forest', '#3f5a48']]],
  ['Warm', [['Blush', '#e7cfc6'], ['Clay', '#d1a98a'], ['Terracotta', '#b56f50'], ['Mustard', '#c9a14e']]],
  ['Darks', [['Charcoal', '#4a4e52'], ['Iron', '#3b3c3d'], ['Plum', '#5b4552'], ['Black', '#26282a']]],
];
const PAINTS = PAINT_GROUPS.flatMap(g => g[1]);
const CABS = [['White', '#f3f2ee'], ['Cream', '#ece4d2'], ['Light gray', '#cfd1d0'], ['Greige', '#bfb5a7'], ['Sage', '#a9b59a'], ['Light blue', '#a9bfcc'], ['Navy', '#2f4560'],
  ['Forest green', '#3d5546'], ['Black', '#2b2c2e'], ['Natural oak', '#c49a6c'], ['White oak', '#d2b48c'], ['Walnut', '#6b4a33'], ['Espresso', '#3e2c22']];
const TOPS = [['White quartz', '#eeedea'], ['Calacatta look', '#f4f3f0'], ['Gray quartz', '#b8b8b5'], ['Butcher block', '#c08a55'], ['Soapstone', '#4b5052'],
  ['Black granite', '#2d2f31'], ['Concrete', '#9c9c98'], ['Beige laminate', '#d8ccb6']];
const DOORS = [['shaker', 'Shaker'], ['slab', 'Flat slab (modern)'], ['raised', 'Raised panel (traditional)'], ['glass', 'Glass front (wall cabinets)'], ['open', 'Open shelves (wall cabinets)']];
const HWS = [['bar', 'Bar pulls'], ['knob', 'Knobs'], ['cup', 'Cup pulls (drawers)'], ['edge', 'Edge pulls'], ['none', 'None — push to open']];
const HWFIN = [['Matte black', '#232323'], ['Brushed nickel', '#b9bbbb'], ['Brushed brass', '#c2a15c'], ['Polished chrome', '#dfe3e6'], ['Oil-rubbed bronze', '#4a3a2e'], ['Copper', '#b0704a']];
const SPLASH = [['none', 'None', '', ''], ['subway', 'White subway 3×6', '#f4f3ef', 'subway'], ['subway_sage', 'Sage subway 3×6', '#a9b59a', 'subway'], ['zellige', 'Zellige (handmade)', '#e6e0d2', 'zellige'],
  ['herring', 'Herringbone tile', '#ecebe6', 'herring'], ['hex', 'Small hexagon', '#f1f1ef', 'small'], ['marble', 'Marble slab', '#f2f1ee', 'marble'], ['match', 'Same as countertop', '', 'plain']];
const APPL = [['stainless', 'Stainless steel'], ['black', 'Black stainless'], ['white', 'White'], ['slate', 'Slate'], ['panel', 'Panel-ready (matches cabinets)']];
const VARIANTS = {fridge: [['french', 'French door'], ['sbs', 'Side-by-side'], ['top', 'Top freezer'], ['column', 'Column / single door']],
  range: [['gas', 'Gas'], ['induction', 'Induction / electric'], ['pro', 'Pro-style gas']], hood: [['chimney', 'Chimney (metal)'], ['wood', 'Wood / cabinet hood'], ['plaster', 'Plaster hood']]};
const STYLE0 = {wall: '#efe9dd', cab: '#f3f2ee', counter: '#eeedea', door: 'shaker', hw: 'bar', hwFin: '#232323', splash: 'subway', appl: 'stainless', island: ''};
const FURN = [['Gray', '#8a939b'], ['Oatmeal', '#cbbfa9'], ['Navy', '#3a4e6b'], ['Green', '#5d7360'], ['Rust', '#a6593a'], ['Wood', '#8b6b4a'], ['White', '#efefec'], ['Black', '#333']];
const nameOf = (list, v) => { const f = list.find(x => x[1] === v || x[0] === v); return f ? (f[0] === v ? f[1] : f[0]) : v; };

/* ---------- geometry ---------- */
const shadeHex = (hex, k) => { const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16), c = v => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0'); return '#' + c(n >> 16) + c(n >> 8 & 255) + c(n & 255); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const rot = (v, r) => { const c = Math.cos(r), s = Math.sin(r); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };
const winfo = w => { const L = dist(w.a, w.b) || 1e-6, u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L]; return {L, u, n: [-u[1], u[0]]}; };
const proj = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-9, t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2, tc = Math.max(0, Math.min(1, t)), q = [a[0] + dx * tc, a[1] + dy * tc]; return {t, tc, q, d: dist(p, q)}; };
const toLocal = (it, p) => rot([p[0] - it.x, p[1] - it.y], -(it.rot || 0) * R2);
const toWorld = (it, l) => { const v = rot(l, (it.rot || 0) * R2); return [it.x + v[0], it.y + v[1]]; };
const inItem = (it, p, pad = 0) => { const l = toLocal(it, p); return Math.abs(l[0]) <= it.w / 2 + pad && Math.abs(l[1]) <= it.d / 2 + pad; };
const polyArea = pts => pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const polyPerim = pts => pts.reduce((s, p, i) => s + dist(p, pts[(i + 1) % pts.length]), 0);
const inPoly = (p, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const centroid = pts => { let a = 0, x = 0, y = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], f = p[0] * q[1] - q[0] * p[1]; a += f; x += (p[0] + q[0]) * f; y += (p[1] + q[1]) * f; }); return a ? [x / (3 * a), y / (3 * a)] : pts[0]; };
// Average thickness of the walls around a room (so areas and sizes are measured inside the walls)
function roomTh(r, PP = P) { if (!PP) return TH; const on = q => r.pts.some((p, i) => proj(q, p, r.pts[(i + 1) % r.pts.length]).d < 0.05); const ws = PP.walls.filter(w => on(w.a) && on(w.b)); return ws.length ? ws.reduce((s, w) => s + (w.th || TH), 0) / ws.length : TH; }
const roomArea = (r, PP) => { const d = roomTh(r, PP) / 2; return Math.max(0, Math.abs(polyArea(r.pts)) - polyPerim(r.pts) * d + 4 * d * d); };
const bbox = pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return {x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys)}; };
function planPts(P) { const pts = []; P.walls.forEach(w => pts.push(w.a, w.b)); P.rooms.forEach(r => pts.push(...r.pts)); P.items.forEach(it => pts.push([it.x - it.w / 2, it.y - it.d / 2], [it.x + it.w / 2, it.y + it.d / 2])); return pts; }
const openPos = (P, o) => { const w = P.walls.find(x => x.id === o.wall); if (!w) return null; const {L, u, n} = winfo(w); return {w, L, u, n, c: [w.a[0] + u[0] * o.t * L, w.a[1] + u[1] * o.t * L]}; };
const joint = (P, w, end) => { const p = w[end]; return P.walls.some(x => x !== w && (dist(x.a, p) < 0.05 || dist(x.b, p) < 0.05)); };

/* ---------- building blocks (used by tools and templates) ---------- */
function newPlan(o = {}) { return {kind: 'plan', name: o.name || 'New plan', cust: o.cust || '', estId: o.estId || '', wallH: 8, walls: [], opens: [], rooms: [], items: [],
  style: {...STYLE0}, notes: '', created: new Date().toISOString(), updated: new Date().toISOString()}; }
// Add a wall from a to b, skipping any stretch an existing wall already covers (so rooms can share walls)
function addSeg(P, a, b, th = TH) {
  const L = dist(a, b); if (L < 0.25) return [];
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], along = p => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], off = p => Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]);
  let free = [[0, L]];
  P.walls.forEach(w => { if (off(w.a) > 0.08 || off(w.b) > 0.08) return; const s0 = Math.min(along(w.a), along(w.b)), s1 = Math.max(along(w.a), along(w.b));
    free = free.flatMap(([x0, x1]) => s1 <= x0 + 0.01 || s0 >= x1 - 0.01 ? [[x0, x1]] : [...(s0 > x0 ? [[x0, s0]] : []), ...(s1 < x1 ? [[s1, x1]] : [])]); });
  const at = s => [a[0] + u[0] * s, a[1] + u[1] * s];
  const out = free.filter(([x0, x1]) => x1 - x0 > 0.25).map(([x0, x1]) => ({id: 'w' + uid(), a: at(x0), b: at(x1), th}));
  P.walls.push(...out); return out;
}
function addRoom(P, pts, name, floor = 'lvp_oak', th = TH) { pts.forEach((p, i) => addSeg(P, p, pts[(i + 1) % pts.length], th)); const r = {id: 'r' + uid(), name, floor, pts: pts.map(p => [...p])}; P.rooms.push(r); return r; }
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
function nearestWall(P, p, max = 1e9) { let best = null; P.walls.forEach(w => { const pr = proj(p, w.a, w.b); if (pr.d < max && (!best || pr.d < best.d)) best = {w, ...pr}; }); return best; }
function addOpen(P, p, type = 'door', w) {
  const nw = nearestWall(P, p, 2); if (!nw) return null; const {L} = winfo(nw.w);
  const win = type === 'window', W = Math.min(w || (win ? 3 : type === 'slider' ? 6 : type === 'double' ? 5 : 2.67), Math.max(1, L - 0.4));
  const o = {id: 'o' + uid(), wall: nw.w.id, t: Math.max((W / 2 + 0.1) / L, Math.min(1 - (W / 2 + 0.1) / L, nw.tc)), w: W, h: win ? 4 : 6.67, sill: win ? 3 : 0, type, hinge: 'a', flip: false};
  P.opens.push(o); return o;
}
// Put an item flush against the nearest wall, facing into the room
function snapToWall(P, it, reach = 0.9) {
  const T = TYPES[it.t]; if (!T || !T.wall) return false;
  let best = null;
  P.walls.forEach(w => { const pr = proj([it.x, it.y], w.a, w.b); if (pr.t < -0.02 || pr.t > 1.02) return; const lim = it.d / 2 + (w.th || TH) / 2 + reach; if (pr.d < lim && (!best || pr.d < best.pr.d)) best = {w, pr}; });
  if (!best) return false;
  const {w, pr} = best, {n} = winfo(w); let s = Math.sign((it.x - pr.q[0]) * n[0] + (it.y - pr.q[1]) * n[1]) || 1; const N = [n[0] * s, n[1] * s];
  const off = (w.th || TH) / 2 + it.d / 2;
  it.rot = Math.round(Math.atan2(-N[0], N[1]) / R2 * 100) / 100; it.x = pr.q[0] + N[0] * off; it.y = pr.q[1] + N[1] * off; return true;
}
function mkItem(t, x, y, rotDeg = 0) { const T = TYPES[t]; const it = {id: 'i' + uid(), t, x, y, w: T.w, d: T.d, h: T.h, rot: rotDeg}; if (T.z) it.z = T.z; return it; }
function place(P, t, x, y, rotDeg = 0, snap = true) { const it = mkItem(t, x, y, rotDeg); if (snap) snapToWall(P, it); P.items.push(it); return it; }

/* ---------- templates ---------- */
const TEMPLATES = [
  ['blank', 'Blank', 'Start from nothing and draw your own walls.', () => {}],
  ['room', 'Empty room 12×14', 'One rectangle room to start from.', P => { addRoom(P, rect(0, 0, 14, 12), 'Room', 'lvp_oak', EXT); addOpen(P, [3, 12], 'door', 3); addOpen(P, [9, 0], 'window', 4); }],
  ['hallbath', 'Hall bath 5×8', 'Tub, toilet and vanity — the classic remodel.', P => {
    const W = 8 + TH, D = 5 + TH; addRoom(P, rect(0, 0, W, D), 'Bathroom', 'tile_hex');
    addOpen(P, [W - 1.6, D], 'door', 2.5); place(P, 'tub', 1.5, D / 2); place(P, 'toilet', 4.15, 1); place(P, 'vanity30', 6.9, 1); }],
  ['primarybath', 'Primary bath 10×12', 'Walk-in shower, freestanding tub, double vanity.', P => {
    addRoom(P, rect(0, 0, 12, 10), 'Primary bath', 'tile_marble', EXT); addOpen(P, [9.5, 10], 'door', 2.67); addOpen(P, [8.9, 0], 'window', 3);
    place(P, 'shower', 2.77, 1.6); place(P, 'freetub', 8.9, 1.9, 0, false); place(P, 'vanity72', 4, 9); place(P, 'toilet', 10.9, 5); place(P, 'linen', 1, 4.75); }],
  ['kitchen', 'Kitchen 14×16 with island', 'L-shaped cabinets, island, upper cabinets.', P => {
    addRoom(P, rect(0, 0, 16, 14), 'Kitchen', 'lvp_oak', EXT); addOpen(P, [9.8, 0], 'window', 3); addOpen(P, [12, 14], 'opening', 4);
    place(P, 'base', 1.8, 1); place(P, 'fridge', 4.8, 1.2); place(P, 'base24', 7.3, 1); place(P, 'sinkbase', 9.8, 1); place(P, 'dw', 12.3, 1); place(P, 'base24', 14.3, 1);
    place(P, 'base24', 1, 3.3); place(P, 'range', 1, 5.55); place(P, 'base24', 1, 7.8); place(P, 'base24', 1, 9.8);
    place(P, 'upper24', 7.3, 0.7); place(P, 'upper24', 14.3, 0.7); place(P, 'upper24', 0.7, 3.3); place(P, 'upper24', 0.7, 7.8); place(P, 'hood', 0.8, 5.55); place(P, 'island', 8.95, 7.85, 180, false); }],
  ['bedroom', 'Bedroom 12×12', 'Queen bed, nightstands, dresser and a closet.', P => {
    addRoom(P, rect(0, 0, 12, 12), 'Bedroom', 'carpet'); addRoom(P, rect(12, 6, 3, 6), 'Closet', 'carpet');
    addOpen(P, [12, 9], 'slider', 5); addOpen(P, [2.5, 12], 'door', 2.67); addOpen(P, [6, 0], 'window', 4);
    place(P, 'queen', 0.9, 5.5); place(P, 'nightstand', 0.9, 2); place(P, 'nightstand', 0.9, 9); place(P, 'dresser', 9.3, 1); }],
  ['house', 'Small home 2 bed / 1 bath', 'Open living & kitchen, two bedrooms, one bath — about 770 sq ft.', P => {
    addRoom(P, [[0, 0], [12, 0], [12, 8], [20, 8], [20, 24], [0, 24]], 'Living & kitchen', 'lvp_oak', EXT);
    addRoom(P, rect(12, 0, 8, 8), 'Bathroom', 'tile_hex'); addRoom(P, rect(20, 0, 12, 12), 'Bedroom 1', 'carpet'); addRoom(P, rect(20, 12, 12, 12), 'Bedroom 2', 'carpet');
    const edge = (p, q) => (p[0] < .01 && q[0] < .01) || (p[0] > 31.99 && q[0] > 31.99) || (p[1] < .01 && q[1] < .01) || (p[1] > 23.99 && q[1] > 23.99);
    P.walls.forEach(w => { w.th = edge(w.a, w.b) ? EXT : TH; });
    addOpen(P, [2.5, 24], 'door', 3); addOpen(P, [0, 14], 'window', 5); addOpen(P, [26, 0], 'window', 4); addOpen(P, [26, 24], 'window', 4); addOpen(P, [14, 24], 'slider', 6);
    addOpen(P, [17.2, 8], 'door', 2.5).flip = true; addOpen(P, [20, 10], 'door', 2.67).flip = true; addOpen(P, [20, 14], 'door', 2.67).flip = true;
    place(P, 'tub', 14.69, 1); place(P, 'toilet', 19, 4.2); place(P, 'vanity30', 13.8, 7);
    place(P, 'fridge', 1.8, 1.3); place(P, 'base', 4.8, 1.1); place(P, 'sinkbase', 7.8, 1.1); place(P, 'range', 10.55, 1.2); place(P, 'hood', 10.55, 0.9); place(P, 'island', 6.5, 8.8, 90, false);
    place(P, 'rug', 9, 18.8, 0, false); place(P, 'sofa', 9, 16.85, 0, false); place(P, 'coffee', 9, 20.1, 0, false); place(P, 'tv', 9, 23.4); place(P, 'dining', 15.5, 12.5, 90, false);
    place(P, 'queen', 31, 6); place(P, 'nightstand', 31.2, 2.45); place(P, 'nightstand', 31.2, 9.55); place(P, 'full', 31, 17); place(P, 'dresser', 23.6, 23.4); }],
];
function fromTemplate(key, o) { const P = newPlan(o), T = TEMPLATES.find(t => t[0] === key) || TEMPLATES[0]; T[3](P); if (!o.name) P.name = T[0] === 'blank' ? 'New plan' : T[1]; return P; }

/* =========================================================================
   Plans list
   ========================================================================= */
function thumb(P, w = 260, h = 160) {
  const pts = planPts(P); if (!pts.length) return `<svg viewBox="0 0 ${w} ${h}" class="pl-thumb"><text x="50%" y="52%" text-anchor="middle" class="pl-th-e">Empty plan</text></svg>`;
  const b = bbox(pts), pad = 1.5, bw = b.x1 - b.x0 + pad * 2, bh = b.y1 - b.y0 + pad * 2;
  return `<svg viewBox="${b.x0 - pad} ${b.y0 - pad} ${bw} ${bh}" preserveAspectRatio="xMidYMid meet" class="pl-thumb">
    ${P.rooms.map(r => `<polygon points="${r.pts.map(p => p.join(',')).join(' ')}" fill="${(FLOORS[r.floor] || FLOORS.none)[1]}" opacity=".55"/>`).join('')}
    ${P.items.filter(i => !TYPES[i.t]?.upper).map(i => `<g transform="translate(${i.x} ${i.y}) rotate(${i.rot || 0})"><rect x="${-i.w / 2}" y="${-i.d / 2}" width="${i.w}" height="${i.d}" class="pl-th-i"/></g>`).join('')}
    ${P.walls.map(w => `<line x1="${w.a[0]}" y1="${w.a[1]}" x2="${w.b[0]}" y2="${w.b[1]}" stroke-width="${w.th || TH}" class="pl-th-w"/>`).join('')}</svg>`;
}
/* ---------- projects: a drawing belongs to an estimate (job) or to a project folder you name ---------- */
const projKey = p => p.estId && A.S().recs[p.estId] ? p.estId : p.folder ? 'f:' + p.folder : '';
function projName(k) { if (!k) return 'Not in a project'; if (k.startsWith('f:')) return k.slice(2); const e = A.S().recs[k]; return e ? `${A.custName(e.cust) || 'Customer'} — ${e.title || e.no}` : 'Project'; }
function projSub(k) { if (!k) return 'Drawings without a project'; if (k.startsWith('f:')) return 'Project'; const e = A.S().recs[k]; return e ? `${e.no} · ${e.status || ''}` : ''; }
// Options for a "Project" dropdown: your named projects, then estimates/jobs
function projOptions(cur) {
  const folders = [...new Set(A.recs('plan').map(p => p.folder).concat(cur && cur.startsWith('f:') ? [cur.slice(2)] : []).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const ests = A.recs('est').sort((a, b) => (A.custName(a.cust) || '').localeCompare(A.custName(b.cust) || '') || String(b.no || '').localeCompare(String(a.no || '')));
  const o = (v, l) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
  return o('', '— Not in a project —') + `<option value="__new">+ New project…</option>`
    + (folders.length ? `<optgroup label="My projects">${folders.map(f => o('f:' + f, f)).join('')}</optgroup>` : '')
    + (ests.length ? `<optgroup label="Jobs (estimates)">${ests.map(e => o(e.id, `${A.custName(e.cust) || 'Customer'} — ${e.title || e.no} (${e.no})`)).join('')}</optgroup>` : '');
}
// Apply a project choice to a plan; '__new' asks for a name. Calls done() when finished.
function pickProject(P0, v, done) {
  if (v === '__new') { A.modal(`<h2>New project</h2><div class="sec"><label for="npj">Project name</label><input id="npj" placeholder="e.g. Smith basement finish"></div>
      <p class="note sec">Use this for jobs that don’t have an estimate yet. You can link the drawings to an estimate later.</p>
      <div class="row sec"><span class="sp"></span><button class="btn" data-close>Cancel</button><button class="btn pri" id="npj_ok">Create project</button></div>`);
    setTimeout(() => $('#npj') && $('#npj').focus(), 30);
    $('#npj_ok').onclick = () => { const n = $('#npj').value.trim(); if (!n) return $('#npj').focus(); $('#layer').innerHTML = ''; P0.folder = n.slice(0, 80); P0.estId = ''; done(); };
    return; }
  if (v.startsWith('f:')) { P0.folder = v.slice(2); P0.estId = ''; }
  else if (v) { P0.estId = v; P0.folder = ''; const e = A.S().recs[v]; if (e && e.cust) P0.cust = e.cust; }
  else { P0.estId = ''; P0.folder = ''; }
  done();
}
let curProj; // selected project on the Plans tab (undefined = none picked)
function list() {
  const ps = A.recs('plan').sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
  const groups = {}; ps.forEach(p => { const k = projKey(p); (groups[k] = groups[k] || []).push(p); });
  const keys = Object.keys(groups).filter(k => k).sort((a, b) => (groups[b][0].updated || '').localeCompare(groups[a][0].updated || ''));
  if (curProj !== undefined && !groups[curProj] && curProj !== '' && !(curProj.startsWith('f:') || A.S().recs[curProj])) curProj = undefined;
  if (curProj === undefined && innerWidth > 760) curProj = keys[0] ?? (groups[''] ? '' : undefined);
  const row = k => `<button class="td-job ${curProj === k ? 'on' : ''} ${k ? '' : 'gen'}" data-pj="${esc(k)}"><span class="td-n"><b>${esc(projName(k))}</b><span class="note">${esc(projSub(k))}</span></span><span class="td-c">${(groups[k] || []).length}</span></button>`;
  const cards = arr => `<div class="pl-cards sec">${arr.map(p => `<a class="card pl-card" href="#${esc(p.id)}">${thumb(p)}<b>${esc(p.name || 'Plan')}</b><span class="note">${esc(A.fmtD(String(p.updated || p.created || '').slice(0, 10)))}${p.cust && !p.estId ? ' · ' + esc(A.custName(p.cust)) : ''}</span></a>`).join('')}</div>`;
  let main = '<div class="td-empty"><div><h2>Pick a project</h2><p class="note">Choose a project on the left to see its drawings.</p></div></div>';
  if (curProj !== undefined) { const arr = groups[curProj] || [], e = curProj && !curProj.startsWith('f:') && A.S().recs[curProj];
    main = `<div class="row"><button class="btn ghost sm td-back" data-pj="__back">← All projects</button></div>
      <div class="row"><div><h2>${esc(projName(curProj))}</h2><div class="note">${arr.length} drawing${arr.length === 1 ? '' : 's'}${e ? ` · <a href="#${esc(curProj)}">Open ${esc(e.no)}</a>` : ''}</div></div><span class="sp"></span>
        ${curProj.startsWith('f:') ? `<button class="btn sm ghost" id="pjRen">Rename</button>` : ''}<button class="btn sm pri" id="pjNew">+ New drawing here</button></div>
      ${arr.length ? cards(arr) : '<p class="note sec">No drawings in this project yet.</p>'}`; }
  $('#app').innerHTML = `<div class="row"><div><h1>Floor plans</h1><p class="note">Sketch a room or a whole house, see it in 3D, try finishes, and get a takeoff and design ideas. Drawings are organized by project.</p></div><span class="sp"></span><button class="btn pri" id="plNew">+ New drawing</button></div>
    ${ps.length ? `<div class="td-wrap ${curProj !== undefined ? 'picked' : ''}"><div class="card td-side">${keys.length ? `<div class="td-h">Projects</div>${keys.map(row).join('')}` : ''}${groups[''] ? row('') : ''}
        <button class="btn sm ghost" id="pjAdd" style="margin:8px 6px">+ New project</button></div><div class="card td-main">${main}</div></div>`
      : `<div class="card sec empty"><h2>No drawings yet</h2><p>Start from a template — a bathroom, kitchen, bedroom or a small house — or draw from scratch. Put each drawing in a project (a job or estimate) to keep things organized.</p><button class="btn pri sec" id="plNew2">+ New drawing</button></div>`}`;
  document.querySelectorAll('[data-pj]').forEach(b => b.onclick = () => { curProj = b.dataset.pj === '__back' ? undefined : b.dataset.pj; list(); scrollTo(0, 0); });
  $('#plNew').onclick = () => newPlanModal(curProj !== undefined ? {proj: curProj} : {}); if ($('#plNew2')) $('#plNew2').onclick = () => newPlanModal();
  if ($('#pjNew')) $('#pjNew').onclick = () => newPlanModal({proj: curProj});
  if ($('#pjAdd')) $('#pjAdd').onclick = () => { const tmp = {}; pickProject(tmp, '__new', () => newPlanModal({proj: 'f:' + tmp.folder, name: tmp.folder})); };
  if ($('#pjRen')) $('#pjRen').onclick = () => { const old = curProj.slice(2); A.modal(`<h2>Rename project</h2><div class="sec"><label for="rpj">Project name</label><input id="rpj" value="${esc(old)}"></div><div class="row sec"><span class="sp"></span><button class="btn" data-close>Cancel</button><button class="btn pri" id="rpj_ok">Save</button></div>`);
    $('#rpj_ok').onclick = () => { const n = $('#rpj').value.trim().slice(0, 80); if (!n) return; A.recs('plan').filter(p => p.folder === old).forEach(p => { const {id: pid, ...d} = p; A.put(pid, {...d, folder: n, updated: new Date().toISOString()}); }); $('#layer').innerHTML = ''; curProj = 'f:' + n; list(); }; };
}
function newPlanModal(pre = {}) {
  const cs = A.recs('cust').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const proj = pre.proj !== undefined ? pre.proj : pre.estId || '';
  A.modal(`<h2>New drawing</h2>
    <div class="grid2 sec"><div><label for="np_name">Name</label><input id="np_name" value="${esc(pre.name || '')}" placeholder="e.g. Existing layout, Proposed kitchen"></div>
      <div><label for="np_p">Project</label><select id="np_p">${projOptions(proj)}</select></div></div>
    <div class="sec"><label for="np_c">Customer (optional)</label><select id="np_c"><option value="">— None —</option>${cs.map(c => `<option value="${esc(c.id)}" ${c.id === (pre.cust || (A.S().recs[proj] || {}).cust) ? 'selected' : ''}>${esc(c.name || 'Customer')}</option>`).join('')}</select></div>
    <label class="sec">Start from</label><div class="pl-tpls">${TEMPLATES.map(([k, l, d], i) => `<label class="pl-tpl"><input type="radio" name="np_t" value="${k}" ${i === (pre.tpl ? TEMPLATES.findIndex(t => t[0] === pre.tpl) : 2) ? 'checked' : ''}><span>${thumb(fromTemplate(k, {}), 120, 80)}<b>${esc(l)}</b><small class="note">${esc(d)}</small></span></label>`).join('')}</div>
    <div class="row sec"><span class="sp"></span><button class="btn" data-close>Cancel</button><button class="btn pri" id="np_ok">Create drawing</button></div>`);
  const keep = () => ({name: $('#np_name').value, cust: $('#np_c').value, tpl: (document.querySelector('[name=np_t]:checked') || {}).value});
  $('#np_p').onchange = () => { const v = $('#np_p').value, e = A.S().recs[v]; if (e && e.cust) $('#np_c').value = e.cust;
    if (v === '__new') { const k = keep(), tmp = {}; pickProject(tmp, '__new', () => newPlanModal({...k, proj: 'f:' + tmp.folder})); } };
  $('#np_ok').onclick = () => { const k = (document.querySelector('[name=np_t]:checked') || {}).value || 'blank';
    const P = fromTemplate(k, {name: $('#np_name').value.trim(), cust: $('#np_c').value}); pickProject(P, $('#np_p').value === '__new' ? '' : $('#np_p').value, () => {});
    if (!P.cust && $('#np_c').value) P.cust = $('#np_c').value; const nid = 'p-' + uid();
    A.put(nid, P); curProj = projKey({...P}); $('#layer').innerHTML = ''; location.hash = nid; };
}

/* =========================================================================
   Editor
   ========================================================================= */
let id = null, P = null, sel = null, tool = 'select', chain = null, chainStart = null, preview = null, V = {cx: 0, cy: 0, s: 30}, hist = [], fut = [], saveT = null, sideTab = 'look', mode = null, opt = {grid: true, ortho: true};
let ideas = null, ideasBusy = false;
const ptrs = new Map(); let drag = null, pinch = null;
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function editor(h) {
  const r = A.S().recs[h]; if (!r) { location.hash = 'plans'; return; }
  if (id !== h) { id = h; P = JSON.parse(JSON.stringify(r)); delete P.id; ['walls', 'opens', 'rooms', 'items'].forEach(k => P[k] = P[k] || []); P.style = {...newPlan().style, ...(P.style || {})};
    sel = null; tool = 'select'; chain = null; hist = []; fut = []; ideas = P.ideas || null; V = null; }
  if (!mode) mode = innerWidth >= 1000 ? 'split' : 'plan';
  const cs = A.recs('cust').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  $('#app').innerHTML = `<div class="row pl-top"><a class="btn ghost" href="#plans" id="plBack">← ${esc(projKey(P) ? projName(projKey(P)).slice(0, 28) : 'Plans')}</a><input id="plName" class="pl-name" value="${esc(P.name)}" aria-label="Plan name"><span class="note" id="plSv">Saved</span><span class="sp"></span>
      <button class="btn sm" id="plUndo" title="Undo (Ctrl+Z)">↶ Undo</button><button class="btn sm" id="plRedo" title="Redo">↷</button>
      <div class="seg pl-mode">${[['plan', '2D plan'], ['split', 'Both'], ['3d', '3D']].map(([k, l]) => `<button data-mode="${k}" class="${mode === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="pl-wrap m-${mode} sec">
      <div class="card pl-2d"><div class="pl-tools" role="toolbar" aria-label="Drawing tools">
        ${[['select', '👆', 'Select', 'Select and move things'], ['wall', '✏️', 'Walls', 'Draw walls'], ['room', '▭', 'Room', 'Draw a rectangle room'], ['door', '🚪', 'Door', 'Add a door'], ['window', '🪟', 'Window', 'Add a window']].map(([k, i, l, t]) => `<button class="pl-tool ${tool === k ? 'on' : ''}" data-tool="${k}" title="${t}"><span>${i}</span>${l}</button>`).join('')}
        <button class="pl-tool" id="plAdd" title="Add fixtures and furniture"><span>🛋️</span>Items</button>
        <span class="pl-tsep"></span>
        <button class="pl-tool sm ${opt.grid ? 'on' : ''}" data-opt="grid" title="Snap to a 6-inch grid"><span>#</span>Snap</button>
        <button class="pl-tool sm ${opt.ortho ? 'on' : ''}" data-opt="ortho" title="Keep walls straight or at 45°"><span>∟</span>Square</button></div>
        <div class="pl-canvas"><svg id="plSvg" aria-label="Floor plan drawing"></svg>
          <div class="pl-zoom"><button data-z="1.25" aria-label="Zoom in">+</button><button data-z="0.8" aria-label="Zoom out">−</button><button data-z="fit" aria-label="Fit plan">⤢</button></div>
          <div class="pl-hint" id="plHint"></div></div></div>
      <div class="card pl-3d"><div class="pl-3dbar"><div class="seg">${[['orbit', 'Orbit'], ['top', 'Top'], ['walk', 'Walk through']].map(([k, l]) => `<button data-cam="${k}">${l}</button>`).join('')}</div><span class="sp"></span>
          <label class="pl-chk"><input type="checkbox" id="plCut"> Low walls</label></div>
        <div id="pl3d" class="pl-3dv"><div class="pl-3dmsg">Loading 3D…</div></div><div class="pl-hint" id="pl3dHint">Drag to spin · pinch or scroll to zoom · two fingers to move</div></div>
    </div>
    <div class="pl-bottom sec"><div class="card" id="plInsp"></div>
      <div class="card"><div class="seg pl-stabs">${[['look', '🎨 Finishes'], ['take', '📏 Takeoff'], ['ideas', '✨ Checks & ideas']].map(([k, l]) => `<button data-stab="${k}" class="${sideTab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="plSide" class="sec"></div></div></div>`;
  $('#plName').oninput = () => { P.name = $('#plName').value; save(); };
  $('#plBack').onclick = () => { curProj = projKey(P); };
  $('#plUndo').onclick = undo; $('#plRedo').onclick = redo;
  document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode; editor(id); });
  document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  document.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => { opt[b.dataset.opt] = !opt[b.dataset.opt]; b.classList.toggle('on', opt[b.dataset.opt]); });
  document.querySelectorAll('[data-stab]').forEach(b => b.onclick = () => { sideTab = b.dataset.stab; document.querySelectorAll('[data-stab]').forEach(x => x.classList.toggle('on', x === b)); drawSide(); });
  document.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { if (b.dataset.z === 'fit') fit(); else zoomAt(+b.dataset.z); draw(); });
  $('#plAdd').onclick = catalogModal;
  bindSvg(); requestAnimationFrame(() => { if (!V) fit(); draw(); });
  drawInsp(); drawSide(); hint();
  if (mode !== 'plan') mount3d(); else park3d();
}
function setTool(t) { tool = t; chain = null; chainStart = null; preview = null; document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); hint(); draw(); }
function hint() { const el = $('#plHint'); if (!el) return;
  el.textContent = {select: 'Tap to select · drag to move · drag empty space to pan · pinch or scroll to zoom', wall: chain ? 'Tap or drag to the next corner · tap the first corner to close the room · Done when finished' : 'Tap where the wall starts (or drag the wall out)',
    room: 'Drag a rectangle (or tap two corners) to make a room', door: 'Tap on a wall to put a door there', window: 'Tap on a wall to put a window there'}[tool] || '';
  if (tool === 'wall' && chain) el.innerHTML = esc(el.textContent) + ' <button class="btn sm pri" id="plDone">Done</button>';
  const d = $('#plDone'); if (d) d.onclick = e => { e.stopPropagation(); chain = null; chainStart = null; preview = null; hint(); draw(); }; }

/* ---------- history + saving ---------- */
function snap() { hist.push(JSON.stringify(P)); if (hist.length > 80) hist.shift(); fut = []; }
function undo() { if (!hist.length) return A.toast('Nothing to undo'); fut.push(JSON.stringify(P)); P = JSON.parse(hist.pop()); fixSel(); changed(true); }
function redo() { if (!fut.length) return; hist.push(JSON.stringify(P)); P = JSON.parse(fut.pop()); fixSel(); changed(true); }
function fixSel() { if (sel && !find(sel)) sel = null; }
function find(s) { const k = {wall: 'walls', item: 'items', open: 'opens', room: 'rooms'}[s.k]; return k && P[k].find(x => x.id === s.id); }
function save() { const s = $('#plSv'); if (s) s.textContent = 'Saving…'; clearTimeout(saveT); saveT = setTimeout(flush, 700); }
function flush() { if (!saveT || !id || !P) return; clearTimeout(saveT); saveT = null; P.updated = new Date().toISOString(); A.put(id, JSON.parse(JSON.stringify(P))); const s = $('#plSv'); if (s) s.textContent = 'Saved'; }
addEventListener('hashchange', flush); addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
let sideT = null;
function changed(insp) { draw(); need3d(); save(); if (insp) drawInsp(); clearTimeout(sideT); sideT = setTimeout(drawSide, 250); }

/* ---------- view ---------- */
function svgSize() { const s = $('#plSvg'); return s ? [s.clientWidth || 600, s.clientHeight || 400] : [600, 400]; }
function fit() { const pts = planPts(P), [w, h] = svgSize(); if (!pts.length) { V = {cx: 10, cy: 8, s: Math.min(w / 24, h / 18)}; return; }
  const b = bbox(pts), bw = Math.max(6, b.x1 - b.x0), bh = Math.max(6, b.y1 - b.y0); V = {cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, s: Math.max(4, Math.min(160, Math.min(w / (bw + 4), h / (bh + 4))))}; }
function zoomAt(f, cl) { const [w, h] = svgSize(), r = $('#plSvg').getBoundingClientRect(); const px = cl ? cl[0] - r.left - w / 2 : 0, py = cl ? cl[1] - r.top - h / 2 : 0;
  const wx = V.cx + px / V.s, wy = V.cy + py / V.s; V.s = Math.max(3, Math.min(250, V.s * f)); V.cx = wx - px / V.s; V.cy = wy - py / V.s; }
function world(e) { const r = $('#plSvg').getBoundingClientRect(); return [V.cx + (e.clientX - r.left - r.width / 2) / V.s, V.cy + (e.clientY - r.top - r.height / 2) / V.s]; }
const g6 = v => Math.round(v * 2) / 2;
function snapPt(p, from) {
  const tol = 14 / V.s; let best = null;
  P.walls.forEach(w => ['a', 'b'].forEach(k => { const d = dist(w[k], p); if (d < tol && (!best || d < best.d)) best = {d, p: [...w[k]]}; }));
  if (chainStart && dist(chainStart, p) < tol) best = {d: 0, p: [...chainStart]};
  if (best) return best.p;
  if (from && opt.ortho) { const dx = p[0] - from[0], dy = p[1] - from[1], a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4; let L = dx * Math.cos(a) + dy * Math.sin(a); L = opt.grid ? g6(L) : Math.round(L * 12) / 12;
    const q = [from[0] + Math.cos(a) * L, from[1] + Math.sin(a) * L];
    const on = nearestWall(P, q, 8 / V.s); return on && on.tc > 0.001 && on.tc < 0.999 ? on.q : q; }
  const on = nearestWall(P, p, 10 / V.s); if (on) return on.q;
  return opt.grid ? [g6(p[0]), g6(p[1])] : p;
}

/* ---------- 2D drawing ---------- */
function itemSym(it) {
  const T = TYPES[it.t] || {}, w = it.w, d = it.d, x0 = -w / 2, y0 = -d / 2, L = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  const R = (x, y, ww, hh, rx = 0, c = '') => `<rect x="${x}" y="${y}" width="${ww}" height="${hh}" rx="${rx}" ${c ? `class="${c}"` : ''}/>`, E = (cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`;
  let s = T.round ? E(0, 0, w / 2, d / 2) : R(x0, y0, w, d, T.soft ? 0.25 : 0.04);
  if (it.t === 'toilet') s = R(x0 + 0.05, y0, w - 0.1, 0.6, 0.08) + E(0, y0 + 0.6 + (d - 0.6) / 2, w * 0.4, (d - 0.6) / 2);
  else if (T.sinks) { const n = T.sinks; for (let i = 0; i < n; i++) s += E(x0 + w * (i + 0.5) / n, 0.05, Math.min(0.62, w / n * 0.3), d * 0.25); }
  else if (it.t === 'tub') s += R(x0 + 0.25, y0 + 0.22, w - 0.5, d - 0.44, 0.5);
  else if (it.t === 'freetub') s += E(0, 0, w / 2 - 0.25, d / 2 - 0.22);
  else if (T.glass) s += `<circle cx="0" cy="0" r="0.18"/>` + L(x0, y0, w / 2, d / 2) + L(w / 2, y0, x0, d / 2);
  else if (T.upper) s = `<rect x="${x0}" y="${y0}" width="${w}" height="${d}" class="pl-up"/>`;
  else if (it.t === 'range') [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => s += `<circle cx="${a * w / 4.5}" cy="${b * d / 5}" r="${Math.min(w, d) * 0.14}"/>`);
  else if (it.t === 'island' || it.t === 'island8') s += R(x0 + 0.12, y0 + 0.12, w - 0.24, d - 0.24 - (T.seats ? 0.8 : 0));
  else if (T.bed) s += R(x0 + 0.15, y0 + 0.2, w / 2 - 0.3, 0.9, 0.2) + R(0.15, y0 + 0.2, w / 2 - 0.3, 0.9, 0.2) + L(x0, y0 + d * 0.45, w / 2, y0 + d * 0.45);
  else if (T.soft) s += R(x0, y0, w, d * 0.28, 0.2) + R(x0, y0, w * 0.1 + 0.25, d, 0.2) + R(w / 2 - w * 0.1 - 0.25, y0, w * 0.1 + 0.25, d, 0.2);
  else if (T.chairs && !T.round) { const n = Math.max(1, Math.round(w / 2.2)); for (let i = 0; i < n; i++) { const cx = x0 + w * (i + 0.5) / n - 0.7; s += R(cx, y0 - 1.3, 1.4, 1.2, 0.2) + R(cx, d / 2 + 0.1, 1.4, 1.2, 0.2); } }
  else if (T.chairs) [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([a, b]) => s += R(a * (w / 2 + 0.75) - 0.7, b * (d / 2 + 0.75) - 0.7, 1.4, 1.4, 0.2));
  else if (T.stairs) { const n = Math.round(d / 0.85); for (let i = 1; i < n; i++) s += L(x0, y0 + i * d / n, w / 2, y0 + i * d / n); s += L(0, d / 2 - 0.3, 0, y0 + 0.5) + `<path d="M -0.4 ${y0 + 1.1} L 0 ${y0 + 0.5} L 0.4 ${y0 + 1.1}"/>`; }
  else if (T.rug) s = `<rect x="${x0}" y="${y0}" width="${w}" height="${d}" class="pl-rug"/>`;
  else if (T.plant) s += `<circle cx="0" cy="0" r="${w / 4}"/>`;
  const lab = {fridge: 'REF', dw: 'DW', washer: 'W', dryer: 'D', wh: 'WH', furnace: 'FAU', fireplace: 'FP', hood: 'HOOD', linen: 'LIN', pantry: 'PANTRY', wardrobe: 'CLOSET', tv: 'TV'}[it.t];
  if (lab) s += `<text x="0" y="0" class="pl-it-t" font-size="${Math.min(0.55, w / lab.length * 0.9, d * 0.5)}" dy=".35em" transform="rotate(${-(it.rot || 0)})">${lab}</text>`;
  return s;
}
function wallPoly(w) { const {u, n} = winfo(w), t = (w.th || TH) / 2, ea = joint(P, w, 'a') ? t : 0, eb = joint(P, w, 'b') ? t : 0;
  const a = [w.a[0] - u[0] * ea, w.a[1] - u[1] * ea], b = [w.b[0] + u[0] * eb, w.b[1] + u[1] * eb];
  return [[a[0] + n[0] * t, a[1] + n[1] * t], [b[0] + n[0] * t, b[1] + n[1] * t], [b[0] - n[0] * t, b[1] - n[1] * t], [a[0] - n[0] * t, a[1] - n[1] * t]]; }
const pstr = pts => pts.map(p => `${r3(p[0])},${r3(p[1])}`).join(' '); const r3 = v => Math.round(v * 1000) / 1000;
function draw() {
  const svg = $('#plSvg'); if (!svg || !V) return; const [W, H] = svgSize(), s = V.s, px = 1 / s, x0 = V.cx - W / 2 / s, y0 = V.cy - H / 2 / s;
  svg.setAttribute('viewBox', `${x0} ${y0} ${W / s} ${H / s}`);
  let g = '';
  // grid
  const step = s > 14 ? 1 : s > 5 ? 5 : 10;
  let gl = ''; for (let x = Math.floor(x0 / step) * step; x < x0 + W / s; x += step) gl += `M${x} ${y0}V${y0 + H / s}`; for (let y = Math.floor(y0 / step) * step; y < y0 + H / s; y += step) gl += `M${x0} ${y}H${x0 + W / s}`;
  let gm = ''; if (step === 1) { for (let x = Math.floor(x0 / 5) * 5; x < x0 + W / s; x += 5) gm += `M${x} ${y0}V${y0 + H / s}`; for (let y = Math.floor(y0 / 5) * 5; y < y0 + H / s; y += 5) gm += `M${x0} ${y}H${x0 + W / s}`; }
  g += `<path d="${gl}" class="pl-grid" stroke-width="${px}"/>${gm ? `<path d="${gm}" class="pl-grid2" stroke-width="${px}"/>` : ''}`;
  // rooms
  P.rooms.forEach(r => { const on = sel && sel.k === 'room' && sel.id === r.id; g += `<polygon points="${pstr(r.pts)}" fill="${(FLOORS[r.floor] || FLOORS.none)[1]}" class="pl-room ${on ? 'on' : ''}" stroke-width="${3 * px}"/>`; });
  // items (rugs first, uppers last)
  const ord = [...P.items].sort((a, b) => (TYPES[a.t]?.rug ? -1 : TYPES[a.t]?.upper ? 1 : 0) - (TYPES[b.t]?.rug ? -1 : TYPES[b.t]?.upper ? 1 : 0));
  ord.forEach(it => { const on = sel && sel.k === 'item' && sel.id === it.id; g += `<g transform="translate(${r3(it.x)} ${r3(it.y)}) rotate(${it.rot || 0})" class="pl-it ${on ? 'on' : ''}" stroke-width="${(on ? 2.2 : 1.1) * px}" ${it.color ? `style="--itc:${esc(it.color)}"` : ''}>${itemSym(it)}</g>`; });
  // walls
  P.walls.forEach(w => { const on = sel && sel.k === 'wall' && sel.id === w.id; g += `<polygon points="${pstr(wallPoly(w))}" class="pl-wall ${on ? 'on' : ''} ${(w.th || TH) > 0.45 ? 'ext' : ''}" stroke-width="${px}" ${w.color ? `style="--wc:${esc(w.color)}"` : ''}/>`; });
  // openings
  P.opens.forEach(o => { const q = openPos(P, o); if (!q) return; const {u, n, c, w} = q, hw = o.w / 2, t = (w.th || TH) / 2 + 0.5 * px, on = sel && sel.k === 'open' && sel.id === o.id;
    const at = (s1, s2) => [c[0] + u[0] * s1 + n[0] * s2, c[1] + u[1] * s1 + n[1] * s2];
    g += `<g class="pl-op ${on ? 'on' : ''}" stroke-width="${(on ? 2.4 : 1.3) * px}"><polygon points="${pstr([at(-hw, t), at(hw, t), at(hw, -t), at(-hw, -t)])}" class="pl-gap"/>`;
    const sg = o.flip ? -1 : 1, hs = o.hinge === 'b' ? 1 : -1;
    const leaf = (hx, len, dir) => { const H0 = at(hx, sg * t), tip = at(hx, sg * (t + len)), J = at(hx + dir * len, sg * t); const cr = (tip[0] - H0[0]) * (J[1] - H0[1]) - (tip[1] - H0[1]) * (J[0] - H0[0]);
      return `<line x1="${r3(H0[0])}" y1="${r3(H0[1])}" x2="${r3(tip[0])}" y2="${r3(tip[1])}" class="pl-leaf"/><path d="M${r3(tip[0])} ${r3(tip[1])} A${len} ${len} 0 0 ${cr > 0 ? 1 : 0} ${r3(J[0])} ${r3(J[1])}" class="pl-arc" stroke-width="${px}"/>`; };
    if (o.type === 'door') g += leaf(hs * hw, o.w, -hs);
    else if (o.type === 'double') g += leaf(-hw, hw, 1) + leaf(hw, hw, -1);
    else if (o.type === 'window') { const a1 = at(-hw, t * 0.35), a2 = at(hw, t * 0.35), b1 = at(-hw, -t * 0.35), b2 = at(hw, -t * 0.35); g += `<polyline points="${pstr([at(-hw, t), at(-hw, -t)])}"/><polyline points="${pstr([at(hw, t), at(hw, -t)])}"/><line x1="${a1[0]}" y1="${a1[1]}" x2="${a2[0]}" y2="${a2[1]}"/><line x1="${b1[0]}" y1="${b1[1]}" x2="${b2[0]}" y2="${b2[1]}"/>`; }
    else if (o.type === 'slider') { const p1 = [at(-hw, t * 0.3), at(0.1, t * 0.3)], p2 = [at(-0.1, -t * 0.3), at(hw, -t * 0.3)]; g += `<polyline points="${pstr(p1)}" stroke-width="${2 * px}"/><polyline points="${pstr(p2)}" stroke-width="${2 * px}"/>`; }
    else if (o.type === 'pocket') { const p1 = [at(-hw, 0), at(-hw - o.w * 0.9, 0)]; g += `<polyline points="${pstr(p1)}" stroke-dasharray="${3 * px} ${2 * px}"/>`; }
    else g += `<polyline points="${pstr([at(-hw, t), at(-hw, -t)])}"/><polyline points="${pstr([at(hw, t), at(hw, -t)])}"/>`;
    g += '</g>'; });
  // dimensions
  const fs = 11 * px, pb = P.walls.length ? bbox(P.walls.flatMap(w => [w.a, w.b])) : null, pc = pb ? [(pb.x0 + pb.x1) / 2, (pb.y0 + pb.y1) / 2] : [0, 0];
  if (s > 6) P.walls.forEach(w => { const {L, n} = winfo(w); if (L < 1.5 && !(sel && sel.id === w.id)) return; const m = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], off = (w.th || TH) / 2 + 9 * px;
    let ang = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]) / R2; if (ang > 90 || ang <= -90) ang += 180;
    const sd = (m[0] - pc[0]) * n[0] + (m[1] - pc[1]) * n[1] >= 0 ? 1 : -1, tp = [m[0] + n[0] * off * sd, m[1] + n[1] * off * sd];
    g += `<text x="${r3(tp[0])}" y="${r3(tp[1])}" font-size="${fs}" class="pl-dim" transform="rotate(${r3(ang)} ${r3(tp[0])} ${r3(tp[1])})" dy=".35em">${ft(L)}</text>`; });
  // room labels
  P.rooms.forEach(r => { const c = centroid(r.pts); g += `<text x="${r3(c[0])}" y="${r3(c[1])}" class="pl-rl" font-size="${13 * px}">${esc(r.name || 'Room')}</text><text x="${r3(c[0])}" y="${r3(c[1] + 15 * px)}" class="pl-ra" font-size="${11 * px}">${sqft(roomArea(r))}</text>`; });
  // selected handles + size
  if (sel && sel.k === 'wall') { const w = find(sel); if (w) ['a', 'b'].forEach(k => g += `<circle cx="${w[k][0]}" cy="${w[k][1]}" r="${7 * px}" class="pl-hd" stroke-width="${2 * px}"/>`); }
  if (sel && sel.k === 'item') { const it = find(sel); if (it) { g += `<text x="${r3(it.x)}" y="${r3(it.y - Math.max(it.w, it.d) / 2 - 10 * px)}" class="pl-dim sel" font-size="${fs}">${ft(it.w)} × ${ft(it.d)}</text>`;
    const hp = toWorld(it, [0, -it.d / 2 - 22 * px]); g += `<line x1="${r3(it.x)}" y1="${r3(it.y)}" x2="${r3(hp[0])}" y2="${r3(hp[1])}" class="pl-rotl" stroke-width="${px}"/><circle cx="${r3(hp[0])}" cy="${r3(hp[1])}" r="${8 * px}" class="pl-hd rot" stroke-width="${2 * px}"/>`; } }
  // previews
  if (preview && preview.k === 'wall') { const [a, b] = preview.pts; g += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="pl-prev" stroke-width="${TH}"/><circle cx="${a[0]}" cy="${a[1]}" r="${5 * px}" class="pl-hd"/>`;
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; g += `<text x="${m[0]}" y="${m[1] - 14 * px}" class="pl-dim sel" font-size="${13 * px}">${ft(dist(a, b))}</text>`; }
  if (preview && preview.k === 'room') { const [a, b] = preview.pts, x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]);
    g += `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="pl-prev r" stroke-width="${2 * px}"/><text x="${x + w / 2}" y="${y + h / 2}" class="pl-dim sel" font-size="${13 * px}">${ft(w)} × ${ft(h)}</text>`; }
  if (chain && tool === 'wall') g += `<circle cx="${chain[0]}" cy="${chain[1]}" r="${6 * px}" class="pl-hd"/>`;
  svg.innerHTML = g;
}

/* ---------- pointer interaction (2D) ---------- */
let chainPts = [];
function bindSvg() {
  const svg = $('#plSvg'); if (!svg) return;
  svg.onpointerdown = e => { try { svg.setPointerCapture(e.pointerId); } catch (x) {} ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = {d: dist(a, b) || 1, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], V: {...V}}; if (drag && drag.moved && drag.k !== 'pan') { undo(); fut.pop(); } drag = null; if (preview && preview.k === 'room' && !preview.tap) preview = null; draw(); return; }
    if (ptrs.size > 2) return; down(world(e), e); };
  svg.onpointermove = e => { if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && ptrs.size >= 2) { const [a, b] = [...ptrs.values()], r = svg.getBoundingClientRect(), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      V.s = Math.max(3, Math.min(250, pinch.V.s * dist(a, b) / pinch.d));
      const wx = pinch.V.cx + (pinch.m[0] - r.left - r.width / 2) / pinch.V.s, wy = pinch.V.cy + (pinch.m[1] - r.top - r.height / 2) / pinch.V.s;
      V.cx = wx - (m[0] - r.left - r.width / 2) / V.s; V.cy = wy - (m[1] - r.top - r.height / 2) / V.s; draw(); return; }
    if (e.pointerType === 'touch' && !ptrs.has(e.pointerId)) return; move(world(e), e); };
  const end = e => { const had = ptrs.delete(e.pointerId); if (pinch) { if (ptrs.size < 2) pinch = null; drag = null; return; } if (had) up(world(e), e); };
  svg.onpointerup = end; svg.onpointercancel = e => { ptrs.delete(e.pointerId); pinch = null; drag = null; if (preview && preview.k === 'room') preview = null; draw(); };
  svg.onwheel = e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), [e.clientX, e.clientY]); draw(); };
  svg.ondblclick = () => { if (tool === 'wall') endChain(); };
}
function endChain() { chain = null; chainStart = null; chainPts = []; preview = null; hint(); draw(); }
const drawOrd = () => [...P.items].sort((a, b) => (TYPES[a.t]?.rug ? -1 : TYPES[a.t]?.upper ? 1 : 0) - (TYPES[b.t]?.rug ? -1 : TYPES[b.t]?.upper ? 1 : 0));
function hit(p) {
  const tol = 10 / V.s;
  if (sel && sel.k === 'wall') { const w = find(sel); if (w) for (const k of ['a', 'b']) if (dist(w[k], p) < tol * 1.5) return {k: 'end', id: w.id, end: k}; }
  if (sel && sel.k === 'item') { const it = find(sel); if (it) { const hp = toWorld(it, [0, -it.d / 2 - 22 / V.s]); if (dist(hp, p) < tol * 1.5) return {k: 'rot', id: it.id}; } }
  for (const o of P.opens) { const q = openPos(P, o); if (!q) continue; const rx = p[0] - q.c[0], ry = p[1] - q.c[1]; if (Math.abs(rx * q.u[0] + ry * q.u[1]) < o.w / 2 && Math.abs(rx * q.n[0] + ry * q.n[1]) < (q.w.th || TH) / 2 + tol) return {k: 'open', id: o.id}; }
  for (const it of drawOrd().reverse()) if (inItem(it, p, 2 / V.s)) return {k: 'item', id: it.id};
  for (const w of P.walls) if (proj(p, w.a, w.b).d < (w.th || TH) / 2 + tol * 0.6) return {k: 'wall', id: w.id};
  for (const r of [...P.rooms].reverse()) if (inPoly(p, r.pts)) return {k: 'room', id: r.id};
  return null;
}
// Move many points at once (wall ends and room corners that sit on them), from the state before the drag
function movePts(base, pairs) {
  const near = (q, f) => Math.abs(q[0] - f[0]) < 0.05 && Math.abs(q[1] - f[1]) < 0.05;
  base.walls.forEach((bw, i) => ['a', 'b'].forEach(k => { const pr = pairs.find(([f]) => near(bw[k], f)); if (pr) P.walls[i][k] = [bw[k][0] + pr[1][0] - pr[0][0], bw[k][1] + pr[1][1] - pr[0][1]]; }));
  base.rooms.forEach((br, i) => br.pts.forEach((q, j) => { const pr = pairs.find(([f]) => near(q, f)); if (pr && P.rooms[i]) P.rooms[i].pts[j] = [q[0] + pr[1][0] - pr[0][0], q[1] + pr[1][1] - pr[0][1]]; }));
}
function down(p, e) {
  if (tool === 'select') { const h = hit(p);
    if (h && h.k !== 'end' && h.k !== 'rot') { if (!sel || sel.id !== h.id) { sel = {k: h.k, id: h.id}; drawInsp(); } } else if (!h && sel) { sel = null; drawInsp(); }
    drag = h && h.k !== 'room' ? {...h, p0: p, moved: false} : {k: 'pan', c0: [e.clientX, e.clientY], v0: {...V}};
    draw(); return; }
  if (tool === 'wall') { const q = snapPt(p, chain); if (!chain) { chain = q; chainStart = q; chainPts = [q]; } drag = {k: 'wallpt'}; preview = {k: 'wall', pts: [chain, q]}; hint(); draw(); return; }
  if (tool === 'room') { const q = snapPt(p); if (preview && preview.k === 'room' && preview.tap) { finishRoom(preview.pts[0], q); return; } preview = {k: 'room', pts: [q, q]}; drag = {k: 'room'}; draw(); return; }
  if (tool === 'door' || tool === 'window') { const nw = nearestWall(P, p, 1 + 12 / V.s); if (!nw) { A.toast('Tap on a wall'); return; }
    snap(); const o = addOpen(P, nw.q, tool); if (!o) return; sel = {k: 'open', id: o.id}; setTool('select'); changed(true); }
}
function move(p, e) {
  if (!drag) { if (tool === 'wall' && chain && e.pointerType === 'mouse') { preview = {k: 'wall', pts: [chain, snapPt(p, chain)]}; draw(); } return; }
  if (drag.k === 'pan') { V.cx = drag.v0.cx - (e.clientX - drag.c0[0]) / V.s; V.cy = drag.v0.cy - (e.clientY - drag.c0[1]) / V.s; draw(); return; }
  if (drag.k === 'wallpt') { preview = {k: 'wall', pts: [chain, snapPt(p, chain)]}; draw(); return; }
  if (drag.k === 'room') { preview.pts[1] = snapPt(p); draw(); return; }
  if (!drag.moved && dist(p, drag.p0) * V.s < 5) return;
  if (!drag.moved) { drag.moved = true; snap(); drag.base = JSON.parse(JSON.stringify(P)); }
  const B = drag.base, dx = p[0] - drag.p0[0], dy = p[1] - drag.p0[1];
  if (drag.k === 'item') { const it = P.items.find(x => x.id === drag.id), o = B.items.find(x => x.id === drag.id); if (!it) return;
    it.x = o.x + dx; it.y = o.y + dy; it.rot = o.rot; if (opt.grid) { it.x = Math.round(it.x * 4) / 4; it.y = Math.round(it.y * 4) / 4; } snapToWall(P, it, 0.5); }
  else if (drag.k === 'rot') { const it = P.items.find(x => x.id === drag.id); if (!it) return; let a = Math.atan2(p[0] - it.x, -(p[1] - it.y)) / R2; a = Math.round(a / (opt.ortho ? 15 : 1)) * (opt.ortho ? 15 : 1); it.rot = ((a % 360) + 360) % 360; }
  else if (drag.k === 'open') { const o = P.opens.find(x => x.id === drag.id); if (!o) return; let nw = nearestWall(P, p, 2); if (!nw) return; o.wall = nw.w.id; const L = winfo(nw.w).L; let s = nw.tc * L; if (opt.grid) s = Math.round(s * 4) / 4;
    o.t = Math.max(Math.min(0.5, (o.w / 2 + 0.05) / L), Math.min(Math.max(0.5, 1 - (o.w / 2 + 0.05) / L), s / L)); }
  else if (drag.k === 'wall') { const w0 = B.walls.find(x => x.id === drag.id); if (!w0) return; const {n} = winfo(w0); let d = dx * n[0] + dy * n[1]; d = opt.grid ? g6(d) : Math.round(d * 12) / 12;
    movePts(B, [[w0.a, [w0.a[0] + n[0] * d, w0.a[1] + n[1] * d]], [w0.b, [w0.b[0] + n[0] * d, w0.b[1] + n[1] * d]]]); }
  else if (drag.k === 'end') { const w0 = B.walls.find(x => x.id === drag.id); if (!w0) return; const from = w0[drag.end], other = w0[drag.end === 'a' ? 'b' : 'a'];
    const keep = chainStart; chainStart = null; const saveW = P.walls; P.walls = B.walls.filter(x => !(dist(x.a, from) < 0.05 || dist(x.b, from) < 0.05)); const q = snapPt(p, other); P.walls = saveW; chainStart = keep;
    movePts(B, [[from, q]]); }
  draw(); need3d();
}
function up(p) {
  const d = drag; drag = null; if (!d) return;
  if (d.k === 'wallpt') { const q = snapPt(p, chain);
    if (dist(q, chain) >= 0.4) { snap(); addSeg(P, chain, q, TH); const closes = chainStart && dist(q, chainStart) < 0.05 && chainPts.length >= 3;
      if (closes) { const r = {id: 'r' + uid(), name: 'Room ' + (P.rooms.length + 1), floor: 'lvp_oak', pts: chainPts.map(x => [...x])}; P.rooms.push(r); sel = {k: 'room', id: r.id}; chain = null; chainStart = null; chainPts = []; preview = null; changed(true); A.toast('Room closed — name it below'); }
      else { chain = q; chainPts.push(q); preview = null; changed(); } }
    hint(); draw(); return; }
  if (d.k === 'room') { const [a, b] = preview.pts; if (Math.abs(a[0] - b[0]) >= 1.5 && Math.abs(a[1] - b[1]) >= 1.5) finishRoom(a, b); else { preview.tap = true; draw(); } return; }
  if (d.moved) changed(true); else if (d.k !== 'pan') drawInsp();
}
function finishRoom(a, b) { if (Math.abs(a[0] - b[0]) < 1 || Math.abs(a[1] - b[1]) < 1) { preview = null; draw(); return; }
  snap(); const r = addRoom(P, rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])), 'Room ' + (P.rooms.length + 1), 'lvp_oak');
  preview = null; sel = {k: 'room', id: r.id}; setTool('select'); changed(true); }
addEventListener('keydown', e => { if (!P || !location.hash.startsWith('#p-') || e.target.matches('input,textarea,select') || $('#layer .modal')) return; const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); }
  else if ((k === 'delete' || k === 'backspace') && sel) { e.preventDefault(); delSel(); }
  else if (k === 'escape') { if (chain || preview) endChain(); else if (sel) { sel = null; drawInsp(); draw(); } }
  else if (k === 'r' && sel && sel.k === 'item') { snap(); const it = find(sel); it.rot = ((it.rot || 0) + 90) % 360; changed(true); } });
addEventListener('resize', () => { if (P && $('#plSvg')) draw(); });
function delSel() { if (!sel) return; snap(); const k = {wall: 'walls', item: 'items', open: 'opens', room: 'rooms'}[sel.k]; P[k] = P[k].filter(x => x.id !== sel.id); if (sel.k === 'wall') P.opens = P.opens.filter(o => o.wall !== sel.id); sel = null; changed(true); }

/* ---------- inspector ---------- */
const sw = (list, cur, attr, extra = '') => `<div class="pl-sw">${extra}${list.map(([l, c]) => `<button class="${(cur || '').toLowerCase() === c.toLowerCase() ? 'on' : ''}" style="--c:${c}" ${attr}="${c}" title="${esc(l)}" aria-label="${esc(l)}"></button>`).join('')}</div>`;
const lenIn = (idv, v, lab) => `<div><label for="${idv}">${lab}</label><input id="${idv}" value="${esc(ft(v))}" inputmode="decimal" data-len></div>`;
function onLen(idv, fn) { const el = $('#' + idv); if (!el) return; el.onchange = () => { const v = parseLen(el.value); if (!(v > 0)) { A.toast('Type a size like 10\' 6" or 10.5'); return; } snap(); fn(v); changed(true); }; }
// Style choices for one item (cabinet look, appliance finish/type, furniture color). Blank = follow the plan.
function itemStyleHTML(o, T) {
  const st = P.style, sel = (k, list, lab, def) => `<div><label for="is_${k}">${lab}</label><select id="is_${k}" data-is="${k}"><option value="">Plan: ${esc(nameOf(list, def))}</option>${list.map(([a, b]) => { const v = list === HWFIN || list === TOPS || list === CABS ? b : a, l = list === HWFIN || list === TOPS || list === CABS ? a : b; return `<option value="${esc(v)}" ${o[k] === v ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select></div>`;
  const isl = /island/.test(o.t);
  if (T.cab) return `<h3 class="sec">This cabinet’s style</h3><p class="note">Leave on “Plan” to match the rest; pick something to make this one different (e.g. a glass-front wall cabinet or a contrasting vanity).</p>
    <div class="grid2 sec">${sel('door', DOORS.filter(d => T.upper || !['glass', 'open'].includes(d[0])), 'Door style', st.door)}${sel('hw', HWS, 'Hardware', st.hw)}${sel('hwFin', HWFIN, 'Hardware finish', st.hwFin)}${T.ctop ? sel('counter', TOPS, 'Countertop', st.counter) : ''}${T.ctop && T.g === 'Kitchen' && !isl ? sel('splash', SPLASH.map(x => [x[0], x[1]]), 'Backsplash', st.splash) : ''}</div>
    <label class="sec">Color</label>${sw(CABS, o.color, 'data-ic', `<button class="def ${o.color ? '' : 'on'}" data-ic="" title="Same as the plan">Plan${isl && st.island ? ' (island)' : ''}</button>`)}`;
  if (T.appl || T.hood) return `<div class="grid2 sec">${VARIANTS[o.t] ? `<div><label for="is_variant">Type</label><select id="is_variant" data-is="variant">${VARIANTS[o.t].map(([k, l], i) => `<option value="${i ? k : ''}" ${(o.variant || VARIANTS[o.t][0][0]) === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>` : ''}
    ${o.t === 'hood' && (o.variant === 'wood' || o.variant === 'plaster') ? '' : sel('appl', APPL, 'Finish', st.appl)}</div>`;
  return `<label class="sec">Color</label>${sw(FURN, o.color, 'data-ic', `<button class="def ${o.color ? '' : 'on'}" data-ic="" title="Default">Default</button>`)}`;
}
function drawInsp() {
  const el = $('#plInsp'); if (!el) return; const o = sel && find(sel);
  if (!o) { const cs = A.recs('cust').sort((a, b) => (a.name || '').localeCompare(b.name || '')), es = A.recs('est').filter(e => !P.cust || e.cust === P.cust).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    el.innerHTML = `<h2>Plan details</h2><p class="note">Tap a wall, door, item or room on the plan to change it.</p>
      <div class="grid2 sec"><div><label for="pi_c">Customer</label><select id="pi_c"><option value="">— None —</option>${cs.map(c => `<option value="${esc(c.id)}" ${c.id === P.cust ? 'selected' : ''}>${esc(c.name || 'Customer')}</option>`).join('')}</select></div>
        <div><label for="pi_e">Project</label><select id="pi_e">${projOptions(projKey(P))}</select></div>
        ${lenIn('pi_h', P.wallH || 8, 'Ceiling height')}<div><label>&nbsp;</label>${P.estId && A.S().recs[P.estId] ? `<a class="btn" style="width:100%" href="#${esc(P.estId)}">Open ${esc(A.S().recs[P.estId].no)}</a>` : ''}</div></div>
      <div class="sec"><label for="pi_n">Notes</label><textarea id="pi_n" rows="3" placeholder="Measurements to confirm, customer wishes…">${esc(P.notes || '')}</textarea></div>
      <div class="row sec"><button class="btn sm" id="pi_fit">⤢ Fit plan on screen</button><button class="btn sm" id="pi_dup" title="Make a copy — handy for Existing vs. Proposed">⧉ Duplicate drawing</button><span class="sp"></span><button class="btn sm ghost" id="pi_del" style="color:var(--bad)">Delete plan</button></div>`;
    $('#pi_c').onchange = () => { P.cust = $('#pi_c').value; save(); drawInsp(); };
    $('#pi_e').onchange = () => pickProject(P, $('#pi_e').value, () => { curProj = projKey(P); save(); drawInsp(); A.toast(P.estId || P.folder ? 'Moved to ' + projName(projKey(P)) : 'Removed from project'); });
    onLen('pi_h', v => P.wallH = Math.min(20, Math.max(6, v))); $('#pi_n').oninput = () => { P.notes = $('#pi_n').value; save(); };
    $('#pi_fit').onclick = () => { fit(); draw(); };
    $('#pi_dup').onclick = () => { flush(); const c = JSON.parse(JSON.stringify(P)); c.name = (P.name || 'Plan') + ' (copy)'; c.created = c.updated = new Date().toISOString(); delete c.ideas; const nid = 'p-' + uid(); A.put(nid, c); A.toast('Copy made — rename it, e.g. “Proposed”'); location.hash = nid; }; $('#pi_del').onclick = () => A.ask(`Delete the plan “${P.name}”? This can’t be undone.`, () => { clearTimeout(saveT); saveT = null; A.put(id, null); id = null; P = null; location.hash = 'plans'; });
    return; }
  const del = `<button class="btn sm ghost" id="pi_x" style="color:var(--bad)">🗑 Delete</button>`;
  if (sel.k === 'wall') { const {L} = winfo(o);
    el.innerHTML = `<div class="row"><h2>Wall</h2><span class="sp"></span>${del}</div>
      <div class="grid2 sec">${lenIn('pi_l', L, 'Length')}<div><label for="pi_t">Thickness</label><select id="pi_t">${[[TH, '4½″ — interior 2×4'], [EXT, '6½″ — exterior 2×6'], [0.6667, '8″ — block / foundation']].map(([v, l]) => `<option value="${v}" ${Math.abs((o.th || TH) - v) < 0.01 ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
      <label class="sec">Paint on this wall (accent)</label>${sw(PAINTS, o.color, 'data-wc', `<button class="def ${o.color ? '' : 'on'}" data-wc="" title="Same as the rest">Same</button>`)}
      <div class="row sec"><button class="btn sm" id="pi_d">+ Door here</button><button class="btn sm" id="pi_w">+ Window here</button></div>
      <p class="note sec">Drag the wall to slide it · drag its round ends to reshape · changing the length moves the wall at the end.</p>`;
    onLen('pi_l', v => { const {L, u} = winfo(o), dd = [u[0] * (v - L), u[1] * (v - L)], base = JSON.parse(JSON.stringify(P)), pairs = [[o.b, [o.b[0] + dd[0], o.b[1] + dd[1]]]];
      base.walls.forEach(w => { if (w.id === o.id) return; ['a', 'b'].forEach(k => { if (dist(w[k], o.b) < 0.05) { const far = w[k === 'a' ? 'b' : 'a'], wu = winfo(w).u; if (Math.abs(wu[0] * u[0] + wu[1] * u[1]) < 0.3) pairs.push([far, [far[0] + dd[0], far[1] + dd[1]]]); } }); });
      movePts(base, pairs); });
    $('#pi_t').onchange = () => { snap(); o.th = +$('#pi_t').value; changed(); };
    document.querySelectorAll('[data-wc]').forEach(b => b.onclick = () => { snap(); if (b.dataset.wc) o.color = b.dataset.wc; else delete o.color; changed(true); });
    const addHere = t => { snap(); const m = [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2], op = addOpen(P, m, t); if (op) { op.wall = o.id; sel = {k: 'open', id: op.id}; } changed(true); };
    $('#pi_d').onclick = () => addHere('door'); $('#pi_w').onclick = () => addHere('window');
  } else if (sel.k === 'open') { const win = o.type === 'window', dr = o.type === 'door' || o.type === 'double';
    el.innerHTML = `<div class="row"><h2>${win ? 'Window' : 'Door / opening'}</h2><span class="sp"></span>${del}</div>
      <div class="grid2 sec"><div><label for="pi_ty">Type</label><select id="pi_ty">${[['door', 'Door'], ['double', 'Double / French doors'], ['slider', 'Sliding door'], ['pocket', 'Pocket door'], ['opening', 'Open — no door'], ['window', 'Window']].map(([k, l]) => `<option value="${k}" ${o.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        ${lenIn('pi_ow', o.w, 'Width')}${lenIn('pi_oh', o.h, 'Height')}${win ? lenIn('pi_os', o.sill || 0, 'Height off floor (sill)') : ''}</div>
      ${dr ? `<div class="row sec"><button class="btn sm" id="pi_fh">⇄ Flip hinge side</button><button class="btn sm" id="pi_fs">⇅ Swing the other way</button></div>` : ''}
      <p class="note sec">Drag it along the wall to move it — or onto another wall.</p>`;
    $('#pi_ty').onchange = () => { snap(); const t = $('#pi_ty').value, wasW = o.type === 'window'; o.type = t; if (t === 'window' && !wasW) { o.h = 4; o.sill = 3; } if (t !== 'window' && wasW) { o.h = 6.67; o.sill = 0; } if (t === 'slider' && o.w < 5) o.w = 6; if (t === 'double' && o.w < 4) o.w = 5; changed(true); };
    onLen('pi_ow', v => o.w = Math.max(1, v)); onLen('pi_oh', v => o.h = v); if (win) onLen('pi_os', v => o.sill = v);
    if ($('#pi_fh')) { $('#pi_fh').onclick = () => { snap(); o.hinge = o.hinge === 'b' ? 'a' : 'b'; changed(); }; $('#pi_fs').onclick = () => { snap(); o.flip = !o.flip; changed(); }; }
  } else if (sel.k === 'item') { const T = TYPES[o.t] || {label: 'Item'}, cab = T.cab || T.ctop;
    el.innerHTML = `<div class="row"><h2>${esc(T.label)}</h2><span class="sp"></span><button class="btn sm" id="pi_dup">⧉ Copy</button>${del}</div>
      <div class="grid3 sec">${lenIn('pi_iw', o.w, 'Width')}${lenIn('pi_id', o.d, 'Depth')}${lenIn('pi_ih', o.h, 'Height')}</div>
      <div class="row sec"><label style="margin:0">Turn</label><button class="btn sm" data-rt="-90">⟲ 90°</button><button class="btn sm" data-rt="-15">−15°</button><button class="btn sm" data-rt="15">+15°</button><button class="btn sm" data-rt="90">⟳ 90°</button><span class="note">${Math.round(o.rot || 0)}°</span></div>
      ${T.upper ? `<div class="grid2 sec">${lenIn('pi_iz', o.z ?? 4.5, 'Height off floor')}</div>` : ''}
      ${itemStyleHTML(o, T)}
      <p class="note sec">Drag to move — it snaps flat against a wall when close. Drag the round handle to turn it. Keyboard: R turns 90°, Delete removes.</p>`;
    onLen('pi_iw', v => o.w = v); onLen('pi_id', v => o.d = v); onLen('pi_ih', v => o.h = v); if (T.upper) onLen('pi_iz', v => o.z = v);
    document.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => { snap(); o.rot = (((o.rot || 0) + +b.dataset.rt) % 360 + 360) % 360; changed(true); });
    document.querySelectorAll('[data-ic]').forEach(b => b.onclick = () => { snap(); if (b.dataset.ic) o.color = b.dataset.ic; else delete o.color; changed(true); });
    document.querySelectorAll('[data-is]').forEach(x => x.onchange = () => { snap(); if (x.value) o[x.dataset.is] = x.value; else delete o[x.dataset.is]; changed(true); });
    $('#pi_dup').onclick = () => { snap(); const c = {...JSON.parse(JSON.stringify(o)), id: 'i' + uid(), x: o.x + 1, y: o.y + 1}; snapToWall(P, c, 0.5); P.items.push(c); sel = {k: 'item', id: c.id}; changed(true); };
  } else if (sel.k === 'room') {
    el.innerHTML = `<div class="row"><h2>Room</h2><span class="sp"></span>${del}</div>
      <div class="grid2 sec"><div><label for="pi_rn">Name</label><input id="pi_rn" value="${esc(o.name || '')}"></div>
        <div><label for="pi_rf">Floor</label><select id="pi_rf">${floorOpts(o.floor)}</select></div></div>
      <div class="tl sec"><span>Floor area (inside the walls)</span><b>${sqft(roomArea(o))}</b></div>
      <p class="note">Deleting a room removes its floor and label — the walls stay.</p>`;
    $('#pi_rn').oninput = () => { o.name = $('#pi_rn').value; draw(); save(); clearTimeout(sideT); sideT = setTimeout(drawSide, 400); };
    $('#pi_rf').onchange = () => { snap(); o.floor = $('#pi_rf').value; changed(); };
  }
  if ($('#pi_x')) $('#pi_x').onclick = delSel;
}

/* ---------- catalog ---------- */
function catalogModal() {
  A.modal(`<div class="row"><h2>Add fixtures &amp; furniture</h2><span class="sp"></span><button class="btn ghost sm" data-close>✕</button></div>
    ${CAT.map(([g, l]) => `<h3 class="sec">${esc(g)}</h3><div class="pl-cat">${l.map(([k, lab, w, d]) => `<button data-it="${k}"><svg viewBox="${-w / 2 - 0.3} ${-d / 2 - 0.3} ${w + 0.6} ${d + 0.6}" class="pl-ci">${'<g class="pl-it" stroke-width="0.08">' + itemSym({t: k, w, d, rot: 0}) + '</g>'}</svg><span>${esc(lab)}</span><small>${ft(w)} × ${ft(d)}</small></button>`).join('')}</div>`).join('')}`);
  document.querySelectorAll('[data-it]').forEach(b => b.onclick = () => { const t = b.dataset.it; $('#layer').innerHTML = ''; snap();
    const r = sel && sel.k === 'room' && find(sel), c = r ? centroid(r.pts) : [V.cx, V.cy]; const it = mkItem(t, c[0], c[1]); snapToWall(P, it, 0.3); P.items.push(it);
    sel = {k: 'item', id: it.id}; if (tool !== 'select') setTool('select'); changed(true); A.toast(TYPES[t].label + ' added — drag it into place'); });
}

/* =========================================================================
   Side panel: finishes · takeoff · checks & ideas
   ========================================================================= */
function drawSide() {
  const el = $('#plSide'); if (!el || !P) return;
  if (sideTab === 'look') { const st = P.style, has = f => P.items.some(i => f(TYPES[i.t] || {}, i));
    const chips = (list, cur, attr) => `<div class="chips">${list.map(([k, l]) => `<button class="chip ${cur === k ? 'on' : ''}" ${attr}="${k}">${esc(l)}</button>`).join('')}</div>`;
    const anyCab = has(T => T.cab), anyKit = has(T => T.ctop && T.g === 'Kitchen'), anyIsl = has((T, i) => /island/.test(i.t)), anyAppl = has(T => T.appl || T.hood);
    el.innerHTML = `<details class="pl-acc" open><summary>🖌️ Wall paint <span class="pl-chip-sw" style="--c:${esc(st.wall)}"></span><span class="note">${esc(nameOf(PAINTS, st.wall))}</span></summary>
        ${PAINT_GROUPS.map(([gn, l]) => `<div class="pl-pg"><small>${gn}</small>${sw(l, st.wall, 'data-sw')}</div>`).join('')}
        <div class="row" style="margin-top:8px"><label for="ps_wc" style="margin:0">Any color</label><input type="color" id="ps_wc" value="${esc(st.wall)}" class="pl-color"><span class="note">Tip: tap a wall on the plan to paint just that wall (accent wall).</span></div></details>
      <details class="pl-acc" open><summary>🪵 Floors</summary>${P.rooms.length ? P.rooms.map(r => `<div class="pl-fl"><i class="pl-chip-sw" style="--c:${(FLOORS[r.floor] || FLOORS.none)[1]}"></i><span>${esc(r.name || 'Room')}</span><select data-rf="${esc(r.id)}" aria-label="Floor for ${esc(r.name)}">${floorOpts(r.floor)}</select></div>`).join('') : '<p class="note">Draw a room (▭) to choose its floor.</p>'}
        ${P.rooms.length > 1 ? '<button class="btn sm sec" id="ps_allf">Use one floor everywhere…</button>' : ''}</details>
      <details class="pl-acc" ${anyCab ? 'open' : ''}><summary>🗄️ Cabinets <span class="pl-chip-sw" style="--c:${esc(st.cab)}"></span><span class="note">${esc(nameOf(DOORS, st.door))} · ${esc(nameOf(CABS, st.cab))}</span></summary>
        <label>Door style</label>${chips(DOORS, st.door, 'data-sd')}
        <label class="sec">Color</label>${sw(CABS, st.cab, 'data-sc')}<div class="row" style="margin-top:6px"><label for="ps_cc" style="margin:0">Any color</label><input type="color" id="ps_cc" value="${esc(st.cab)}" class="pl-color"></div>
        ${anyIsl ? `<label class="sec">Island color (two-tone)</label>${sw(CABS, st.island, 'data-si', `<button class="def ${st.island ? '' : 'on'}" data-si="" title="Same as the other cabinets">Same</button>`)}` : ''}
        <label class="sec">Hardware</label>${chips(HWS, st.hw, 'data-sh')}
        <label class="sec">Hardware &amp; faucet finish</label>${sw(HWFIN, st.hwFin, 'data-sf')}
        <p class="note sec">Tap a single cabinet on the plan to give it its own style.</p></details>
      <details class="pl-acc" ${anyKit || has(T => T.ctop) ? 'open' : ''}><summary>🪨 Countertops &amp; backsplash <span class="pl-chip-sw" style="--c:${esc(st.counter)}"></span><span class="note">${esc(nameOf(TOPS, st.counter))}</span></summary>
        <label>Countertop</label>${sw(TOPS, st.counter, 'data-st')}
        <label class="sec">Backsplash</label><div class="chips">${SPLASH.map(([k, l, c]) => `<button class="chip ${st.splash === k ? 'on' : ''}" data-ss="${k}">${c ? `<i class="pl-dot" style="--c:${c}"></i>` : ''}${esc(l)}</button>`).join('')}</div></details>
      <details class="pl-acc" ${anyAppl ? 'open' : ''}><summary>🍳 Appliances <span class="note">${esc(nameOf(APPL, st.appl))}</span></summary>
        <label>Finish</label>${chips(APPL, st.appl, 'data-sa')}
        <p class="note sec">Tap the fridge, range or hood on the plan to pick its type (French door, side-by-side, gas, induction, chimney hood…). Add a range hood from 🛋️ Items.</p></details>`;
    const set = (k, v) => { snap(); P.style[k] = v; changed(); drawSide(); };
    document.querySelectorAll('[data-sw]').forEach(b => b.onclick = () => set('wall', b.dataset.sw)); $('#ps_wc').onchange = () => set('wall', $('#ps_wc').value);
    [['data-sc', 'cab'], ['data-st', 'counter'], ['data-si', 'island'], ['data-sf', 'hwFin'], ['data-sd', 'door'], ['data-sh', 'hw'], ['data-ss', 'splash'], ['data-sa', 'appl']].forEach(([at, k]) => document.querySelectorAll(`[${at}]`).forEach(b => b.onclick = () => set(k, b.getAttribute(at))));
    $('#ps_cc').onchange = () => set('cab', $('#ps_cc').value);
    document.querySelectorAll('[data-rf]').forEach(s => s.onchange = () => { snap(); const r = P.rooms.find(x => x.id === s.dataset.rf); if (r) r.floor = s.value; changed(true); drawSide(); });
    if ($('#ps_allf')) $('#ps_allf').onclick = () => { A.modal(`<h2>One floor everywhere</h2><div class="sec">${Object.entries(FLOORS).map(([k, f]) => `<button class="btn sm pl-fbtn" data-af="${k}"><i style="background:${f[1]}"></i>${esc(f[0])}</button>`).join('')}</div><div class="row sec"><span class="sp"></span><button class="btn" data-close>Cancel</button></div>`);
      document.querySelectorAll('[data-af]').forEach(b => b.onclick = () => { snap(); P.rooms.forEach(r => r.floor = b.dataset.af); $('#layer').innerHTML = ''; changed(true); drawSide(); }); };
  } else if (sideTab === 'take') { const t = takeoff();
    el.innerHTML = `${t.rooms.length ? `<table class="pl-tk"><thead><tr><th>Room</th><th class="num">Floor</th><th class="num">Walls (paint)</th><th class="num">Base trim</th></tr></thead><tbody>${t.rooms.map(r => `<tr><td><b>${esc(r.name)}</b><div class="note">${esc(r.size)} · ${esc((FLOORS[r.floor] || FLOORS.none)[0])}</div></td><td class="num">${sqft(r.fl)}</td><td class="num">${sqft(r.wall)}</td><td class="num">${Math.round(r.base)} LF</td></tr>`).join('')}
        <tr class="b"><td>Total</td><td class="num">${sqft(t.fl)}</td><td class="num">${sqft(t.wall)}</td><td class="num">${Math.round(t.base)} LF</td></tr></tbody></table>` : '<p class="note">Draw rooms to get floor, paint and trim quantities.</p>'}
      <div class="grid2 sec pl-tk2"><div class="tl"><span>Wall framing</span><b>${Math.round(t.wallLF)} LF</b></div><div class="tl"><span>Ceiling</span><b>${sqft(t.fl)}</b></div>
        <div class="tl"><span>Drywall (approx.)</span><b>${t.sheets} sheets 4×8</b></div><div class="tl"><span>Paint, 2 coats (approx.)</span><b>${t.gal} gal</b></div></div>
      <h3 class="sec">Selections (finish schedule)</h3><table class="pl-tk pl-sel"><tbody>${selections().map(([a, b]) => `<tr><td>${esc(a)}</td><td><b>${esc(b)}</b></td></tr>`).join('')}</tbody></table>
      ${t.doors.length ? `<h3 class="sec">Doors &amp; openings</h3><ul class="ai-list">${t.doors.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
      ${t.wins.length ? `<h3 class="sec">Windows</h3><ul class="ai-list">${t.wins.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
      ${t.items.length ? `<h3 class="sec">Fixtures, cabinets &amp; furniture</h3><ul class="ai-list">${t.items.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
      <p class="note sec">Quantities are measured from the plan — check them on site before ordering.</p>
      <div class="row sec"><button class="btn pri" id="pt_ai">✨ Build an estimate from this plan</button><button class="btn" id="pt_cp">Copy takeoff</button></div>`;
    $('#pt_cp').onclick = () => navigator.clipboard.writeText(takeoffText()).then(() => A.toast('Takeoff copied'), () => A.toast('Could not copy'));
    $('#pt_ai').onclick = () => { flush(); A.openAI(`From my floor plan “${P.name}”${A.custName(P.cust) ? ' for ' + A.custName(P.cust) : ''}:\n${takeoffText()}\n\nScope of work: (describe what we're doing — e.g. full remodel of these rooms)`, P.estId); };
  } else {
    const ch = checks();
    el.innerHTML = `<h3>Layout check</h3><p class="note">Instant check against common clearances and code minimums — free, no AI.</p>
      <ul class="pl-checks">${ch.map(c => `<li class="${c.lvl}" ${c.sel ? `data-csel="${esc(c.sel.k)}:${esc(c.sel.id)}"` : ''}><span>${c.lvl === 'warn' ? '⚠️' : c.lvl === 'ok' ? '✅' : '💡'}</span><span>${esc(c.text)}</span></li>`).join('')}</ul>
      <h3 class="sec">✨ Design ideas</h3><p class="note">The AI looks at your plan and suggests ways to make it better — layout, storage, light, finishes and value. Ideas with a ✓ Try it button change the plan for you (Undo puts it back).</p>
      <div class="grid2 sec"><div><label for="pa_g">What matters most? (optional)</label><input id="pa_g" value="${esc(P.goals || '')}" placeholder="e.g. more storage, aging in place, resale"></div>
        <div><label for="pa_b">Budget</label><select id="pa_b">${['Not sure', 'Budget-friendly', 'Mid-range', 'High-end'].map(x => `<option ${(P.budget || 'Not sure') === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
      <button class="btn pri sec" id="pa_go" ${ideasBusy ? 'disabled' : ''}>${ideasBusy ? 'Thinking… (about 30 seconds)' : ideas ? '↻ Get fresh ideas' : '✨ Get design ideas'}</button><div id="pa_msg"></div>
      ${ideas ? `${ideas.summary ? `<p class="sec">${esc(ideas.summary)}</p>` : ''}<div class="pl-ideas">${(ideas.ideas || []).map((x, i) => `<div class="pl-idea"><div class="row"><b>${esc(x.title)}</b><span class="sp"></span>${x.impact ? `<span class="pill p-${x.impact === 'High' ? 'Approved' : x.impact === 'Low' ? 'Draft' : 'Sent'}">${esc(x.impact)} impact</span>` : ''}</div>
        <p>${esc(x.detail || '')}</p>${x.why ? `<p class="note">Why: ${esc(x.why)}</p>` : ''}<div class="row">${x.cost_low || x.cost_high ? `<span class="note">About ${usd(x.cost_low || 0)}${x.cost_high ? '–' + usd(x.cost_high) : ''}</span>` : ''}<span class="sp"></span>
        ${(x.changes || []).length ? `<button class="btn sm ${x.applied ? '' : 'dark'}" data-try="${i}">${x.applied ? '✓ Applied' : '✓ Try it'}</button>` : ''}</div></div>`).join('')}</div>` : ''}`;
    document.querySelectorAll('[data-csel]').forEach(li => li.onclick = () => { const [k, sid] = li.dataset.csel.split(':'); sel = {k, id: sid}; drawInsp(); draw(); });
    $('#pa_g').oninput = () => { P.goals = $('#pa_g').value; save(); }; $('#pa_b').onchange = () => { P.budget = $('#pa_b').value; save(); };
    $('#pa_go').onclick = getIdeas;
    document.querySelectorAll('[data-try]').forEach(b => b.onclick = () => { const x = ideas.ideas[+b.dataset.try]; if (x.applied) return A.toast('Already applied — use Undo to take it back'); const n = applyChanges(x.changes || []); x.applied = true; P.ideas = ideas; changed(true); drawSide(); A.toast(n ? `Applied ${n} change${n === 1 ? '' : 's'} — see it in 3D. Undo to go back.` : 'Nothing to change on the plan for this one'); });
  }
}

function takeoff() {
  const Hh = P.wallH || 8, rooms = P.rooms.map(r => {
    const fl = roomArea(r), rt = roomTh(r), per = Math.max(0, polyPerim(r.pts) - 4 * rt), b = bbox(r.pts);
    const ops = P.opens.filter(o => { const q = openPos(P, o); return q && r.pts.some((p, i) => proj(q.c, p, r.pts[(i + 1) % r.pts.length]).d < 0.3); });
    const opA = ops.reduce((s, o) => s + o.w * Math.min(o.h, Hh), 0), doorW = ops.filter(o => o.type !== 'window').reduce((s, o) => s + o.w, 0);
    return {name: r.name || 'Room', floor: r.floor, fl, per, size: `${ft(b.x1 - b.x0 - rt)} × ${ft(b.y1 - b.y0 - rt)}`, wall: Math.max(0, per * Hh - opA), base: Math.max(0, per - doorW)}; });
  const sum = k => rooms.reduce((s, r) => s + r[k], 0), wallLF = P.walls.reduce((s, w) => s + winfo(w).L, 0);
  const opA = P.opens.reduce((s, o) => s + o.w * Math.min(o.h, Hh), 0);
  const sides = P.walls.reduce((s, w) => s + winfo(w).L * Hh * ((w.th || TH) > 0.45 ? 1 : 2), 0) - opA * 1.5;
  const sheets = Math.ceil((Math.max(0, sides) + sum('fl')) / 32 * 1.1);
  const group = (arr, key) => { const m = {}; arr.forEach(x => { const k = key(x); m[k] = (m[k] || 0) + 1; }); return Object.entries(m).map(([k, n]) => `${n} × ${k}`); };
  const tn = {door: 'door', double: 'double / French door', slider: 'sliding door', pocket: 'pocket door', opening: 'cased opening (no door)'};
  return {rooms, fl: sum('fl'), wall: sum('wall'), base: sum('base'), wallLF, sheets, gal: Math.max(1, Math.ceil(sum('wall') * 2 / 350)),
    doors: group(P.opens.filter(o => o.type !== 'window'), o => `${ft(o.w)} ${tn[o.type] || o.type}`), wins: group(P.opens.filter(o => o.type === 'window'), o => `${ft(o.w)} × ${ft(o.h)} window`),
    items: group(P.items, it => (TYPES[it.t] || {label: it.t}).label)};
}
// Finish schedule: what's been picked, in plain words (used on screen, in the AI estimate and the takeoff copy)
function selections() {
  const st = P.style, out = [], has = f => P.items.filter(i => f(TYPES[i.t] || {}, i)), L = (a, b) => out.push([a, b]);
  L('Wall paint', nameOf(PAINTS, st.wall) + (PAINTS.some(p => p[1] === st.wall) ? '' : ' (custom)'));
  const acc = P.walls.filter(w => w.color); if (acc.length) L('Accent walls', [...new Set(acc.map(w => nameOf(PAINTS, w.color)))].join(', ') + ` (${acc.length} wall${acc.length > 1 ? 's' : ''})`);
  P.rooms.forEach(r => L(`Floor — ${r.name || 'Room'}`, floorName(r.floor)));
  const cabs = has(T => T.cab);
  if (cabs.length) { L('Cabinets', `${nameOf(DOORS, st.door)}, ${nameOf(CABS, st.cab)}`); if (st.island && has((T, i) => /island/.test(i.t)).length) L('Island', nameOf(CABS, st.island));
    L('Hardware', `${nameOf(HWS, st.hw)} — ${nameOf(HWFIN, st.hwFin)}`);
    if (has(T => T.ctop).length) L('Countertops', nameOf(TOPS, st.counter));
    if (has(T => T.ctop && T.g === 'Kitchen').length) L('Backsplash', nameOf(SPLASH.map(x => [x[0], x[1]]), st.splash)); }
  const ap = has(T => T.appl || T.hood); if (ap.length) L('Appliance finish', nameOf(APPL, st.appl));
  P.items.forEach(i => { const T = TYPES[i.t] || {}, bits = [];
    if (VARIANTS[i.t]) bits.push(nameOf(VARIANTS[i.t], i.variant || VARIANTS[i.t][0][0]));
    ['door', 'hw', 'hwFin', 'counter', 'splash', 'appl'].forEach(k => { if (i[k]) bits.push(nameOf(k === 'door' ? DOORS : k === 'hw' ? HWS : k === 'hwFin' ? HWFIN : k === 'counter' ? TOPS : k === 'appl' ? APPL : SPLASH.map(x => [x[0], x[1]]), i[k])); });
    if (i.color && T.cab) bits.push(nameOf(CABS, i.color));
    if (bits.length) L(T.label || i.t, bits.join(', ')); });
  return out;
}
function takeoffText() { const t = takeoff();
  return [`Ceiling height ${ft(P.wallH || 8)}.`, ...t.rooms.map(r => `- ${r.name}: ${r.size}, floor ${Math.round(r.fl)} sq ft (${(FLOORS[r.floor] || FLOORS.none)[0]}), paintable walls ${Math.round(r.wall)} sq ft, baseboard ${Math.round(r.base)} LF`),
    `Totals: floor ${Math.round(t.fl)} sq ft, walls ${Math.round(t.wall)} sq ft, baseboard ${Math.round(t.base)} LF, wall framing ${Math.round(t.wallLF)} LF, drywall about ${t.sheets} sheets.`,
    t.doors.length ? 'Doors: ' + t.doors.join(', ') : '', t.wins.length ? 'Windows: ' + t.wins.join(', ') : '', t.items.length ? 'Fixtures & items: ' + t.items.join(', ') : '',
    'Selections: ' + selections().map(([a, b]) => `${a}: ${b}`).join('; ') + '.', P.notes ? 'Notes: ' + P.notes : ''].filter(Boolean).join('\n'); }

/* ---------- rule-based layout checks ---------- */
function blocker(p, self, opts = {}) {
  for (const it of P.items) { if (it === self || it.id === opts.skip) continue; const T = TYPES[it.t] || {}; if (T.rug || T.upper || (opts.low && (it.z || 0) > 3)) continue; if (inItem(it, p, -0.02)) return 'the ' + (T.label || 'item').toLowerCase().replace(/ \d+.*$/, ''); }
  for (const w of P.walls) { const pr = proj(p, w.a, w.b); if (pr.d < (w.th || TH) / 2 - 0.01) { const L = winfo(w).L, s = pr.tc * L; if (P.opens.some(o => o.wall === w.id && o.type !== 'window' && Math.abs(s - o.t * L) < o.w / 2)) continue; return 'a wall'; } }
  return null;
}
function zoneHit(it, x0, x1, y0, y1) { for (let x = x0; x <= x1 + 1e-6; x += Math.max(0.2, (x1 - x0) / 8)) for (let y = y0; y <= y1 + 1e-6; y += Math.max(0.2, (y1 - y0) / 6)) { const b = blocker(toWorld(it, [x, y]), it); if (b) return b; } return null; }
function checks() {
  const out = [], nm = it => (TYPES[it.t] || {label: 'Item'}).label;
  P.items.forEach(it => { const T = TYPES[it.t]; if (!T) return; const w = it.w / 2, d = it.d / 2;
    if (T.front) { const fw = T.frontW ? Math.min(w, T.frontW / 2) : w, b = zoneHit(it, -fw + 0.15, fw - 0.15, d + 0.1, d + T.front - 0.05); if (b) out.push({lvl: 'warn', text: `${nm(it)}: needs about ${ft(T.front)} of clear space in front — ${b} is in the way.`, sel: {k: 'item', id: it.id}}); }
    if (it.t === 'toilet') { const b = zoneHit(it, -1.25 + 0.05, -w - 0.02, -d + 0.4, d) || zoneHit(it, w + 0.02, 1.25 - 0.05, -d + 0.4, d); if (b) out.push({lvl: 'warn', text: `Toilet: code needs 15″ from its center to ${b === 'a wall' ? 'any wall' : 'the next fixture'} on each side (30″ total) — ${b} is too close.`, sel: {k: 'item', id: it.id}}); }
    if (T.around) { const c = T.around - 0.05, b = zoneHit(it, -w + 0.1, w - 0.1, -d - c, -d - 0.1) || zoneHit(it, -w + 0.1, w - 0.1, d + 0.1, d + c) || zoneHit(it, -w - c, -w - 0.1, -d, d) || zoneHit(it, w + 0.1, w + c, -d, d);
      if (b) out.push({lvl: 'warn', text: `${nm(it)}: aim for 42″ walkways all around (36″ minimum) — ${b} is closer than that.`, sel: {k: 'item', id: it.id}}); }
    if (T.glass && Math.min(it.w, it.d) < 2.5) out.push({lvl: 'warn', text: 'Shower is under 30″ — code minimum is 30″ × 30″ inside.', sel: {k: 'item', id: it.id}});
  });
  // overlapping items
  const solid = P.items.filter(it => !(TYPES[it.t] || {}).rug), seen = new Set();
  solid.forEach(a => solid.forEach(b => { if (a === b || seen.has(b.id + a.id)) return; const za = [a.z || 0, (a.z || 0) + a.h], zb = [b.z || 0, (b.z || 0) + b.h]; if (za[1] <= zb[0] + 0.05 || zb[1] <= za[0] + 0.05) return;
    const pts = [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]].map(([sx, sy]) => toWorld(a, [sx * (a.w / 2 - 0.12), sy * (a.d / 2 - 0.12)]));
    if (pts.some(p => inItem(b, p, -0.05))) { seen.add(a.id + b.id); out.push({lvl: 'warn', text: `${nm(a)} overlaps the ${nm(b).toLowerCase()}.`, sel: {k: 'item', id: a.id}}); } }));
  // items poking into walls
  P.items.forEach(it => { if ((TYPES[it.t] || {}).rug) return; const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => toWorld(it, [sx * (it.w / 2 - 0.06), sy * (it.d / 2 - 0.06)]));
    if (pts.some(p => P.walls.some(w => proj(p, w.a, w.b).d < (w.th || TH) / 2 - 0.02))) out.push({lvl: 'warn', text: `${nm(it)} runs into a wall.`, sel: {k: 'item', id: it.id}}); });
  // door swings
  P.opens.filter(o => o.type === 'door' || o.type === 'double').forEach(o => { const q = openPos(P, o); if (!q) return; const sg = o.flip ? -1 : 1, t = (q.w.th || TH) / 2;
    const leaves = o.type === 'double' ? [[-o.w / 2, o.w / 2, 1], [o.w / 2, o.w / 2, -1]] : [[(o.hinge === 'b' ? 1 : -1) * o.w / 2, o.w, o.hinge === 'b' ? -1 : 1]];
    let b = null; leaves.forEach(([hx, R, dir]) => { for (let a = 10; a <= 90 && !b; a += 10) for (let f = 0.3; f <= 0.95 && !b; f += 0.2) { const ang = a * R2, s = hx + dir * R * f * Math.cos(ang), nn = sg * (t + R * f * Math.sin(ang)); const p = [q.c[0] + q.u[0] * s + q.n[0] * nn, q.c[1] + q.u[1] * s + q.n[1] * nn]; const it = P.items.find(i => !(TYPES[i.t] || {}).rug && !(TYPES[i.t] || {}).upper && inItem(i, p)); if (it) b = it; } });
    if (b) out.push({lvl: 'warn', text: `A door swings into the ${nm(b).toLowerCase()} — flip its swing, use a pocket door, or move the ${nm(b).toLowerCase()}.`, sel: {k: 'open', id: o.id}}); });
  // overlapping openings / openings off the wall
  P.opens.forEach(o => { const q = openPos(P, o); if (!q) return; const s = o.t * q.L; if (s - o.w / 2 < -0.05 || s + o.w / 2 > q.L + 0.05) out.push({lvl: 'warn', text: `A ${o.type === 'window' ? 'window' : 'door'} is wider than its wall.`, sel: {k: 'open', id: o.id}});
    P.opens.forEach(o2 => { if (o2 === o || o2.wall !== o.wall || o2.id < o.id) return; if (Math.abs(o2.t * q.L - s) < (o.w + o2.w) / 2) out.push({lvl: 'warn', text: 'Two doors/windows overlap on the same wall.', sel: {k: 'open', id: o.id}}); }); });
  // kitchen work triangle
  const f = P.items.find(i => i.t === 'fridge'), rg = P.items.find(i => i.t === 'range'), sk = P.items.find(i => i.t === 'sinkbase');
  if (f && rg && sk) { const L = [dist([f.x, f.y], [sk.x, sk.y]), dist([sk.x, sk.y], [rg.x, rg.y]), dist([rg.x, rg.y], [f.x, f.y])], s = L[0] + L[1] + L[2];
    out.push(s > 26 ? {lvl: 'warn', text: `Kitchen work triangle is ${Math.round(s)} ft — over the 26 ft guideline; lots of walking between fridge, sink and range.`} : s < 12 ? {lvl: 'warn', text: `Kitchen work triangle is only ${Math.round(s)} ft — cramped; aim for 12–26 ft.`} : {lvl: 'ok', text: `Kitchen work triangle: ${Math.round(s)} ft (fridge ${r1(L[0])}′ sink ${r1(L[1])}′ range ${r1(L[2])}′) — within the 12–26 ft guideline.`});
    if (L.some(x => x > 9.5)) out.push({lvl: 'tip', text: 'One leg of the work triangle is over 9 ft — moving the sink or range closer would save steps.'}); }
  if (rg && !P.items.some(i => TYPES[i.t]?.ctop && i !== rg && dist([i.x, i.y], [rg.x, rg.y]) < (i.w + rg.w) / 2 + 0.3)) out.push({lvl: 'tip', text: 'Give the range at least 12–15″ of counter on one side (and ideally both) for landing hot pans.', sel: {k: 'item', id: rg.id}});
  // bedrooms need a window
  P.rooms.filter(r => /bed/i.test(r.name || '')).forEach(r => { const has = P.opens.some(o => o.type === 'window' && (q => q && r.pts.some((p, i) => proj(q.c, p, r.pts[(i + 1) % r.pts.length]).d < 0.4))(openPos(P, o)));
    if (!has) out.push({lvl: 'warn', text: `${r.name} has no window — bedrooms need an egress window (about 5.7 sq ft opening, sill 44″ max).`, sel: {k: 'room', id: r.id}}); });
  // small helpful tips
  P.rooms.forEach(r => { const b = bbox(r.pts), mn = Math.min(b.x1 - b.x0, b.y1 - b.y0), nm2 = (r.name || '').toLowerCase(), inR = i => inPoly([i.x, i.y], r.pts);
    if (/kitchen/.test(nm2) && !P.items.some(i => inR(i) && /island/.test(i.t)) && mn >= 13) out.push({lvl: 'tip', text: `${r.name} is ${ft(mn)} wide — enough room for an island with 42″ aisles.`, sel: {k: 'room', id: r.id}});
    if (/bath/.test(nm2) && P.items.some(i => inR(i) && i.t === 'tub') && !P.items.some(i => inR(i) && TYPES[i.t]?.glass)) out.push({lvl: 'tip', text: `${r.name}: swapping the tub for a curbless walk-in shower is a popular upgrade (and great for aging in place).`, sel: {k: 'room', id: r.id}}); });
  if (!P.walls.length) out.push({lvl: 'tip', text: 'Draw some walls or a room to get layout checks.'});
  else if (!out.some(c => c.lvl === 'warn')) out.unshift({lvl: 'ok', text: 'No clearance or code problems found in the layout.'});
  return out.sort((a, b) => ({warn: 0, ok: 1, tip: 2}[a.lvl] - {warn: 0, ok: 1, tip: 2}[b.lvl]));
}

/* ---------- AI ideas ---------- */
function planText() { const R = v => r1(v), pt = p => `(${R(p[0])},${R(p[1])})`;
  return [`Plan "${P.name}". Units: feet. x grows to the right, y grows downward (top of the drawing = north). Ceiling height ${R(P.wallH || 8)}.`,
    'ROOMS:', ...P.rooms.map(r => { const b = bbox(r.pts); return `- id=${r.id} "${r.name}" corners ${r.pts.map(pt).join(' ')} (${R(b.x1 - b.x0)} x ${R(b.y1 - b.y0)}), ${Math.round(roomArea(r))} sq ft, floor=${r.floor}`; }),
    'WALLS (centerlines):', ...P.walls.map(w => `- id=${w.id} ${pt(w.a)}→${pt(w.b)} length ${R(winfo(w).L)} thickness ${Math.round((w.th || TH) * 12 * 10) / 10}in${w.color ? ' paint ' + w.color : ''}`),
    'DOORS & WINDOWS:', ...P.opens.map(o => { const q = openPos(P, o); return q ? `- id=${o.id} ${o.type} ${R(o.w)} wide${o.type === 'window' ? `, ${R(o.h)} tall, sill ${R(o.sill || 0)}` : ''} on wall ${o.wall} centered at ${pt(q.c)}` : ''; }).filter(Boolean),
    'ITEMS (center, width x depth, rotation in degrees; at rotation 0 the item\'s back is toward -y and its front faces +y):', ...P.items.map(it => `- id=${it.id} type=${it.t} (${(TYPES[it.t] || {}).label || it.t}) at ${pt([it.x, it.y])} size ${R(it.w)} x ${R(it.d)} rot ${Math.round(it.rot || 0)}`),
    `STYLE (plan-wide; keys for set_style): ${Object.entries({...STYLE0, ...P.style}).map(([k, v]) => `${k}=${v || '(same)'}`).join(', ')}`,
    'ITEM STYLE OVERRIDES: ' + (P.items.filter(i => ['door', 'hw', 'hwFin', 'counter', 'splash', 'appl', 'variant', 'color'].some(k => i[k])).map(i => `${i.id}: ` + ['door', 'hw', 'hwFin', 'counter', 'splash', 'appl', 'variant', 'color'].filter(k => i[k]).map(k => `${k}=${i[k]}`).join(' ')).join('; ') || 'none'), P.notes ? 'NOTES: ' + P.notes : ''].join('\n'); }
async function planPng() {
  const pts = planPts(P); if (!pts.length) return null; const b = bbox(pts), pad = 2, W = b.x1 - b.x0 + pad * 2, H = b.y1 - b.y0 + pad * 2, k = Math.min(1100 / W, 1100 / H);
  let g = `<rect x="${b.x0 - pad}" y="${b.y0 - pad}" width="${W}" height="${H}" fill="#fff"/>`;
  P.rooms.forEach(r => g += `<polygon points="${pstr(r.pts)}" fill="${(FLOORS[r.floor] || FLOORS.none)[1]}" fill-opacity=".35"/>`);
  P.items.forEach(it => g += `<g transform="translate(${it.x} ${it.y}) rotate(${it.rot || 0})" fill="#fff" fill-opacity=".85" stroke="#333" stroke-width="${1.2 / k}">${itemSym(it).replace(/class="[^"]*"/g, '')}</g><text x="${it.x}" y="${it.y}" font-size="${10 / k}" text-anchor="middle" fill="#a33" font-family="Arial">${esc((TYPES[it.t] || {}).label || '')}</text>`);
  P.walls.forEach(w => g += `<polygon points="${pstr(wallPoly(w))}" fill="#222"/>`);
  P.opens.forEach(o => { const q = openPos(P, o); if (!q) return; const t = (q.w.th || TH) / 2 + 0.05, hw = o.w / 2, at = (s1, s2) => [q.c[0] + q.u[0] * s1 + q.n[0] * s2, q.c[1] + q.u[1] * s1 + q.n[1] * s2];
    g += `<polygon points="${pstr([at(-hw, t), at(hw, t), at(hw, -t), at(-hw, -t)])}" fill="${o.type === 'window' ? '#6cb4e8' : '#fff'}" stroke="#222" stroke-width="${1 / k}"/>`; });
  P.rooms.forEach(r => { const c = centroid(r.pts); g += `<text x="${c[0]}" y="${c[1]}" font-size="${16 / k}" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#123">${esc(r.name)}</text>`; });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * k)}" height="${Math.round(H * k)}" viewBox="${b.x0 - pad} ${b.y0 - pad} ${W} ${H}">${g}</svg>`;
  return new Promise(ok => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(img, 0, 0); ok(c.toDataURL('image/png')); }; img.onerror = () => ok(null); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
}
async function getIdeas() {
  if (!P.walls.length) { $('#pa_msg').innerHTML = '<p class="banner sec">Draw the walls first, then ask for ideas.</p>'; return; }
  ideasBusy = true; drawSide(); const s = A.set();
  let image = null; try { image = await planPng(); } catch (e) {}
  const body = {mode: 'plan_ideas', plan: planText(), image, goals: P.goals || '', budget: P.budget || '', checks: checks().filter(c => c.lvl === 'warn').map(c => c.text).join('\n'), company: s.company, location: s.address,
    types: Object.values(TYPES).map(t => `${t.k} = ${t.label} (${r1(t.w)} x ${r1(t.d)})`).join('\n'), floors: Object.entries(FLOORS).map(([k, f]) => `${k} = ${f[0]}`).join('\n')};
  const r = await A.aiCall(body); ideasBusy = false;
  if (!r.data || !Array.isArray(r.data.ideas)) { drawSide(); const m = $('#pa_msg'); if (m) m.innerHTML = `<p class="banner sec">${esc(r.err ? A.aiErrText(r.err) : 'The AI didn’t send ideas back — try again.')}</p>`; return; }
  ideas = {summary: r.data.summary || '', ideas: r.data.ideas, at: new Date().toISOString()}; P.ideas = ideas; save(); if (location.hash === '#' + id) drawSide();
}
const STYLE_OK = (k, v) => ({wall: 1, cab: 1, counter: 1, hwFin: 1, island: 1}[k] ? /^#[0-9a-f]{6}$/i.test(v) || (k === 'island' && v === '') : k === 'door' ? DOORS.some(x => x[0] === v) : k === 'hw' ? HWS.some(x => x[0] === v) : k === 'splash' ? SPLASH.some(x => x[0] === v) : k === 'appl' ? APPL.some(x => x[0] === v) : false);
function applyChanges(ch) {
  snap(); let n = 0; const item = i => P.items.find(x => x.id === i), num = v => (typeof v === 'number' && isFinite(v) ? v : parseFloat(v));
  ch.forEach(c => { try {
    if (c.op === 'set_floor') { const r = P.rooms.find(x => x.id === c.room) || (P.rooms.length === 1 ? P.rooms[0] : null); if (r && FLOORS[c.value]) { r.floor = c.value; n++; } }
    else if (c.op === 'set_wall_paint' && /^#[0-9a-f]{6}$/i.test(c.value)) { P.style.wall = c.value; n++; }
    else if (c.op === 'set_wall_color' && /^#[0-9a-f]{6}$/i.test(c.value)) { const w = P.walls.find(x => x.id === c.wall); if (w) { w.color = c.value; n++; } }
    else if (c.op === 'set_cabinets' && /^#[0-9a-f]{6}$/i.test(c.value)) { P.style.cab = c.value; n++; }
    else if (c.op === 'set_counter' && /^#[0-9a-f]{6}$/i.test(c.value)) { P.style.counter = c.value; n++; }
    else if (c.op === 'add_item' && TYPES[c.type] && isFinite(num(c.x)) && isFinite(num(c.y))) { const it = mkItem(c.type, num(c.x), num(c.y), num(c.rot) || 0); if (num(c.w) > 0) it.w = num(c.w); if (num(c.d) > 0) it.d = num(c.d); if (c.snap !== false) snapToWall(P, it, 0.6); P.items.push(it); n++; }
    else if (c.op === 'remove_item' && item(c.item)) { P.items = P.items.filter(x => x.id !== c.item); n++; }
    else if (c.op === 'move_item' && item(c.item)) { const it = item(c.item); if (isFinite(num(c.x))) it.x = num(c.x); if (isFinite(num(c.y))) it.y = num(c.y); if (isFinite(num(c.rot))) it.rot = num(c.rot); n++; }
    else if (c.op === 'resize_item' && item(c.item)) { const it = item(c.item); if (num(c.w) > 0) it.w = num(c.w); if (num(c.d) > 0) it.d = num(c.d); n++; }
    else if (c.op === 'add_opening' && ['door', 'double', 'slider', 'pocket', 'opening', 'window'].includes(c.type)) { if (addOpen(P, [num(c.x), num(c.y)], c.type, num(c.w) || undefined)) n++; }
    else if (c.op === 'change_opening') { const o = P.opens.find(x => x.id === c.opening); if (o) { if (c.type) o.type = c.type; if (num(c.w) > 0) o.w = num(c.w); n++; } }
    else if (c.op === 'remove_opening' && P.opens.some(x => x.id === c.opening)) { P.opens = P.opens.filter(x => x.id !== c.opening); n++; }
    else if (c.op === 'set_style' && STYLE_OK(c.key, c.value)) { P.style[c.key] = c.value; n++; }
    else if (c.op === 'set_item_style' && item(c.item) && (STYLE_OK(c.key, c.value) || (c.key === 'variant' && VARIANTS[item(c.item).t]?.some(v => v[0] === c.value)) || (c.key === 'color' && /^#[0-9a-f]{6}$/i.test(c.value)))) { item(c.item)[c.key] = c.value; n++; }
    else if (c.op === 'rename_room') { const r = P.rooms.find(x => x.id === c.room); if (r && c.value) { r.name = String(c.value).slice(0, 40); n++; } }
  } catch (e) { /* skip a bad change */ } });
  if (!n) hist.pop(); return n;
}

/* =========================================================================
   3D view (three.js, loaded on demand)
   ========================================================================= */
const T3URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
let T3 = null, R = null, t3loading = null; const parkEl = document.createElement('div');
const loadThree = () => T3 ? Promise.resolve(T3) : (t3loading || (t3loading = import(T3URL).then(m => (T3 = m)).catch(e => { t3loading = null; throw e; })));
function park3d() { if (R && R.renderer.domElement.parentNode !== parkEl) parkEl.appendChild(R.renderer.domElement); }
async function mount3d() {
  const el = $('#pl3d'); if (!el) return;
  try { await loadThree(); } catch (e) { el.innerHTML = '<div class="pl-3dmsg">The 3D view needs an internet connection to load. Your plan is saved — try again when you’re online.</div>'; return; }
  if (el !== $('#pl3d')) return;
  if (!R) { try { R = make3d(); } catch (e) { el.innerHTML = '<div class="pl-3dmsg">This device couldn’t start 3D (WebGL is off or unsupported).</div>'; return; } }
  el.innerHTML = ''; el.appendChild(R.renderer.domElement); R.el = el;
  if (R.ro) R.ro.disconnect(); R.ro = new ResizeObserver(() => { resize3d(); }); R.ro.observe(el);
  bind3d(el); build3d(); resize3d(); if (R.fitFor !== id) { R.fitFor = id; R.cam.mode = 'orbit'; camFit(); } camBtns();
  const cut = $('#plCut'); cut.checked = !!R.cut; cut.onchange = () => { R.cut = cut.checked; build3d(); req(); };
  document.querySelectorAll('[data-cam]').forEach(b => b.onclick = () => setCam(b.dataset.cam));
}
function make3d() {
  const T = T3, renderer = new T.WebGLRenderer({antialias: true}); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(45, 1, 0.1, 600);
  scene.add(new T.HemisphereLight(0xffffff, 0x8a94a0, 2.1)); const amb = new T.AmbientLight(0xffffff, 0.35); scene.add(amb);
  const sun = new T.DirectionalLight(0xfff6e8, 2.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
  const root = new T.Group(); scene.add(root);
  return {renderer, scene, camera, sun, root, cam: {mode: 'orbit', th: -0.6, ph: 0.9, r: 40, tg: new T.Vector3()}, walk: {eye: new T.Vector3(0, 5.3, 0), yaw: 0, pitch: -0.05}, cut: false, mats: new Map(), tex: {}, floors: []};
}
function resize3d() { if (!R || !R.el || !R.el.isConnected) return; const w = R.el.clientWidth || 300, h = R.el.clientHeight || 300; R.renderer.setSize(w, h, false); R.renderer.domElement.style.width = '100%'; R.renderer.domElement.style.height = '100%'; R.camera.aspect = w / h; req(); }
function req() { if (!R || R.raf) return; R.raf = requestAnimationFrame(() => { R.raf = 0; if (!R.el || !R.el.isConnected) return; applyCam(); R.renderer.render(R.scene, R.camera); }); }
function need3d() { if (!R || !R.el || !R.el.isConnected) return; clearTimeout(R.bt); R.bt = setTimeout(() => { build3d(); req(); }, drag ? 60 : 30); }
// Seeded random so textures look the same every time
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
function splashTex(key) { const sp = SPLASH.find(x => x[0] === key) || SPLASH[1]; return patTex('s:' + key, sp[2] || '#eeeeea', sp[3] === 'small' ? 'small' : sp[3]); }
function floorTex(key) { const f = FLOORS[key] || FLOORS.none; return patTex('f:' + key, f[1], f[2], key === 'tile_slate' ? '#3c3f42' : null); }
// Canvas textures for floors and backsplash tile. Returns a texture where 1 UV unit = 1 foot.
function patTex(ck, color, pat, grout) {
  if (R.tex[ck]) return R.tex[ck]; const c = document.createElement('canvas'), N = 512; c.width = c.height = N; const x = c.getContext('2d'), rnd = rng([...ck].reduce((a, ch) => a * 31 + ch.charCodeAt(0) | 0, 7) & 0x7fffffff || 13);
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255, m = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${m(r)},${m(g)},${m(b)})`; };
  const gr = grout || shade(color, 0.78), lines = (cols, rows, lw = 3) => { x.strokeStyle = gr; x.lineWidth = lw; for (let i = 0; i <= cols; i++) { x.beginPath(); x.moveTo(i * N / cols, 0); x.lineTo(i * N / cols, N); x.stroke(); } for (let j = 0; j <= rows; j++) { x.beginPath(); x.moveTo(0, j * N / rows); x.lineTo(N, j * N / rows); x.stroke(); } };
  x.fillStyle = color; x.fillRect(0, 0, N, N); let tile = 4;
  if (pat === 'plank') { const rows = 7, h = N / rows; for (let i = 0; i < rows; i++) { let pos = -rnd() * N; while (pos < N) { const L = N * (0.45 + rnd() * 0.6); x.fillStyle = shade(color, 0.86 + rnd() * 0.24); x.fillRect(pos, i * h, L, h);
      x.globalAlpha = 0.12; for (let k = 0; k < 6; k++) { x.fillStyle = shade(color, 0.7); x.fillRect(pos, i * h + rnd() * h, L, 1); } x.globalAlpha = 1; x.fillStyle = shade(color, 0.6); x.fillRect(pos, i * h, 2, h); pos += L; } x.fillStyle = shade(color, 0.62); x.fillRect(0, i * h, N, 2); } }
  else if (pat === 'herring') { tile = 3; const u = N / 8; for (let n = -6; n <= 6; n++) for (let k = -12; k <= 12; k++) { const ox = n * 2 * u + k * u, oy = -n * 2 * u + k * u;
      x.fillStyle = shade(color, 0.84 + rnd() * 0.26); x.fillRect(ox + 1, oy + 1, u * 2 - 2, u - 2); x.fillStyle = shade(color, 0.84 + rnd() * 0.26); x.fillRect(ox + 1, oy + u + 1, u - 2, u * 2 - 2); }
    x.globalCompositeOperation = 'destination-over'; x.fillStyle = shade(color, 0.55); x.fillRect(0, 0, N, N); x.globalCompositeOperation = 'source-over'; }
  else if (pat === 'tile' || pat === 'tile24' || pat === 'marble') { const cols = 2, rows = pat === 'tile' ? 4 : 2, tw = N / cols, th = N / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { x.fillStyle = shade(color, 0.95 + rnd() * 0.08); x.fillRect(i * tw, j * th, tw, th);
      if (pat === 'marble') { x.strokeStyle = 'rgba(120,120,125,.35)'; x.lineWidth = 1.5; for (let v = 0; v < 3; v++) { x.beginPath(); let px = i * tw + rnd() * tw, py = j * th; x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (rnd() - 0.5) * 50; py += th / 8; x.lineTo(px, py); } x.stroke(); } } }
    lines(cols, rows); }
  else if (pat === 'checker') { tile = 2; const n = 2, s = N / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? '#26272a' : shade(color, 0.97 + rnd() * 0.05); x.fillRect(i * s, j * s, s, s); } lines(2, 2, 2); }
  else if (pat === 'subway' || pat === 'zellige') { tile = 1; const rows = 4, cols = 2, h = N / rows, w = N / cols; for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) { const ox = j % 2 ? w / 2 : 0;
      x.fillStyle = shade(color, pat === 'zellige' ? 0.82 + rnd() * 0.3 : 0.96 + rnd() * 0.06); x.fillRect(i * w + ox + 2, j * h + 2, w - 4, h - 4); if (pat === 'zellige') { x.globalAlpha = 0.25; x.fillStyle = '#fff'; x.fillRect(i * w + ox + 8, j * h + 6, w * 0.4, 6); x.globalAlpha = 1; } }
    x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#d8d6d0'; x.fillRect(0, 0, N, N); x.globalCompositeOperation = 'source-over'; }
  else if (pat === 'small') { tile = pat === 'small' && ck.startsWith('s:') ? 1 : 2; const n = 12, s = N / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = shade(color, 0.94 + rnd() * 0.08); x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); } x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#b9bab8'; x.fillRect(0, 0, N, N); x.globalCompositeOperation = 'source-over'; }
  else { tile = pat === 'carpet' ? 2 : 6; for (let i = 0; i < 9000; i++) { x.fillStyle = shade(color, 0.88 + rnd() * 0.22); x.globalAlpha = 0.35; x.fillRect(rnd() * N, rnd() * N, 2, 2); } x.globalAlpha = 1; }
  const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(1 / tile, 1 / tile); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 8; return (R.tex[ck] = t);
}
function build3d() {
  if (!R || !T3 || !P) return; const T = T3, root = R.root;
  root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); root.clear(); R.mats.forEach(m => m.dispose()); R.mats.clear(); R.floors = [];
  const dark = matchMedia('(prefers-color-scheme: dark)').matches && document.documentElement.dataset.theme !== 'light';
  R.scene.background = new T.Color(dark ? '#16202e' : '#e6ebf1');
  const M = (c, o = {}) => { const k = c + '|' + (o.rough ?? '') + '|' + (o.metal ?? '') + '|' + (o.op ?? '') + '|' + (o.map || '') + '|' + (o.side || ''); if (!R.mats.has(k)) R.mats.set(k, new T.MeshStandardMaterial({color: new T.Color(c), roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, transparent: o.op != null, opacity: o.op ?? 1, depthWrite: o.op == null, map: o.map ? (o.map.startsWith('s:') ? splashTex(o.map.slice(2)) : floorTex(o.map)) : null, side: o.side ? T.DoubleSide : T.FrontSide})); return R.mats.get(k); };
  const add = (geo, mat, x, y, z, parent = root, shadow = true) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = shadow; parent.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, parent) => add(new T.BoxGeometry(Math.max(0.01, w), Math.max(0.01, h), Math.max(0.01, d)), mat, x, y + h / 2, z, parent);
  const Hh = P.wallH || 8, cut = R.cut && R.cam.mode !== 'walk' ? 3 : null, pts = planPts(P), b = pts.length ? bbox(pts) : {x0: 0, y0: 0, x1: 20, y1: 16}, cx = (b.x0 + b.x1) / 2, cz = (b.y0 + b.y1) / 2, size = Math.max(10, b.x1 - b.x0, b.y1 - b.y0);
  // ground + floors
  const gm = add(new T.PlaneGeometry(size * 30, size * 30).rotateX(-Math.PI / 2), M(dark ? '#2a3546' : '#d4d9d0', {rough: 1}), cx, -0.02, cz); gm.castShadow = false; R.floors.push(gm);
  P.rooms.forEach(r => { if (r.pts.length < 3) return; const g = new T.ShapeGeometry(new T.Shape(r.pts.map(p => new T.Vector2(p[0], p[1])))); g.rotateX(Math.PI / 2); const m = add(g, M('#ffffff', {map: r.floor || 'none', rough: /tile|marble/.test(r.floor) ? 0.45 : 0.8, side: 1}), 0, 0.01, 0); m.castShadow = false; R.floors.push(m); });
  // walls with openings cut out
  const glass = M('#bfe2f7', {op: 0.28, rough: 0.05, metal: 0.1}), trim = M('#f7f6f2', {rough: 0.6}), doorM = M('#f4f3ef', {rough: 0.55}), frameM = M('#3b3f44', {rough: 0.5});
  P.walls.forEach(w => { const {L, u, n} = winfo(w), th = w.th || TH, ea = joint(P, w, 'a') ? th / 2 : 0, eb = joint(P, w, 'b') ? th / 2 : 0, h = cut ?? Hh, mat = M(w.color || P.style.wall, {rough: 0.9}), ang = -Math.atan2(u[1], u[0]);
    const at = (s, nn = 0) => [w.a[0] + u[0] * s + n[0] * nn, w.a[1] + u[1] * s + n[1] * nn];
    const piece = (s0, s1, y0, y1) => { if (s1 - s0 < 0.01 || y1 - y0 < 0.01) return; const c = at((s0 + s1) / 2), m = add(new T.BoxGeometry(s1 - s0, y1 - y0, th), mat, c[0], (y0 + y1) / 2, c[1]); m.rotation.y = ang; };
    const ops = P.opens.filter(o => o.wall === w.id).map(o => ({o, s0: Math.max(0, o.t * L - o.w / 2), s1: Math.min(L, o.t * L + o.w / 2)})).sort((p, q) => p.s0 - q.s0);
    let s = -ea; ops.forEach(({o, s0, s1}) => { const top = Math.min(Hh, (o.sill || 0) + o.h), win = o.type === 'window';
      piece(s, s0, 0, h); if (win && o.sill > 0) piece(s0, s1, 0, Math.min(h, o.sill)); if (top < h) piece(s0, s1, top, h); s = Math.max(s, s1);
      const c = at((s0 + s1) / 2), ow = s1 - s0, grp = new T.Group(); grp.position.set(c[0], 0, c[1]); grp.rotation.y = ang; root.add(grp);
      if (win) { if (!cut || o.sill + 0.5 < cut) { const gh = Math.min(o.h, (cut ?? 99) - o.sill); if (gh > 0.05) { box(ow, gh, 0.04, glass, 0, o.sill, 0, grp).castShadow = false; box(ow, 0.06, 0.06, frameM, 0, o.sill + gh / 2 - 0.03, 0, grp); box(0.06, gh, 0.06, frameM, 0, o.sill, 0, grp); }
          box(ow + 0.3, 0.07, th + 0.25, trim, 0, o.sill - 0.07, 0, grp); } }
      else if (!cut) { const sg = o.flip ? -1 : 1;
        if (o.type === 'door' || o.type === 'double') { const leaves = o.type === 'double' ? [[-ow / 2, ow / 2, 1], [ow / 2, ow / 2, -1]] : [[(o.hinge === 'b' ? 1 : -1) * ow / 2, ow, o.hinge === 'b' ? -1 : 1]];
          leaves.forEach(([hx, lw, dir]) => { const pv = new T.Group(); pv.position.set(hx, 0, sg * th / 2); pv.rotation.y = -dir * sg * 70 * R2; grp.add(pv); box(lw - 0.04, Math.min(o.h, Hh) - 0.02, 0.12, doorM, dir * lw / 2, 0, 0.06 * sg, pv);
            const kn = add(new T.SphereGeometry(0.09, 12, 8), frameM, dir * (lw - 0.25), 3, 0.06 * sg + 0.14 * sg, pv); kn.castShadow = false; }); }
        else if (o.type === 'slider') { box(ow / 2 + 0.1, top - 0.02, 0.05, glass, -ow / 4, 0, 0.06, grp).castShadow = false; box(ow / 2 + 0.1, top - 0.02, 0.05, glass, ow / 4, 0, -0.06, grp).castShadow = false; box(ow, 0.08, th, frameM, 0, top - 0.08, 0, grp); }
        box(ow + 0.25, 0.25, th + 0.12, trim, 0, top, 0, grp); } });
    piece(s, L + eb, 0, h);
    if (cut) { const c = at(L / 2 + (eb - ea) / 2), m = add(new T.BoxGeometry(L + ea + eb, 0.04, th + 0.01), M('#5b6470'), c[0], h + 0.02, c[1]); m.rotation.y = ang; } });
  // items
  const st = P.style; P.items.forEach(it => { const T0 = TYPES[it.t] || {}; if (cut && (it.z || T0.z || 0) >= cut) return; const g = new T.Group(); g.position.set(it.x, it.z ?? T0.z ?? 0, it.y); g.rotation.y = -(it.rot || 0) * R2; root.add(g); item3d(it, T0, g, M, box, add, st); });
  // sun & shadows sized to the plan
  R.sun.position.set(cx + size * 0.7, size * 1.4, cz + size * 0.9); R.sun.target.position.set(cx, 0, cz); const sc = R.sun.shadow.camera, e = size * 0.9; sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 1; sc.far = size * 4; sc.updateProjectionMatrix();
  R.bounds = {cx, cz, size}; req();
}
// The style an item uses: its own choice if set, otherwise the plan's
const sty = (it, k, st = P.style) => { if (it[k] != null && it[k] !== '') return it[k]; if (k === 'cab') return (/island/.test(it.t) && st.island) || st.cab || STYLE0.cab; return st[k] ?? STYLE0[k]; };
function item3d(it, T0, g, M, box, add, st) {
  const T = T3, w = it.w, d = it.d, h = it.h, col = it.color, white = M('#f8f8f6', {rough: 0.25}), steel = M('#c4c8cc', {rough: 0.35, metal: 0.6}), black = M('#222', {rough: 0.5});
  const wood = M(col || '#8b6b4a', {rough: 0.7}), fab = M(col || (T0.bed ? '#8b6b4a' : '#8a939b'), {rough: 0.95});
  const cyl = (rt, rb, hh, mat, x, y, z, sx = 1, sz = 1, seg = 24) => { const m = add(new T.CylinderGeometry(rt, rb, hh, seg), mat, x, y + hh / 2, z, g); m.scale.set(sx, 1, sz); return m; };
  const hwFin = sty(it, 'hwFin', st), hwM = M(hwFin, {metal: 0.75, rough: 0.32}), cabCol = col && T0.cab ? col : sty(it, 'cab', st), cabM = M(cabCol, {rough: 0.55});
  const carcM = M(shadeHex(cabCol, 0.72), {rough: 0.7});
  // One door or drawer front, with its hardware. pull: 'top'|'bottom'|'left'|'right'|'center' — where the handle goes.
  const front = (x0, x1, y0, y1, zf, pull, opts = {}) => { const gp = 0.012, pw = x1 - x0 - gp * 2, ph = y1 - y0 - gp * 2, cx = (x0 + x1) / 2, door = opts.door || sty(it, 'door', st), mat = opts.mat || cabM, hw = opts.hw || sty(it, 'hw', st);
    if (pw <= 0.05 || ph <= 0.05) return; const fw = Math.min(0.2, pw / 5, ph / 5);
    box(pw, ph, 0.05, mat, cx, y0 + gp, zf + 0.025, g);
    if (door === 'shaker' || door === 'glass' || door === 'raised') { [[cx, y0 + gp, pw, fw], [cx, y1 - gp - fw, pw, fw]].forEach(([fx, fy, ww, hh]) => box(ww, hh, 0.03, mat, fx, fy, zf + 0.065, g));
      [[x0 + gp + fw / 2], [x1 - gp - fw / 2]].forEach(([fx]) => box(fw, ph - fw * 2, 0.03, mat, fx, y0 + gp + fw, zf + 0.065, g));
      if (door === 'glass' && T0.upper && !opts.mat) box(pw - fw * 2, ph - fw * 2, 0.02, M('#cfe3ee', {op: 0.35, rough: 0.05}), cx, y0 + gp + fw, zf + 0.06, g).castShadow = false;
      if (door === 'raised') box(pw - fw * 2.6, ph - fw * 2.6, 0.035, mat, cx, y0 + gp + fw * 1.3, zf + 0.07, g); }
    if (hw === 'none' || opts.noHw) return; const hz = zf + 0.1;
    const hx = pull === 'left' ? x0 + 0.17 : pull === 'right' ? x1 - 0.17 : cx, hy = pull === 'top' ? y1 - 0.2 : pull === 'bottom' ? y0 + 0.2 : (pull === 'center' ? (y0 + y1) / 2 : (T0.upper ? y0 + 0.35 : y1 - 0.35));
    const horiz = pull === 'top' || pull === 'bottom' || pull === 'center';
    if (hw === 'knob') add(new T.SphereGeometry(0.055, 12, 8), hwM, hx, hy, hz, g, false);
    else if (hw === 'cup' && horiz) { const c = add(new T.CylinderGeometry(0.15, 0.15, 0.06, 16, 1, false, 0, Math.PI), hwM, hx, hy, hz, g, false); c.rotation.z = Math.PI / 2; c.rotation.y = Math.PI / 2; }
    else if (hw === 'edge') box(Math.min(0.5, pw * 0.5), 0.03, 0.06, hwM, cx, y1 - gp - 0.02, zf + 0.07, g);
    else { const L = Math.min(horiz ? 0.75 : 0.6, (horiz ? pw : ph) * 0.6); if (horiz) box(L, 0.035, 0.035, hwM, hx, hy - 0.017, hz, g); else box(0.035, L, 0.035, hwM, hx, hy - L / 2, hz, g); } };
  const doorsRow = (y0, y1, zf, opts) => { const n = Math.max(1, Math.round(w / 1.6)), dw = w / n; for (let i = 0; i < n; i++) { const pull = n === 1 ? (opts && opts.pull1) || 'right' : i % 2 ? 'left' : 'right'; front(-w / 2 + i * dw, -w / 2 + (i + 1) * dw, y0, y1, zf, pull, opts); } };
  if (T0.cab) { const top = T0.ctop ? 0.125 : 0, toe = T0.upper ? 0 : 0.33, zf = d / 2 - (T0.ctop ? 0.08 : 0) - 0.05, door = sty(it, 'door', st);
    if (T0.upper && door === 'open') { for (let k = 0; k < 3; k++) box(w, 0.1, d, cabM, 0, k * (h - 0.1) / 2, 0, g); return; }
    if (toe) box(w - 0.05, toe, d - 0.3, M('#2c2c2c'), 0, 0, -0.1, g);
    box(w - 0.02, h - top - toe, zf + d / 2 - 0.006, cabM, 0, toe, (zf - d / 2) / 2 - 0.003, g); box(w - 0.04, h - top - toe - 0.02, 0.004, carcM, 0, toe + 0.01, zf - 0.002, g);
    const y0 = toe, y1 = h - top;
    if (T0.upper || y1 - y0 > 4) doorsRow(y0, y1, zf);
    else if (T0.sinks && T0.g === 'Bath') { box(w, 0.4, 0.04, cabM, 0, y1 - 0.42, zf + 0.02, g); doorsRow(y0, y1 - 0.45, zf); }
    else if (T0.sinks) { front(-w / 2, w / 2, y1 - 0.55, y1, zf, 'center', {noHw: true}); doorsRow(y0, y1 - 0.55, zf); }
    else if (w <= 2.1 && !/island/.test(it.t)) { const n = 3, hh = (y1 - y0) / n; for (let i = 0; i < n; i++) front(-w / 2, w / 2, y0 + i * hh, y0 + (i + 1) * hh, zf, 'center'); }
    else { front(-w / 2, w / 2, y1 - 0.55, y1, zf, 'center'); doorsRow(y0, y1 - 0.55, zf); }
    if (T0.ctop) { const over = T0.seats ? 1 : 0, ctM = M(sty(it, 'counter', st), {rough: 0.25}); box(w + 0.06, top, d + 0.06 + over, ctM, 0, h - top, over / 2, g);
      const sp = sty(it, 'splash', st), kit = T0.g === 'Kitchen' && !/island/.test(it.t);
      if (kit && sp !== 'none') { const H = 1.5, gm = new T.BoxGeometry(w + 0.06, H, 0.03), uv = gm.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w + 0.06), uv.getY(i) * H); add(gm, sp === 'match' ? ctM : M('#ffffff', {map: 's:' + sp, rough: 0.3}), 0, h + H / 2, -d / 2 + 0.015, g); }
      else if (T0.g === 'Bath') box(w + 0.06, 0.33, 0.06, ctM, 0, h, -d / 2 + 0.03, g);
      const fauM = hwM; for (let i = 0; i < (T0.sinks || 0); i++) { const sxp = -w / 2 + w * (i + 0.5) / T0.sinks; box(Math.min(1.6, w / T0.sinks * 0.6), 0.02, d * 0.5, T0.g === 'Bath' ? white : steel, sxp, h + 0.002, 0.05, g);
        cyl(0.04, 0.04, T0.g === 'Bath' ? 0.55 : 0.95, fauM, sxp, h, -d / 2 + 0.3); box(0.06, 0.05, T0.g === 'Bath' ? 0.4 : 0.55, fauM, sxp, h + (T0.g === 'Bath' ? 0.5 : 0.9), -d / 2 + 0.3 + (T0.g === 'Bath' ? 0.2 : 0.27), g); }
      if (T0.seats) for (let i = 0; i < Math.floor(w / 2); i++) { const sxp = -w / 2 + (i + 0.5) * w / Math.floor(w / 2); cyl(0.6, 0.6, 0.12, fab, sxp, 2.4, d / 2 + 1.3); cyl(0.06, 0.06, 2.4, black, sxp, 0, d / 2 + 1.3); } }
    return; }
  // appliances: finish + type
  const fin = sty(it, 'appl', st), panel = fin === 'panel';
  const apM = panel ? cabM : M(fin === 'black' ? '#3b3d40' : fin === 'white' ? '#f1f1ef' : fin === 'slate' ? '#6b6e70' : '#c4c8cc', {rough: fin === 'white' ? 0.3 : 0.35, metal: fin === 'white' ? 0 : 0.55});
  const handleM = panel ? hwM : M(fin === 'black' ? '#1d1e20' : fin === 'white' ? '#d8d8d6' : '#9a9ea3', {metal: 0.8, rough: 0.3});
  const vbar = (x, y, L, z) => box(0.06, L, 0.1, handleM, x, y, z, g), hbar = (x, y, L, z) => box(L, 0.06, 0.1, handleM, x, y, z, g);
  const gap = (x, y, ww, hh, z) => box(ww, hh, 0.02, black, x, y, z, g);
  switch (it.t) {
    case 'toilet': box(w * 0.9, 1.25, 0.6, white, 0, 1.25, -d / 2 + 0.3, g); cyl(0.42, 0.3, 1.25, white, 0, 0, 0.25, w / 0.95, 1.25); cyl(0.44, 0.44, 0.06, white, 0, 1.25, 0.25, w / 0.95, 1.3); break;
    case 'tub': box(w, h, d, white, 0, 0, 0, g); box(w - 0.5, 0.02, d - 0.45, M('#d7e7f1', {rough: 0.1}), 0, h - 0.04, 0, g); break;
    case 'freetub': cyl(0.5, 0.42, h, white, 0, 0, 0, w, d); cyl(0.46, 0.46, 0.02, M('#d7e7f1', {rough: 0.1}), 0, h - 0.05, 0, w * 0.95, d * 0.9); break;
    case 'shower': case 'shower36': box(w, h, d, M('#e5e5e3', {rough: 0.35}), 0, 0, 0, g); box(w, 6.5, 0.04, M('#cfe9f7', {op: 0.22, rough: 0.05}), 0, h, d / 2 - 0.02, g).castShadow = false; box(0.05, 6.5, 0.05, steel, w / 2 - 0.03, h, d / 2 - 0.02, g);
      cyl(0.03, 0.03, 0.8, steel, 0, 6.2, -d / 2 + 0.3); cyl(0.3, 0.3, 0.04, steel, 0, 6.6, -d / 2 + 0.55); break;
    case 'range': { const v = it.variant || 'gas', zf = d / 2; box(w, h - 0.08, d, apM, 0, 0, 0, g);
      if (v === 'induction') { box(w, 0.06, d, M('#141414', {rough: 0.08, metal: 0.2}), 0, h - 0.08, 0, g); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => cyl(0.3, 0.3, 0.005, M('#555', {rough: 0.3}), a * w / 4.5, h - 0.02, b * d / 5)); }
      else { box(w, 0.06, d, black, 0, h - 0.08, 0, g); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { cyl(0.26, 0.26, 0.04, M('#333'), a * w / 4.5, h - 0.03, b * d / 5); box(w / 2 - 0.1, 0.06, 0.05, M('#111'), a * w / 4.5, h, b * d / 5, g); });
        box(w, v === 'pro' ? 0.9 : 0.6, 0.2, apM, 0, h - 0.02, -d / 2 + 0.1, g); }
      box(w - 0.5, 1.2, 0.03, M('#111', {rough: 0.15}), 0, 0.7, zf, g); hbar(0, 2.1, w - 0.4, zf + 0.06);
      if (v === 'pro') for (let i = 0; i < 5; i++) cyl(0.07, 0.07, 0.08, handleM, -w / 2 + w * (i + 0.5) / 5, 2.4, zf + 0.04); break; }
    case 'fridge': { const v = it.variant || 'french', zf = d / 2; box(w, h, d, apM, 0, 0, 0, g);
      if (v === 'french') { gap(0, 2.35, w, 0.04, zf); gap(0, 2.4, 0.03, h - 2.5, zf); vbar(-0.18, 2.8, 2.2, zf + 0.06); vbar(0.18, 2.8, 2.2, zf + 0.06); hbar(0, 2.05, w * 0.6, zf + 0.06); }
      else if (v === 'sbs') { gap(-w * 0.08, 0.1, 0.03, h - 0.2, zf); vbar(-w * 0.08 - 0.15, 1.8, 2.6, zf + 0.06); vbar(-w * 0.08 + 0.15, 1.8, 2.6, zf + 0.06); }
      else if (v === 'top') { gap(0, h * 0.68, w, 0.04, zf); vbar(w / 2 - 0.2, h * 0.72, 1.0, zf + 0.06); vbar(w / 2 - 0.2, h * 0.68 - 2.2, 1.8, zf + 0.06); }
      else vbar(w / 2 - 0.2, 1.5, 3, zf + 0.06);
      if (panel) { box(w, h, 0.05, cabM, 0, 0, zf + 0.03, g); } break; }
    case 'dw': { const zf = d / 2; if (panel) { box(w, h - 0.33, d, carcM, 0, 0.33, 0, g); front(-w / 2, w / 2, 0.33, h, zf - 0.05, 'top'); }
      else { box(w, h, d, apM, 0, 0, 0, g); hbar(0, h - 0.4, w - 0.3, zf + 0.06); box(w, 0.33, 0.02, black, 0, 0, zf, g); } break; }
    case 'hood': { const v = it.variant || 'chimney', ceil = (P.wallH || 8) - (it.z ?? 5.25), cM = v === 'wood' ? cabM : v === 'plaster' ? M(st.wall || STYLE0.wall, {rough: 0.9}) : apM;
      if (v === 'chimney') { box(w, 0.35, d, cM, 0, 0, 0, g); const c = add(new T.CylinderGeometry(0.45, w * 0.62, 0.9, 4), cM, 0, 0.35 + 0.45, -d / 2 + d / 2, g); c.rotation.y = Math.PI / 4; c.scale.set(1, 1, d / w); box(w * 0.38, Math.max(0.3, ceil - 1.25), d * 0.45, cM, 0, 1.25, -d / 2 + d * 0.225, g); }
      else { const top = Math.max(1, ceil); const c = add(new T.CylinderGeometry(w * 0.42, w * 0.72, top, 4), cM, 0, top / 2, 0, g); c.rotation.y = Math.PI / 4; c.scale.set(1, 1, d / w); box(w + 0.15, 0.2, d + 0.1, cM, 0, 0, 0.05, g); }
      box(w * 0.8, 0.02, d * 0.7, M('#555', {metal: 0.6, rough: 0.4}), 0, -0.01, 0, g); break; }
    case 'washer': case 'dryer': box(w, h, d, white, 0, 0, 0, g); const dr = add(new T.CylinderGeometry(0.62, 0.62, 0.06, 28), M(it.t === 'washer' ? '#9fb5c4' : '#555', {rough: 0.2}), 0, 1.5, d / 2 + 0.02, g); dr.rotation.x = Math.PI / 2; box(w, 0.5, 0.05, M('#ddd'), 0, h - 0.5, d / 2, g); break;
    case 'sofa': case 'loveseat': case 'chair': { const arm = 0.5; box(w, 1.35, d, fab, 0, 0.25, 0, g); box(w, 1.6, 0.7, fab, 0, 1.15, -d / 2 + 0.35, g); box(arm, 0.8, d, fab, -w / 2 + arm / 2, 1.6, 0, g); box(arm, 0.8, d, fab, w / 2 - arm / 2, 1.6, 0, g);
      const n = it.t === 'chair' ? 1 : it.t === 'loveseat' ? 2 : 3, cw = (w - arm * 2) / n; for (let i = 0; i < n; i++) box(cw - 0.06, 0.35, d - 0.8, M(col || '#8a939b', {rough: 1}), -w / 2 + arm + cw * (i + 0.5), 1.6, 0.35, g);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(0.15, 0.25, 0.15, black, a * (w / 2 - 0.2), 0, b * (d / 2 - 0.2), g)); break; }
    case 'king': case 'queen': case 'full': case 'twin': box(w, 1.1, d, wood, 0, 0, 0, g); box(w - 0.12, 0.8, d - 0.2, M('#f3f1ec', {rough: 1}), 0, 1.1, 0.05, g); box(w, 3.6, 0.25, wood, 0, 0, -d / 2 + 0.12, g);
      box(w - 0.12, 0.25, d * 0.55, M(col ? '#e9e6df' : '#9fb0bf', {rough: 1}), 0, 1.9, d * 0.2, g); const np = w > 4 ? 2 : 1; for (let i = 0; i < np; i++) box(w / np - 0.5, 0.45, 1.1, M('#fbfbf8', {rough: 1}), -w / 2 + (i + 0.5) * w / np, 1.9, -d / 2 + 0.9, g); break;
    case 'rug': box(w, 0.03, d, M(col || '#b8a183', {rough: 1}), 0, 0, 0, g).castShadow = false; break;
    case 'plant': cyl(0.45, 0.35, 1.2, M('#b46a4a', {rough: 0.8}), 0, 0, 0); add(new T.SphereGeometry(0.8, 16, 12), M('#4f7a46', {rough: 0.9}), 0, 2.4, 0, g).scale.set(1, 1.5, 1); break;
    case 'wh': cyl(w / 2, w / 2, h, white, 0, 0, 0); break;
    case 'stairs': { const n = Math.max(3, Math.round(h * 12 / 7.5)), rise = h / n, run = d / n; for (let i = 0; i < n; i++) box(w, rise * (i + 1), run, M(col || '#a7835c', {rough: 0.7}), 0, 0, d / 2 - run * (i + 0.5), g); break; }
    case 'fireplace': box(w, h, d, M(col || '#8d857b', {rough: 0.95}), 0, 0, 0, g); box(w * 0.55, h * 0.45, 0.1, M('#1d1d1d'), 0, 0.6, d / 2 - 0.02, g); box(w + 0.4, 0.25, d + 0.3, M('#6b5444'), 0, h, 0.1, g); break;
    case 'island': case 'island8': break;
    default:
      if (T0.table) { const top = 0.12, topM = M(col || '#9b7653', {rough: 0.55});
        if (T0.round) cyl(w / 2, w / 2, top, topM, 0, h - top, 0, 1, d / w, 32); else box(w, top, d, topM, 0, h - top, 0, g);
        if (T0.round) cyl(0.15, 0.4, h - top, black, 0, 0, 0); else [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(0.15, h - top, 0.15, topM, a * (w / 2 - 0.25), 0, b * (d / 2 - 0.25), g));
        if (T0.chairs) { const spots = T0.round ? [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([a, b]) => [a * (w / 2 + 0.6), b * (d / 2 + 0.6), Math.atan2(-a, -b)]) : [].concat(...Array.from({length: Math.max(1, Math.round(w / 2.2))}, (_, i) => { const xx = -w / 2 + w * (i + 0.5) / Math.max(1, Math.round(w / 2.2)); return [[xx, -d / 2 - 0.6, Math.PI], [xx, d / 2 + 0.6, 0]]; }));
          spots.forEach(([sx, sz, ry]) => { const c = new T.Group(); c.position.set(sx, 0, sz); c.rotation.y = ry; g.add(c); box(1.4, 0.12, 1.4, topM, 0, 1.5, 0, c); box(1.4, 1.5, 0.12, topM, 0, 1.6, 0.64, c); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(0.1, 1.5, 0.1, topM, a * 0.6, 0, b * 0.6, c)); }); }
      } else if (T0.round) cyl(w / 2, w / 2, h, M(col || '#bbb'), 0, 0, 0, 1, d / w);
      else box(w, h, d, T0.appl ? steel : T0.wood ? wood : M(col || '#b9b6b0', {rough: 0.7}), 0, 0, 0, g);
  }
}

/* ---------- 3D camera ---------- */
function camBtns() { document.querySelectorAll('[data-cam]').forEach(b => b.classList.toggle('on', b.dataset.cam === R.cam.mode)); const h = $('#pl3dHint'); if (h) h.textContent = R.cam.mode === 'walk' ? 'Drag to look around · tap the floor to walk there · scroll or pinch to step forward/back' : R.cam.mode === 'top' ? 'Drag to move · pinch or scroll to zoom' : 'Drag to spin · pinch or scroll to zoom · right-drag or two fingers to move'; }
function camFit() { if (!R.bounds) build3d(); const {cx, cz, size} = R.bounds; R.cam.tg.set(cx, 1.5, cz); const asp = R.camera.aspect || 1.4; R.cam.r = size * 1.8 / Math.min(1, Math.pow(asp / 1.3, 0.8)); if (R.cam.mode === 'top') { R.cam.r = size * 1.25; R.cam.ph = 0.0001; } else R.cam.ph = size < 16 ? 0.5 : 0.85; req(); }
function setCam(m) {
  if (!R) return; const was = R.cam.mode; R.cam.mode = m;
  if (m === 'walk') { const r = (sel && sel.k === 'room' && find(sel)) || [...P.rooms].sort((a, b) => roomArea(b) - roomArea(a))[0]; const c = r ? centroid(r.pts) : [R.bounds.cx, R.bounds.cz];
    const bb = r ? bbox(r.pts) : null; R.walk.eye.set(bb ? bb.x0 + (bb.x1 - bb.x0) * 0.2 + 0.5 : c[0], 5.3, bb ? bb.y1 - (bb.y1 - bb.y0) * 0.15 - 0.5 : c[1]); R.walk.yaw = Math.atan2(c[0] - R.walk.eye.x, -(c[1] - R.walk.eye.z)); R.walk.pitch = -0.08; }
  if (m === 'top' || (m === 'orbit' && was !== 'orbit')) { if (m === 'orbit') R.cam.ph = 0.9; camFit(); }
  build3d(); camBtns(); req();
}
function applyCam() { const c = R.camera, T = T3;
  if (R.cam.mode === 'walk') { const W = R.walk; c.position.copy(W.eye); c.up.set(0, 1, 0); c.lookAt(W.eye.x + Math.sin(W.yaw) * Math.cos(W.pitch), W.eye.y + Math.sin(W.pitch), W.eye.z - Math.cos(W.yaw) * Math.cos(W.pitch)); c.fov = 70; }
  else { const {th, ph, r, tg} = R.cam; c.position.set(tg.x + r * Math.sin(ph) * Math.sin(th), tg.y + r * Math.cos(ph), tg.z + r * Math.sin(ph) * Math.cos(th)); if (R.cam.mode === 'top') c.up.set(0, 0, -1); else c.up.set(0, 1, 0); c.lookAt(tg); c.fov = 45; }
  c.near = R.cam.mode === 'walk' ? 0.2 : 0.5; c.updateProjectionMatrix(); }
function bind3d(el) {
  const pp = new Map(); let st = null;
  const pan = (dx, dy) => { const c = R.cam, f = c.r * 0.0016, th = c.mode === 'top' ? 0 : c.th; const right = [Math.cos(th), -Math.sin(th)], fwd = [-Math.sin(th), -Math.cos(th)];
    if (c.mode === 'top') { c.tg.x -= dx * f; c.tg.z -= dy * f; } else { c.tg.x -= (right[0] * dx - fwd[0] * dy) * f; c.tg.z -= (right[1] * dx - fwd[1] * dy) * f; } };
  const step = k => { const W = R.walk; W.eye.x += Math.sin(W.yaw) * k; W.eye.z -= Math.cos(W.yaw) * k; };
  el.onpointerdown = e => { try { el.setPointerCapture(e.pointerId); } catch (x) {} pp.set(e.pointerId, [e.clientX, e.clientY]); st = {x: e.clientX, y: e.clientY, moved: false, btn: e.button, shift: e.shiftKey}; if (pp.size === 2) { const [a, b] = [...pp.values()]; st.pd = dist(a, b); st.pm = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; } };
  el.onpointermove = e => { if (!pp.has(e.pointerId) || !st) return; const prev = pp.get(e.pointerId); pp.set(e.pointerId, [e.clientX, e.clientY]); const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
    if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > 4) st.moved = true;
    if (pp.size >= 2) { const [a, b] = [...pp.values()], d = dist(a, b), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (R.cam.mode === 'walk') step((d - st.pd) * 0.03); else { R.cam.r = Math.max(3, Math.min(300, R.cam.r * st.pd / d)); pan(m[0] - st.pm[0], m[1] - st.pm[1]); } st.pd = d; st.pm = m; req(); return; }
    if (R.cam.mode === 'walk') { R.walk.yaw -= dx * 0.005; R.walk.pitch = Math.max(-1.2, Math.min(1.2, R.walk.pitch + dy * 0.004)); }
    else if (R.cam.mode === 'top' || st.btn === 2 || st.shift) pan(dx, dy);
    else { R.cam.th -= dx * 0.008; R.cam.ph = Math.max(0.08, Math.min(1.5, R.cam.ph - dy * 0.006)); }
    req(); };
  el.onpointerup = e => { pp.delete(e.pointerId); if (st && !st.moved && pp.size === 0 && R.cam.mode === 'walk') { // tap: walk to that spot
      const r = el.getBoundingClientRect(), ray = new T3.Raycaster(); ray.setFromCamera(new T3.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), R.camera);
      const h = ray.intersectObjects(R.floors, false)[0]; if (h) { const W = R.walk, from = W.eye.clone(), to = new T3.Vector3(h.point.x, 5.3, h.point.z); let k = 0; const go = () => { k = Math.min(1, k + 0.08); W.eye.lerpVectors(from, to, 1 - Math.pow(1 - k, 3)); req(); if (k < 1) requestAnimationFrame(go); }; go(); } }
    if (pp.size < 2 && st) { st.pd = null; } };
  el.onpointercancel = e => pp.delete(e.pointerId);
  el.oncontextmenu = e => e.preventDefault();
  el.onwheel = e => { e.preventDefault(); if (R.cam.mode === 'walk') step(-e.deltaY * 0.01); else R.cam.r = Math.max(3, Math.min(300, R.cam.r * Math.exp(e.deltaY * 0.0012))); req(); };
}

return {init, list, editor, newPlanModal, openProject: k => { curProj = k; if (location.hash === '#plans') list(); else location.hash = 'plans'; }, TYPES, FLOORS, _t: {fromTemplate, checks: () => checks(), takeoff: () => takeoff(), setP: x => { P = x; }, planText: () => planText()}};
})();
