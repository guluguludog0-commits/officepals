// Anime-style coworkers (VRM models), worn over the office's little figures.
//
// The office still builds each coworker as a little procedural figure and
// still poses it every frame (arms, legs, head, sitting). dressUp() loads a
// VRM model into that figure, hides the figure's own body (keeping its props:
// phone, cup, book, parcel, envelope) and, every frame, sync() turns the
// figure's pose into the model's bones. So every action the office has works
// for the models too, with no animation files.
//
// Everyone wears one: coworkers and their little helpers alike (the helpers
// smaller). The round little figure is never shown, not even while a model
// is still loading.
import * as THREE from 'three';
import { GLTFLoader } from '/vendor/three/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '/vendor/three-vrm/three-vrm.module.js';

/** pixiv's VRoid sample avatars A, B, K (VRoid Studio presets, free to use
 *  commercially, may be redistributed, no credit needed), Sendagaya Shino
 *  (CC0), and teoteome's short-haired girl and long-haired maid (CC0). */
export const VRM_MODELS = ['AvatarSample_A', 'Sendagaya_Shino', 'AvatarSample_B', 'AvatarSample_K', 'Teo_Maid', 'Teo_Shortcut'];
/** Your assistant, at your desk (pixiv's AvatarSample_M, the blue-and-white
 *  maid): never handed out to a session. */
export const ME_MODEL = 'AvatarSample_M';
const BASE = '/models/'; // (shrunk with scripts/compress-vrm.mjs: textures ≤1024 px, no morph normals)

const HEIGHT = 1.62;          // as tall as the little figures, give or take
const SEAT_HIPS = 0.7;        // where the figures' hips are when they sit (legs pivot 0.4 + lift 0.3)
const SIT_LIFT = 0.3;         // (the office lifts the body this much to sit)

const loader = new GLTFLoader();
loader.register((parser) => new VRMLoaderPlugin(parser));
const files = new Map();      // name → Promise<ArrayBuffer>, each file fetched once
const fetchModel = (name) => {
  if (!files.has(name)) files.set(name, fetch(BASE + name + '.vrm').then((r) => {
    if (!r.ok) throw new Error(`${r.status} ${name}`);
    return r.arrayBuffer();
  }));
  return files.get(name);
};
const uses = new Map(VRM_MODELS.map((n) => [n, 0]));

const byShirt = new Map(); // a coworker's shirt colour → its model (its helpers wear the same)
/** Give a little figure (from makeCharacter) a model to wear. A coworker gets
 *  the one fewest others are wearing; a helper (same shirt as the coworker
 *  who sent it) dresses like its coworker, only smaller. */
export function dressUp(ch, { shirt, sub = false, model = null } = {}) {
  let name = model ?? (sub ? byShirt.get(shirt) : null);
  if (!name) {
    name = [...uses].sort((a, b) => a[1] - b[1])[0][0];
    if (!sub) { uses.set(name, uses.get(name) + 1); byShirt.set(shirt, name); ch.counted = true; }
  }
  ch.vrmName = name;
  const props = new Set([ch.book, ch.envelope, ch.parcel, ch.cup, ch.phone]);
  const show = (on) => { const walk = (o) => { if (props.has(o)) return; if (o.isMesh) o.visible = on; o.children.forEach(walk); }; walk(ch.body); };
  show(false); // the figure's own body never shows; its props stay
  ch.undress = () => undress(ch);
  fetchModel(name)
    .then((buf) => new Promise((resolve, reject) => loader.parse(buf, '', resolve, reject)))
    .then((gltf) => { if (ch.gone) return VRMUtils.deepDispose(gltf.scene); wear(ch, gltf); })
    .catch((e) => { console.warn('[characters] could not load', name, e); show(true); }); // (better the old figure than no one)
}
/** Gone (out of the door, or a helper's job done): free the model. */
function undress(ch) {
  ch.gone = true;
  if (ch.counted) { uses.set(ch.vrmName, Math.max(0, uses.get(ch.vrmName) - 1)); ch.counted = false; }
  if (ch.vrm) { VRMUtils.deepDispose(ch.vrm.vrm.scene); ch.vrm.holder.removeFromParent(); ch.vrm = null; ch.sync = null; }
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z); // (V() or V(x, y, z))
function wear(ch, gltf) {
  const vrm = gltf.userData.vrm;
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.rotateVRM0(vrm); // now it faces +z, like the figures
  // Older (VRM 0) models get turned round to do that, so their bones work
  // in a frame facing -z; newer ones face +z all along.
  const flip = Math.abs(vrm.scene.rotation.y) > 1;
  vrm.scene.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } });
  const holder = new THREE.Group();
  holder.add(vrm.scene);
  const box = new THREE.Box3().setFromObject(vrm.scene);
  holder.scale.setScalar(HEIGHT / (box.max.y - box.min.y));
  holder.updateMatrixWorld(true);
  const bone = (n) => vrm.humanoid.getNormalizedBoneNode(n);
  const hipY = bone('hips').getWorldPosition(V()).y;
  // Sunglasses for the back of the floor, on the model's own head.
  const shades = new THREE.Group();
  const head = bone('head');
  const eye = bone('leftEye') ?? bone('rightEye');
  const eyeAt = eye ? eye.getWorldPosition(V()) : head.getWorldPosition(V()).add(new THREE.Vector3(0, 0.07, 0.08));
  head.worldToLocal(eyeAt);
  const dark = new THREE.MeshStandardMaterial({ color: 0x15122a, roughness: 0.2, metalness: 0.3 });
  for (const s of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.008), dark);
    lens.position.set(0.032 * s, eyeAt.y, eyeAt.z + (flip ? -0.035 : 0.035));
    shades.add(lens);
  }
  shades.visible = false;
  head.add(shades);
  ch.body.add(holder);
  ch.vrm = {
    vrm, flip, holder, hipY, shades, t: Math.random() * 10, blinkAt: 2 + Math.random() * 3,
    phase: 0, walk: 0, speed: 0, last: null,                       // the walk
    armR: null, armL: null,                                        // (smoothed arm aims)
    gaze: { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, next: 0 },     // where the eyes look
  };
  ch.sync = (dt, name, sit, desk) => sync(ch, dt, name, sit, desk);
  measure(ch, ch.vrm);
  // (for checking: the deepest any arm point goes into the body or face, in cm, after the last pose)
  ch.vrm.report = (detail = false) => {
    let worst = 0;
    const all = [];
    for (const side of ['left', 'right']) {
      const b = (n) => vrm.humanoid.getNormalizedBoneNode(side + n);
      const S = bodyPos(b('UpperArm'), ch.body, V()), E = bodyPos(b('LowerArm'), ch.body, V()), H = bodyPos(b('Hand'), ch.body, V());
      for (const t of SEG) { const d = inside(ch.vrm, ch, V().lerpVectors(S, E, t)); worst = Math.max(worst, d); all.push([side, 'up', t, +(d * 100).toFixed(1)]); }
      for (const t of [0.3, 0.6, 1]) { const d = inside(ch.vrm, ch, V().lerpVectors(E, H, t)); worst = Math.max(worst, d); all.push([side, 'fore', t, +(d * 100).toFixed(1)]); }
    }
    return detail ? all.filter((r) => r[3] > 0) : +(worst * 100).toFixed(1);
  };
}

// ── Moving the bones ────────────────────────────────────────────────────────
//
// Everything below works in the body's frame (the figure's): facing +z, its
// right side at -x, "forward" angles positive. Each direction is turned into
// the bone's parent's frame before the bone is rotated, so turned hips, a
// leaning back and older models (whose bones face -z) all come out right.
const DOWN = new THREE.Vector3(0, -1, 0);
const RIGHT_X = new THREE.Vector3(1, 0, 0), LEFT_X = new THREE.Vector3(-1, 0, 0);
const v3 = V(), v4 = V(), q1 = new THREE.Quaternion(), qp = new THREE.Quaternion(), qBody = new THREE.Quaternion();
let flip = false;                  // (the model being synced: do its bones face -z?)
const FWD = () => (flip ? 1 : -1); // a bone's rotation.x that tips it forward
const ease = (k) => k * k * (3 - 2 * k);
const bone = (vrm, n) => vrm.humanoid.getNormalizedBoneNode(n);
const armRest = (side) => ((side === 'right') === flip ? RIGHT_X : LEFT_X); // the arm in the T-pose

/** Where the figure's limb (a pivot hanging straight down) points. */
const pivotDir = (pivot, out) => out.copy(DOWN).applyEuler(pivot.rotation);
/** A direction `a` radians forward of straight down, nudged sideways by `x`. */
const swingDir = (a, x, out) => out.set(x, -Math.cos(a), Math.sin(a)).normalize();

function aimBones(upper, lower, rest, upDir, loDir) {
  upper.parent.getWorldQuaternion(qp).premultiply(qBody);         // the parent, in the body's frame
  v3.copy(upDir).applyQuaternion(q1.copy(qp).invert());
  upper.quaternion.setFromUnitVectors(rest, v3.normalize());
  qp.multiply(upper.quaternion);                                  // the upper bone, in the body's frame
  v4.copy(loDir).applyQuaternion(q1.copy(qp).invert());
  lower.quaternion.setFromUnitVectors(rest, v4.normalize());
}
const setLeg = (vrm, side, thigh, shin) => aimBones(bone(vrm, side + 'UpperLeg'), bone(vrm, side + 'LowerLeg'), DOWN, thigh, shin);
const setArm = (vrm, side, up, fore) => aimBones(bone(vrm, side + 'UpperArm'), bone(vrm, side + 'LowerArm'), armRest(side), up, fore);

// ── Arms: reach for where the figure's hand is ──
//
// The figures have short arms and a big round head, so copying their arm
// angles put a long arm straight up in the air where a figure touches its
// chin. Instead: find where the figure's hand is on its body (by its chin, on
// its head, at the keyboard, in front of its chest), find the same place on
// the model, and bend shoulder and elbow to reach it (two-bone IK).
const FIG = { hips: 0.4, shoulder: 0.84, head: 1.18, top: 1.55, shoulderX: 0.33, arm: 0.4 };
const pS = V(), pE = V(), pH = V(), dST = V(), pole = V(), tgt = V();
function bodyPos(node, body, out) { node.getWorldPosition(out); return body.worldToLocal(out); }
function landmarks(m, ch) { // the model's floor, hips, shoulders and head, in the body's frame
  const s = m.holder.scale.x;
  const L = {};
  L.floor = m.holder.position.y;
  L.hips = bodyPos(bone(m.vrm, 'hips'), ch.body, pS).y;
  const sh = bodyPos(bone(m.vrm, 'leftUpperArm'), ch.body, pS);
  L.shoulder = sh.y; L.shoulderX = Math.abs(sh.x);
  L.head = bodyPos(bone(m.vrm, 'head'), ch.body, pS).y + 0.1 * s;
  L.top = L.head + 0.17 * s;
  return L;
}
function remapY(y, L) { // a height on the figure's body → the same place on the model
  const fk = [0, FIG.hips, FIG.shoulder, FIG.head, FIG.top], mk = [L.floor, L.hips, L.shoulder, L.head, L.top];
  let i = 0;
  while (i < 3 && y > fk[i + 1]) i++;
  return mk[i] + ((y - fk[i]) / (fk[i + 1] - fk[i])) * (mk[i + 1] - mk[i]);
}
function reach(m, dt, ch, side, pivot, L, goal = null, pull = 0, poleHint = null) {
  const vrm = m.vrm;
  const upper = bone(vrm, side + 'UpperArm'), lower = bone(vrm, side + 'LowerArm'), hand = bone(vrm, side + 'Hand');
  const out = side === 'right' ? -1 : 1;
  // the figure's hand (body frame), moved onto the model
  const f = tgt.copy(DOWN).applyEuler(pivot.rotation).multiplyScalar(FIG.arm).add(pivot.position);
  const up = Math.min(1, Math.max(0, (f.y - FIG.shoulder) / (FIG.head - FIG.shoulder)));
  // Up by the face or head: go to the same place on the model.
  const atPlace = V().set(
    f.x * (L.shoulderX / FIG.shoulderX),
    remapY(f.y, L),
    f.z * (1 - 0.6 * up) + 0.03 * up,                              // a face sits nearer the body than a big round head
  );
  // Lower down: point the arm the same way, at this arm's own length (a
  // hanging arm hangs straight); reaching forward, the elbow bends a little.
  const dir = pivotDir(pivot, V());
  bodyPos(upper, ch.body, pS);
  const len = (m.len1 ?? 0.27) + (m.len2 ?? 0.25);
  const along = V().copy(pS).addScaledVector(dir, len * (0.97 - 0.25 * Math.max(0, dir.z)));
  along.x += out * 0.07 * Math.max(0, -dir.y);                       // and clears the hips
  // (by the face = within reach of the big round head: a chin, the top of the
  // head; arms raised in a cheer or a stretch are further out, and go up straight)
  const nearHead = Math.hypot(f.x, f.y - FIG.head, f.z);
  const wp = Math.min(1, Math.max(0, (0.5 - nearHead) / 0.1)) * Math.min(1, Math.max(0, (f.y - (FIG.shoulder - 0.12)) / 0.24));
  const want = along.lerp(atPlace, wp);
  // A real place for the hand (on the keys, round the phone, the cup): blended
  // in over a moment as the action starts, and out as it ends.
  const wk = side === 'right' ? 'goalR' : 'goalL';
  m[wk] = (m[wk] ?? 0) + ((goal ? 1 : 0) - (m[wk] ?? 0)) * (1 - Math.exp(-dt * 6));
  if (goal) (side === 'right' ? (m.lastGoalR ??= V()) : (m.lastGoalL ??= V())).copy(goal);
  const last = side === 'right' ? m.lastGoalR : m.lastGoalL;
  if (last && m[wk] > 0.001) want.lerp(last, m[wk]);
  // smoothed: the figures' quick jiggles (typing) would shake a whole long arm
  const key = side === 'right' ? 'handR' : 'handL';
  if (!m[key]) m[key] = want.clone();
  m[key].lerp(want, 1 - Math.exp(-dt * (goal ? 16 : 8))); // (a hand on its way to something real keeps up with it)
  // two bones: shoulder → elbow → hand
  bodyPos(upper, ch.body, pS); bodyPos(lower, ch.body, pE); bodyPos(hand, ch.body, pH);
  const l1 = (m.len1 ??= pS.distanceTo(pE)), l2 = (m.len2 ??= pE.distanceTo(pH));
  const goalAt = clear(m, ch, m[key].clone());                    // never inside the body or the face
  dST.subVectors(goalAt, pS);
  const d = Math.min(Math.max(dST.length(), Math.abs(l1 - l2) + 0.02), (l1 + l2) * 0.985);
  dST.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  pole.set(out * (0.6 - 0.35 * pull), -1, -0.2);                  // elbows go down, out, a little back (held in close: pull)
  if (poleHint) pole.copy(poleHint);
  pole.addScaledVector(dST, -pole.dot(dST)).normalize();
  const handAt = V().copy(pS).addScaledVector(dST, d);
  // The elbow can go anywhere round the line from shoulder to hand: from the
  // natural place, turn it outwards until the arm clears the body (smoothly).
  const sideAxis = V().crossVectors(dST, pole).normalize();
  const elbowAt = (turn) => V().copy(pS).addScaledVector(dST, a)
    .addScaledVector(V().copy(pole).multiplyScalar(Math.cos(turn)).addScaledVector(sideAxis, Math.sin(turn)), h);
  const ek = side === 'right' ? 'turnR' : 'turnL';
  const was = m[ek] ?? 0;
  // the least turn that clears; nearest the current one first, so it doesn't flick between sides
  let bestTurn = was, bestClip = armClip(m, ch, pS, elbowAt(was), handAt);
  if (bestClip > 0.001) {
    const tries = [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.1, -1.1, 1.5, -1.5].sort((p, q) => Math.abs(p - was) - Math.abs(q - was));
    for (const turn of tries) {
      const c = armClip(m, ch, pS, elbowAt(turn), handAt);
      if (c < bestClip - 0.0005) { bestClip = c; bestTurn = turn; }
      if (c < 0.001) break;
    }
  } else if (Math.abs(was) > 0.01 && armClip(m, ch, pS, elbowAt(0), handAt) < 0.001) bestTurn = 0; // drift back to the natural place when it's clear
  // smoothed as an angle, so the elbow always stays where the arm's two bones can put it
  m[ek] = was + (bestTurn - was) * (1 - Math.exp(-dt * 8));
  const elbow = elbowAt(m[ek]);
  m.clipNow = (m.clipNow ?? 0) + armClip(m, ch, pS, elbow, handAt);
  return { up: elbow.clone().sub(pS).normalize(), fore: handAt.clone().sub(elbow).normalize() };
}


// ── The body's real shape, so hands and arms keep out of it ──────────────────
//
// Measured once per model, in its rest pose, by casting rays at its own mesh
// (hair left out): how far the chest and belly come forward, how far back the
// back goes, how wide the body is, and where the face is. Kept relative to the
// chest and head bones, so they move with a lean or a nod.
function measure(ch, m) {
  const vrm = m.vrm;
  const meshes = [];
  vrm.scene.traverse((o) => { if (o.isMesh && !/hair|ahoge/i.test(o.name + ' ' + (o.parent?.name ?? '')) && !(o.material?.name && /hair/i.test(o.material.name))) meshes.push(o); });
  ch.root.updateMatrixWorld(true);

  // Every vertex where it is now (skinned), in the body's frame, once; then a ray
  // straight along an axis is a flat point-in-triangle test across the triangles.
  // (Hundreds of rays through skinned meshes took seconds, and froze the page
  // whenever someone new came in; this gives the same hits in a blink.)
  const toBody = new THREE.Matrix4().copy(ch.body.matrixWorld).invert(), mm = new THREE.Matrix4();
  let count = 0, tris = 0;
  for (const o of meshes) { const g = o.geometry; count += g.attributes.position.count; tris += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(count * 3), I = new Uint32Array(tris), pv = V();
  let k = 0, t = 0;
  for (const o of meshes) {
    const g = o.geometry, n = g.attributes.position.count, base = k / 3;
    if (g.index) for (let i = 0; i < g.index.count; i++) I[t++] = base + g.index.getX(i);
    else for (let i = 0; i < n; i++) I[t++] = base + i;
    mm.multiplyMatrices(toBody, o.matrixWorld);
    for (let i = 0; i < n; i++, k += 3) {
      o.getVertexPosition(i, pv).applyMatrix4(mm);
      P[k] = pv.x; P[k + 1] = pv.y; P[k + 2] = pv.z;
    }
  }
  const hit = (from, dir) => {
    const ax = dir[0] ? 0 : 2, s = -(dir[0] || dir[2]); // the axis it runs along; s = +1: from the + side (the hit is the biggest value)
    const ox = ax === 0 ? 2 : 0, u = from[ox], y = from[1];
    let best = -Infinity;
    for (let i = 0; i < t; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
      const ay = P[a + 1], by = P[b + 1], cy = P[c + 1];
      if ((ay > y && by > y && cy > y) || (ay < y && by < y && cy < y)) continue;
      const au = P[a + ox], bu = P[b + ox], cu = P[c + ox];
      if ((au > u && bu > u && cu > u) || (au < u && bu < u && cu < u)) continue;
      // barycentric weights of (u, y) in the triangle, flat
      const d = (by - cy) * (au - cu) + (cu - bu) * (ay - cy);
      if (Math.abs(d) < 1e-12) continue;
      const wa = ((by - cy) * (u - cu) + (cu - bu) * (y - cy)) / d, wb = ((cy - ay) * (u - cu) + (au - cu) * (y - cy)) / d, wc = 1 - wa - wb;
      if (wa < 0 || wb < 0 || wc < 0) continue;
      const v = s * (wa * P[a + ax] + wb * P[b + ax] + wc * P[c + ax]);
      if (v > best) best = v;
    }
    if (best === -Infinity || s * best > 4) return null;
    const out = V().set(...from);
    out.setComponent(ax, s * best);
    return out;
  };
  const sh = bodyPos(bone(vrm, 'leftUpperArm'), ch.body, V()).y, hips = bodyPos(bone(vrm, 'hips'), ch.body, V()).y;
  const chestY = sh - 0.1, bellyY = hips + 0.12;
  const front = hit([0, chestY, 2], [0, 0, -1])?.z ?? 0.12, belly = hit([0, bellyY, 2], [0, 0, -1])?.z ?? 0.1;
  const back = hit([0, chestY, -2], [0, 0, 1])?.z ?? -0.1;
  const zc = (front + back) / 2;
  // the width at the waist, below where the arms (and loose sleeves) hang in the rest pose
  const waistY = hips + 0.17, zw = ((hit([0, waistY, 2], [0, 0, -1])?.z ?? 0.1) + (hit([0, waistY, -2], [0, 0, 1])?.z ?? -0.1)) / 2;
  const halfW = Math.min(0.17, Math.max(Math.abs(hit([2, waistY, zw], [-1, 0, 0])?.x ?? 0.12), Math.abs(hit([-2, waistY, zw], [1, 0, 0])?.x ?? 0.12)) + 0.015);
  const chestBone = bone(vrm, 'upperChest') ?? bone(vrm, 'chest');
  const toLocal = (b, p) => b.worldToLocal(ch.body.localToWorld(p.clone()));
  // the face: eyes, mouth and chin, and how far forward the face comes at the mouth
  const head = bone(vrm, 'head');
  const eyeB = bone(vrm, 'leftEye');
  const eyeY = eyeB ? bodyPos(eyeB, ch.body, V()).y : bodyPos(head, ch.body, V()).y + 0.06;
  const mouthY = eyeY - 0.055, chinY = eyeY - 0.085;
  const faceZ = hit([0, mouthY, 2], [0, 0, -1])?.z ?? 0.08;
  // The torso's real front and back, from the hips to the shoulders (the furthest
  // out across its width: a bust, an apron's bib), for keeping held things out of
  // it. Each level kept relative to the bone that carries it (the hips, or the chest).
  const hipsBone = bone(vrm, 'hips');
  const levels = [];
  for (let y = hips - 0.22; y <= sh + 0.021; y += 0.04) {
    let f = -1, b = 1;
    for (const x of [-0.09, -0.045, 0, 0.045, 0.09]) {
      const hf = hit([x, y, 2], [0, 0, -1]), hb = hit([x, y, -2], [0, 0, 1]);
      if (hf) f = Math.max(f, hf.z);
      if (hb) b = Math.min(b, hb.z);
    }
    if (f < b) continue;
    const zc2 = (f + b) / 2;
    const wx = Math.max(Math.abs(hit([2, y, zc2], [-1, 0, 0])?.x ?? 0.12), Math.abs(hit([-2, y, zc2], [1, 0, 0])?.x ?? 0.12));
    const on = y < hips + 0.14 ? hipsBone : chestBone;
    levels.push({ on, low: y < hips, f: toLocal(on, V().set(0, y, f)), b: toLocal(on, V().set(0, y, b)), w: Math.min(0.24, wx) });
  }
  // how thick a thigh is (with a skirt over it): seated, how high the lap comes
  // (seated, the thigh tips forward: what was in front of it is now on top)
  const legZ = bodyPos(bone(vrm, 'leftUpperLeg'), ch.body, V()).z;
  let thigh = 0.07;
  for (const x of [-0.09, 0.09]) { const hf = hit([x, hips - 0.15, 2], [0, 0, -1]); if (hf) thigh = Math.max(thigh, hf.z - legZ); }
  m.shape = {
    chestBone, head, hipsBone, levels, dy: 0, thigh: Math.min(0.2, thigh),
    torsoC: toLocal(chestBone, V().set(0, chestY, zc)),            // the torso's middle, at the chest
    halfW, halfD: Math.max(0.06, (front - back) / 2) + 0.005, bellyFront: belly, hips, sh, // (hips, sh: standing; dy: how far down they are now)
    mouth: toLocal(head, V().set(0, mouthY, faceZ)),                // the lips' surface
    chin: toLocal(head, V().set(0, chinY, faceZ - 0.012)),
    faceC: toLocal(head, V().set(0, (eyeY + chinY) / 2, faceZ - 0.075)), faceR: 0.085,
  };
}
const ARM_R = 0.035;            // an arm's thickness (radius), as clearance
const tC = V(), fC = V();
/** How far a point is inside the body or the face (0 = clear), body frame. */
function inside(m, ch, p) {
  const S = m.shape;
  if (!S) return 0;
  let worst = 0;
  if (p.y > S.hips + S.dy - 0.05 && p.y < S.sh + S.dy - 0.01) {   // (sitting, the body is lower down than when it was measured)
    S.chestBone.localToWorld(tC.copy(S.torsoC)); ch.body.worldToLocal(tC);
    const ex = (p.x - tC.x) / (S.halfW + ARM_R), ez = (p.z - tC.z) / (S.halfD + ARM_R);
    const r = Math.hypot(ex, ez);
    if (r < 1) worst = Math.max(worst, (1 - r) * Math.min(S.halfW, S.halfD));
  }
  S.head.localToWorld(fC.copy(S.faceC)); ch.body.worldToLocal(fC);
  const df = p.distanceTo(fC) - (S.faceR + ARM_R * 0.6);
  if (df < 0) worst = Math.max(worst, -df);
  return worst;
}
/** A point moved forward out of the body and away from the face. */
function clear(m, ch, p) {
  const lv = m.prof;
  if (lv && (m.sit ?? 0) < 0.5 && lv.length > 1 && p.y < lv[0].y + 0.3) {
    // (the widest the body is from the wrist down to the fingertips)
    const l = level(lv, p.y), l2 = level(lv, p.y - 0.09);
    const w = Math.max(l?.w ?? 0, l2?.w ?? 0), f = Math.max(l?.f ?? -1, l2?.f ?? -1), b = Math.min(l?.b ?? 1, l2?.b ?? 1);
    if (w > 0 && p.z > b - 0.03 && p.z < f + 0.03 && Math.abs(p.x) < w + 0.05) p.x = Math.sign(p.x || 1) * (w + 0.05);
  }
  for (let i = 0; i < 12 && inside(m, ch, p) > 0.002; i++) {
    const S = m.shape;
    S.head.localToWorld(fC.copy(S.faceC)); ch.body.worldToLocal(fC);
    if (p.distanceTo(fC) < S.faceR + ARM_R) p.add(V().subVectors(p, fC).setY(0).normalize().multiplyScalar(0.012).add(V(0, 0, 0.006)));
    else p.z += 0.012;
  }
  return p;
}
const SEG = [0.45, 0.7, 0.9, 1.0];
/** How badly an arm (shoulder → elbow → hand) cuts into the body or the face. */
function armClip(m, ch, s, e, h) {
  let sum = 0;
  for (const t of SEG) sum += inside(m, ch, V().lerpVectors(s, e, t));
  for (const t of [0.3, 0.6]) sum += inside(m, ch, V().lerpVectors(e, h, t));
  return sum;
}

// Fingers: a relaxed curl, not a flat cardboard hand; typing taps them.
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];
function hands(vrm, name, t) {
  const typing = name === 'type' || name === 'game';
  const holding = name === 'phone' || name === 'lounge' || name === 'read' || name === 'carry' || name === 'sip' || name === 'think';
  for (const side of ['left', 'right']) {
    const s = (side === 'right') === flip ? 1 : -1;                 // curls towards the palm (about z)
    FINGERS.forEach((f, i) => {
      let c = 0.22 + i * 0.06;                                      // relaxed: the little finger curls most
      if (holding) c = 0.75;
      if (typing) c = 0.35 + Math.max(0, Math.sin(t * (9 + i * 1.3) + i * 2.1 + (side === 'left' ? 1.7 : 0))) ** 6 * 0.35;
      const p = bone(vrm, side + f + 'Proximal'), m = bone(vrm, side + f + 'Intermediate'), d = bone(vrm, side + f + 'Distal');
      if (p) p.rotation.z = -s * c * 0.8;
      if (m) m.rotation.z = -s * c;
      if (d) d.rotation.z = -s * c * 0.7;
    });
    const th = bone(vrm, side + 'ThumbProximal');
    if (th) th.rotation.y = s * (holding ? 0.5 : 0.25);
  }
}

const HAPPY = new Set(['cheer', 'chat']); // (not 'wave': the happy face shuts the eyes, and a whole office waving at you like that, staring, was eerie)
const ANGRY = new Set(['steaming', 'strike']);
// The figures bob up and down as a whole in most poses (fine for a round
// little figure, odd for a person): the model stays on its feet, except
// where a bounce means something (a cheer, stomping, a stretch, falling over).
const BOUNCY = new Set(['cheer', 'steaming', 'stretch', 'strike']);
const STEP = 0.74;                 // metres per step, for a person this tall
const fw = V(), moved = V();
function sync(ch, dt, name, sit, desk) {
  const m = ch.vrm;
  const { vrm } = m;
  flip = m.flip;
  m.t += dt;
  const t = m.t;
  m.L ??= () => landmarks(m, ch);

  // ── The walk: stepped out by the distance actually covered (no sliding) ──
  const pos = ch.root.position;
  if (!m.last) m.last = pos.clone();
  moved.subVectors(pos, m.last);
  m.last.copy(pos);
  const dist = moved.length();
  fw.set(Math.sin(ch.root.rotation.y), 0, Math.cos(ch.root.rotation.y));
  // stepping backwards only when clearly going backwards (a moonwalk on the back of the
  // floor); a step to the side is walked forwards, not flicked to and fro
  const fwdPart = moved.dot(fw);
  if (fwdPart < -0.5 * dist) m.back = true; else if (fwdPart > -0.2 * dist) m.back = false;
  const dirSign = m.back ? -1 : 1;
  const sp = dt > 0 ? Math.min(6, dist / dt) : 0;
  m.speed += (sp - m.speed) * (1 - Math.exp(-dt * 8));
  const walking = (name === 'walk' || name === 'run') && m.speed > 0.15;
  m.walk += ((walking ? 1 : 0) - m.walk) * (1 - Math.exp(-dt * (walking ? 6 : 4)));
  // walk ↔ run blends over a moment (a hard switch, flicking at the edge, looked jerky)
  m.run = (m.run ?? 0) + ((name === 'run' ? 1 : 0) - (m.run ?? 0)) * (1 - Math.exp(-dt * 4));
  // a run takes longer strides, not just quicker ones: about two steps a second
  // walking, three running, as people do
  // (never quicker than a person steps, however fast the ground goes by: out in the
  // corridor you cover it far quicker than legs could, and stepping to match was frantic)
  const stepsNow = dist / (STEP * (1 + 0.6 * m.run) * ch.root.scale.x), stepsMax = (2.2 + 1.0 * m.run) * dt;
  m.phase += Math.min(stepsNow, stepsMax) * Math.PI * dirSign;
  const W = ease(Math.min(1, m.walk)), run = ease(m.run);
  const ph = m.phase;

  // ── Height: on the chair, no bouncing, a gentle rise and fall walking ──
  const bob = BOUNCY.has(name) ? 0 : ch.body.position.y - SIT_LIFT * sit; // what the figure bobs: cancel it
  const walkBob = (0.01 + 0.015 * run) * Math.cos(2 * ph) * W;    // (a gentle rise and fall, not a bounce)
  m.holder.position.y = sit * (SEAT_HIPS - SIT_LIFT - m.hipY) - bob + walkBob;
  m.shades.visible = ch.shades.visible;

  // ── Hips and back: twist with the stride, lean into a run, breathe ──
  const breathe = Math.sin(t * 1.7);
  const lean = (0.04 + 0.14 * run) * W;
  bone(vrm, 'hips').rotation.set(-FWD() * lean * 0.5, 0.11 * Math.sin(ph) * W, 0.03 * Math.sin(t * 0.35) * (1 - W) * (1 - sit));
  const hunch = { type: 0.1, game: 0.13, phone: 0.04, read: 0.06, lounge: 0 }[name] ?? 0; // leaning in to the keys, over a phone
  m.hunch = (m.hunch ?? 0) + (hunch - (m.hunch ?? 0)) * (1 - Math.exp(-dt * 4));
  bone(vrm, 'spine').rotation.set(-FWD() * (lean * 0.5 + m.hunch), 0, 0);
  bone(vrm, 'chest').rotation.set(-FWD() * 0.012 * breathe, -0.16 * Math.sin(ph) * W, 0);
  const upperChest = bone(vrm, 'upperChest');
  if (upperChest) upperChest.rotation.set(-FWD() * 0.01 * breathe, 0, 0);
  ch.root.updateMatrixWorld(true);
  ch.body.getWorldQuaternion(qBody).invert();

  // ── Legs ──
  for (const [side, pivot, off] of [['right', ch.legL, 0], ['left', ch.legR, Math.PI]]) {
    const p = ph + off;
    // walking: the thigh swings; the knee bends as the leg comes through,
    // nearly straight while it carries the weight
    const thighA = (0.4 + 0.3 * run) * Math.sin(p);
    const knee = 0.08 + (0.72 + 0.7 * run) * Math.max(0, Math.cos(p - 0.15)) ** 1.6;
    const shinA = thighA - knee;
    const poseThigh = pivotDir(pivot, V());
    const poseShin = poseThigh.clone().lerp(DOWN, sit).normalize(); // seated: the shin hangs over the chair's edge
    const thigh = poseThigh.lerp(swingDir(thighA, 0, V()), W).normalize();
    const shin = poseShin.lerp(swingDir(shinA, 0, V()), W).normalize();
    // standing about: the weight shifts slowly from foot to foot
    const rest = (1 - sit) * (1 - W) * (0.05 + 0.06 * Math.max(0, Math.sin(t * 0.35 + off)));
    if (rest > 0) { thigh.z += rest * 0.4; shin.z -= rest * 0.6; thigh.normalize(); shin.normalize(); }
    setLeg(vrm, side, thigh, shin);
    const foot = bone(vrm, side + 'Foot');                          // the foot stays nearer level than the shin
    if (foot) foot.rotation.x = FWD() * (-shinA * 0.5 * W);
  }

  // ── Arms: reach where the figure's hands are; walking, swing against the legs ──
  ch.root.updateMatrixWorld(true);
  const L = m.L();
  if (m.shape) m.shape.dy = L.hips - m.shape.hips;
  m.sit = sit;
  profile(m, ch, sit);
  m.clipNow = 0;
  const G = goals(m, ch, name, sit, L, t, desk);
  // Seated, an arm the figure lets hang would go down through the seat (or a
  // skirt): it rests on the thigh instead.
  if (sit > 0.5) for (const [k, pivot] of [['R', ch.armL], ['L', ch.armR]]) {
    if (G[k] || pivotDir(pivot, v3).y > -0.8) continue;
    const lap = onLap(m, ch, k === 'R' ? -1 : 1);
    G[k] = lap.at; G['pole' + k] = lap.pole; G.pull ??= 0.8;
  }
  for (const [side, pivot, off] of [['right', ch.armL, 0], ['left', ch.armR, Math.PI]]) {
    const r = reach(m, dt, ch, side, pivot, L, side === 'right' ? G.R : G.L, G.pull ?? 0, side === 'right' ? G.poleR : G.poleL);
    if (W > 0.01) {
      // swinging against the legs; a runner's arms bend at the elbow and pump
      // (seen through your own eyes: a smaller swing, the forearms kept low, so they
      // don't keep flashing up into the bottom of the view)
      const A = ch.calmArms ? 0.45 : 1;
      const swing = -(0.3 + 0.3 * run) * A * Math.sin(ph + off);
      const out = side === 'right' ? -1 : 1;
      const wUp = swingDir(swing, out * 0.2, V()), wFore = swingDir(swing + 0.25 + 1.2 * run * (ch.calmArms ? 0.4 : 1), out * 0.12, V());
      setArm(vrm, side, r.up.lerp(wUp, W).normalize(), r.fore.lerp(wFore, W).normalize());
    } else setArm(vrm, side, r.up, r.fore);
  }
  hands(vrm, name, t);
  wrists(m, vrm, name, dt);

  // ── Head: follows the figure's head; steadied against the walk's twist ──
  const hg = ch.headGroup.rotation;
  const pitch = flip ? -hg.x : hg.x;
  bone(vrm, 'neck').rotation.set(pitch * 0.4, hg.y * 0.4 + 0.03 * Math.sin(ph) * W, 0);
  bone(vrm, 'head').rotation.set(pitch * 0.6 + FWD() * 0.01 * breathe, hg.y * 0.6, 0);

  // ── Face: blinks, a smile, a frown, eyes that wander ──
  const em = vrm.expressionManager;
  if (em) {
    if (t > m.blinkAt + 0.13) m.blinkAt = t + (Math.random() < 0.2 ? 0.25 : 2 + Math.random() * 3.5); // now and then a double blink
    em.setValue('blink', t > m.blinkAt ? Math.sin(Math.min(1, (t - m.blinkAt) / 0.13) * Math.PI) : 0);
    em.setValue('happy', HAPPY.has(name) ? 0.8 : 0);
    em.setValue('angry', ANGRY.has(name) ? 0.9 : 0);
  }
  const g = m.gaze;
  if (t > g.next) { // small glances, as eyes do
    const atWork = name === 'type' || name === 'game' || name === 'read' || name === 'phone';
    g.toYaw = (Math.random() - 0.5) * (atWork ? 8 : 18);
    g.toPitch = (Math.random() - 0.5) * 8 - (atWork ? 4 : 0);
    g.next = t + 0.8 + Math.random() * 2.5;
  }
  g.yaw += (g.toYaw - g.yaw) * (1 - Math.exp(-dt * 18));
  g.pitch += (g.toPitch - g.pitch) * (1 - Math.exp(-dt * 18));
  if (vrm.lookAt) { vrm.lookAt.yaw = g.yaw; vrm.lookAt.pitch = g.pitch; }

  placeProps(ch, vrm, dt);
  vrm.update(dt);
}

// ── Where the hands really go ──────────────────────────────────────────────
//
// For the things people do with their hands, the hands go to the real place
// (in the body's frame: +z forward, the right side at -x), like a person:
// typing on its own desk's keyboard, gaming with a hand on the mouse, a phone
// held in both hands under the chin, a mug at the waist and up to the lips, a
// book open in front, a box carried in both hands, a hand on the chin.
// Everything else follows the figure's pose (reach()).
const kbAt = V(), msAt = V(), chin = V();
const GRIP = new THREE.Vector3(-0.03, 0.035, 0.05); // where a mug sits from the hand holding it (its handle in the palm)
function inReach(ch, obj, out) { // a desk thing, in the body's frame, if it is within arm's length
  if (!obj) return null;
  obj.getWorldPosition(out);
  ch.body.worldToLocal(out);
  return out.z > 0 && out.z < 0.8 && Math.abs(out.x) < 0.9 ? out : null;
}
/** Seated: where a hand rests on its thigh (side: -1 right, +1 left). */
function onLap(m, ch, side) {
  const hp = bodyPos(bone(m.vrm, 'hips'), ch.body, V());
  const top = m.lap?.top ?? hp.y + 0.06;                            // (on a skirt, not in it)
  return { at: V().set(hp.x + 0.1 * side, Math.max(hp.y + 0.1, top + 0.045), hp.z + 0.24), pole: V(0.3 * side, -1, -0.4) };
}
function goals(m, ch, name, sit, L, t, desk) {
  const vrm = m.vrm;
  const sh = L.shoulder, arm = (m.len1 ?? 0.27) + (m.len2 ?? 0.25);
  switch (name) {
    case 'type': {
      const k = inReach(ch, desk?.kb, kbAt);
      if (!k) return {};
      // wrists just behind the home row, a little above the keys; small shifts as it types
      const y = k.y + 0.05, z = k.z - 0.06;
      const dr = 0.012 * Math.sin(t * 1.7), dl = 0.012 * Math.sin(t * 1.3 + 1);
      return { R: V().set(k.x - 0.11 + dr, y, z + dr), L: V().set(k.x + 0.11 + dl, y, z - dl), pull: 0.6 };
    }
    case 'game': {
      const k = inReach(ch, desk?.kb, kbAt), ms = inReach(ch, desk?.mouse, msAt);
      if (!k) return {};
      // left hand on the keys' left side (moving about), right hand on the mouse (flicking)
      const R = ms ? V().set(ms.x + 0.01 * Math.sin(t * 7.3), ms.y + 0.045, ms.z - 0.05 + 0.012 * Math.sin(t * 5.1)) : V().set(k.x - 0.15, k.y + 0.05, k.z - 0.06);
      return { R, L: V().set(k.x + 0.17, k.y + 0.05, k.z - 0.07), pull: 0.5 };
    }
    case 'phone':
    case 'lounge': {
      // held in both hands at the chest, a forearm's length out (seated at a desk: up
      // above its edge, a little nearer), eyes down on it
      const P = V().set(0, sh - 0.2 + 0.14 * sit + (m.lift ?? 0), Math.min(0.3, arm * 0.55) - 0.12 * sit + (m.push ?? 0));
      m.phoneAt = P;
      return { R: V().set(P.x - 0.085, P.y - 0.035, P.z - 0.02), L: V().set(P.x + 0.085, P.y - 0.035, P.z - 0.02), pull: 0.6 }; // (at its edges, not through it)
    }
    case 'read': {
      const B = V().set(0, sh - 0.27 + 0.08 * sit + (m.lift ?? 0), Math.min(0.32, arm * 0.6) - 0.1 * sit + (m.push ?? 0)); // (seated at a desk: above its edge)
      m.bookAt = B;
      return { R: V().set(B.x - 0.14, B.y - 0.02, B.z - 0.03), L: V().set(B.x + 0.14, B.y - 0.02, B.z - 0.03), pull: 0.8 };
    }
    case 'carry': {
      const B = V().set(0, L.hips + 0.14 + (m.lift ?? 0), 0.26 + (m.push ?? 0)); // (low enough to see over)
      m.boxAt = B;
      return { R: V().set(B.x - 0.21, B.y - 0.04, B.z), L: V().set(B.x + 0.21, B.y - 0.04, B.z), pull: 0.3 };
    }
    case 'sip': {
      // the mug in the left hand (the one the figure raises) at the waist, up to the lips for a sip
      const k = Math.min(1, Math.max(0, (ch.cup.position.y - 0.62) / 0.4));
      const S = m.shape;
      const lips = S ? ch.body.worldToLocal(S.head.localToWorld(chin.copy(S.mouth))) : bodyPos(bone(vrm, 'head'), ch.body, chin).add(V(0, -0.03, 0.09));
      const low = V().set(0.09, sh - 0.3, 0.29), high = V().set(lips.x, lips.y - 0.03, lips.z + 0.07);
      if (m.lap) low.y = Math.max(low.y, m.lap.top + 0.12);           // seated: the hand (and its fingers) above the lap, not in it // the mug's middle: its rim at the lips
      m.sipK = k;
      // on the way it swings out in front (round the chest, not through it)
      const at = low.lerp(high, ease(k));
      at.z += 0.07 * Math.sin(Math.PI * ease(k)) + (m.push ?? 0);
      at.y += (m.lift ?? 0) * (1 - ease(k));                        // (seated: held above the lap)
      return { L: at.sub(GRIP), pull: 0.6 };
    }
    case 'idle':
    case 'sit': {
      if (sit < 0.5) return {};
      // sitting with nothing to do: hands resting on the thighs (not hanging in the air, or through the seat)
      const r = onLap(m, ch, -1), l = onLap(m, ch, 1);
      return { R: r.at, L: l.at, pull: 0.8, poleR: r.pole, poleL: l.pole };
    }
    case 'think': {
      // chin resting on the knuckles (the wrist below and in front of the chin, measured
      // on this face); at a desk the other forearm rests on it, standing it hangs
      const S = m.shape;
      if (!S) return {};
      ch.body.worldToLocal(S.head.localToWorld(chin.copy(S.chin)));
      const k = inReach(ch, desk?.kb, kbAt);
      // (the left hand: the one the figure raises to its chin) and the right forearm across
      // the waist, its hand under the left elbow; at a desk the right forearm rests on it
      return {
        L: V().set(chin.x + 0.01, chin.y - 0.11, chin.z + 0.06),     // (the thumb stays off the jaw)
        R: k && sit > 0.5 ? V().set(k.x - 0.26, k.y + 0.03, k.z - 0.12) : V().set(0.06, L.shoulder - 0.34, S.bellyFront + 0.14),
        poleL: V(0.15, -1, 0.9),                                     // its elbow down in front of the chest, not out like a wing
        pull: 0.4,
      };
    }
  }
  return {};
}
/** The wrists: palms down on the keys, turned in to hold a phone or a book. */
const ROLL = { phone: 1.1, lounge: 1.1, read: 0.9, carry: 1.4, sip: 1.2, think: 0.9 };
function wrists(m, vrm, name, dt) {
  const want = ROLL[name] ?? 0;
  m.roll = (m.roll ?? 0) + (want - (m.roll ?? 0)) * (1 - Math.exp(-dt * 6));
  for (const side of ['left', 'right']) {
    const hand = bone(vrm, side + 'Hand');
    if (!hand) continue;
    const s = (side === 'right') === flip ? 1 : -1;
    hand.rotation.set(s * m.roll, 0, 0); // about the forearm: thumbs up, palms in
  }
}

// The props were placed for the little figures' short arms: move them to
// where this model's hands are.
const hl = V(), hr = V(), mid = V(), mouth = V(), off = V();
/** Move a flat prop along its own face until no finger is inside it: the fingers
 *  end up on its back (the screen/cover side, `face` = ±z, towards the eyes stays clear). */
const fp = V(), inv = new THREE.Matrix4();
const FINGER_BONES = ['Index', 'Middle', 'Ring', 'Little'].flatMap((f) => ['Proximal', 'Intermediate', 'Distal'].map((j) => f + j));
function fitBehind(ch, vrm, prop, hx, hy, hz, face) {
  let need = 0;
  for (let pass = 0; pass < 2; pass++) {
    prop.updateMatrixWorld(true);
    inv.copy(prop.matrixWorld).invert();
    need = 0;
    for (const side of ['left', 'right']) for (const n of FINGER_BONES) {
      const b = vrm.humanoid.getNormalizedBoneNode(side + n);
      if (!b) continue;
      b.getWorldPosition(fp).applyMatrix4(inv);
      if (Math.abs(fp.x) > hx + 0.012 || Math.abs(fp.y) > hy + 0.012) continue;
      // a finger must be at least its thickness behind the back face (the side away from `face`)
      const behind = -face * fp.z - (hz + 0.011);
      if (behind < 0) need = Math.max(need, -behind);
    }
    if (need < 0.001) break;
    prop.translateZ(face * need); // slide it towards the eyes, off the fingers
  }
}
/** The torso's measured levels where they are this frame (body frame; seated,
 *  only from the hips up: the legs have gone forward), and the lap. */
const lf = V(), lb = V();
function profile(m, ch, sit) {
  const S = m.shape;
  if (!S) { m.prof = []; return; }
  m.prof = S.levels.filter((l) => sit < 0.5 || !l.low).map((l) => {
    l.on.localToWorld(lf.copy(l.f)); ch.body.worldToLocal(lf);
    l.on.localToWorld(lb.copy(l.b)); ch.body.worldToLocal(lb);
    return { y: (lf.y + lb.y) / 2, f: lf.z, b: lb.z, w: l.w };
  });
  // seated: the thighs (and a skirt) go forward from the hips; the lap's top
  const th = bodyPos(bone(m.vrm, 'leftUpperLeg'), ch.body, lf);
  m.lap = sit > 0.5 ? { top: th.y + S.thigh, z0: th.z - 0.05, z1: th.z + 0.45 } : null;
}
function level(lv, y) { // the torso at height y (interpolated), or null above or below it
  if (lv.length < 2 || y < lv[0].y - 0.03 || y > lv[lv.length - 1].y + 0.03) return null;
  let i = 0;
  while (i < lv.length - 2 && y > lv[i + 1].y) i++;
  const a = lv[i], c = lv[i + 1], k = Math.min(1, Math.max(0, (y - a.y) / (c.y - a.y)));
  return { f: a.f + (c.f - a.f) * k, b: a.b + (c.b - a.b) * k, w: a.w + (c.w - a.w) * k };
}
/** How far a point (body frame) is inside the torso's front or the face (with a
 *  little room): how far it has to come forward; and into the lap: how far up. */
const need2 = { z: 0, y: 0 };
function propIn(m, ch, p) {
  const S = m.shape;
  need2.z = need2.y = 0;
  if (!S) return need2;
  const l = level(m.prof, p.y);
  if (l && Math.abs(p.x) < l.w && p.z > l.b) need2.z = Math.max(0, l.f + 0.012 - p.z);
  S.head.localToWorld(fC.copy(S.faceC)); ch.body.worldToLocal(fC);
  const df = p.distanceTo(fC) - (S.faceR + 0.01);
  if (df < 0) need2.z = Math.max(need2.z, -df);
  const lap = m.lap;
  if (lap && p.z > lap.z0 && p.z < lap.z1 && Math.abs(p.x) < 0.22 && p.y < lap.top + 0.01) need2.y = lap.top + 0.01 - p.y;
  return need2;
}
const box = new THREE.Box3(), cn = V();
/** Bring a held thing forward (body +z) until no corner of it is in the body or
 *  the face, and up off the lap; returns how far it had to come ({z, y}). */
function keepOut(m, ch, obj) {
  obj.updateMatrixWorld(true);
  let need = 0, up = 0;
  obj.traverse((x) => {
    if (!x.isMesh) return;
    if (!x.geometry.boundingBox) x.geometry.computeBoundingBox();
    box.copy(x.geometry.boundingBox);
    for (let i = 0; i < 27; i++) {
      cn.set(box.min.x + (box.max.x - box.min.x) * (i % 3) / 2, box.min.y + (box.max.y - box.min.y) * ((i / 3 | 0) % 3) / 2, box.min.z + (box.max.z - box.min.z) * (i / 9 | 0) / 2);
      x.localToWorld(cn); ch.body.worldToLocal(cn);
      const n = propIn(m, ch, cn);
      need = Math.max(need, n.z); up = Math.max(up, n.y);
    }
  });
  if (need > 0) obj.position.z += need;                           // (the props hang straight off the body)
  if (up > 0) obj.position.y += up;
  return { z: need, y: up };
}
function placeProps(ch, vrm, dt) {
  const any = ch.phone.visible || ch.book.visible || ch.parcel.visible || ch.envelope.visible || ch.cup.visible;
  const m = ch.vrm;
  // what's held comes out in front (m.push) or up off the lap (m.lift), and the hands with it (goals())
  if (!any) { m.push = Math.max(0, (m.push ?? 0) - dt * 0.1); m.lift = Math.max(0, (m.lift ?? 0) - dt * 0.1); return; }
  ch.body.updateMatrixWorld(true);
  const h = vrm.humanoid;
  h.getNormalizedBoneNode('leftHand').getWorldPosition(hl);
  h.getNormalizedBoneNode('rightHand').getWorldPosition(hr);
  ch.body.worldToLocal(hl);
  ch.body.worldToLocal(hr);
  mid.copy(hl).add(hr).multiplyScalar(0.5);
  // between the two hands, facing the eyes, then moved (along its face) so that
  // every finger is behind it: held, not stuck through
  const need = { z: 0, y: 0 };
  const out = (n) => { need.z = Math.max(need.z, n.z); need.y = Math.max(need.y, n.y); };
  if (ch.phone.visible) { ch.phone.position.copy(mid).add(off.set(0, 0.03, 0.02)); ch.phone.rotation.set(0.9, 0, 0); fitBehind(ch, vrm, ch.phone, 0.065, 0.11, 0.0125, -1); out(keepOut(m, ch, ch.phone)); }
  if (ch.book.visible) { ch.book.position.copy(mid).add(off.set(0, 0.05, 0.03)); ch.book.rotation.set(0.55, 0, 0); fitBehind(ch, vrm, ch.book, 0.17, 0.13, 0.03, -1); out(keepOut(m, ch, ch.book)); } // (its cover towards the eyes)
  if (ch.parcel.visible) { ch.parcel.position.copy(mid).add(off.set(0, 0.06, 0)); out(keepOut(m, ch, ch.parcel)); }
  if (ch.envelope.visible) ch.envelope.position.copy(hl).add(off.set(0, 0.03, 0.05));
  if (ch.cup.visible) {
    // in the left hand's grip (the handle towards the palm), tipped to the lips as it rises
    const k = ch.vrm.sipK ?? 0;
    const upsideDown = ch.cup.rotation.x > 1.5; // (on the back of the floor the office pours it upwards)
    ch.cup.position.copy(hl).add(GRIP);
    ch.cup.rotation.set(-0.9 * ease(Math.max(0, (k - 0.6) / 0.4)) + (upsideDown ? Math.PI : 0), Math.PI / 2, 0);
    if (k < 0.85) out(keepOut(m, ch, ch.cup)); // (at the lips it's meant to touch)
  }
  // steadily: the hands catch up with it over a moment, and it eases back in when there's room
  const ease1 = (v, n) => Math.min(0.2, Math.max(0, (v ?? 0) + (n > 0.002 ? n * Math.min(1, dt * 8) : -dt * 0.04)));
  m.push = ease1(m.push, need.z);
  m.lift = ease1(m.lift, need.y);
}
