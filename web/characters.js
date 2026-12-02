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

/** pixiv's VRoid sample avatars: A, B, K, M (VRoid Studio presets, free to
 *  use commercially, may be redistributed, no credit needed) and Sendagaya
 *  Shino (CC0). */
export const VRM_MODELS = ['AvatarSample_A', 'Sendagaya_Shino', 'AvatarSample_B', 'AvatarSample_K', 'AvatarSample_M'];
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
export function dressUp(ch, { shirt, sub = false } = {}) {
  let name = sub ? byShirt.get(shirt) : null;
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

const V = () => new THREE.Vector3();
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
  ch.sync = (dt, name, sit) => sync(ch, dt, name, sit);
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
function reach(m, dt, ch, side, pivot, L) {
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
  // smoothed: the figures' quick jiggles (typing) would shake a whole long arm
  const key = side === 'right' ? 'handR' : 'handL';
  if (!m[key]) m[key] = want.clone();
  m[key].lerp(want, 1 - Math.exp(-dt * 8));
  // two bones: shoulder → elbow → hand
  bodyPos(upper, ch.body, pS); bodyPos(lower, ch.body, pE); bodyPos(hand, ch.body, pH);
  const l1 = (m.len1 ??= pS.distanceTo(pE)), l2 = (m.len2 ??= pE.distanceTo(pH));
  dST.subVectors(m[key], pS);
  const d = Math.min(Math.max(dST.length(), Math.abs(l1 - l2) + 0.02), (l1 + l2) * 0.985);
  dST.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  pole.set(out * 0.6, -1, -0.2);                                   // elbows go down, out, a little back
  pole.addScaledVector(dST, -pole.dot(dST)).normalize();
  const elbow = V().copy(pS).addScaledVector(dST, a).addScaledVector(pole, h);
  const handAt = V().copy(pS).addScaledVector(dST, d);
  return { up: elbow.clone().sub(pS).normalize(), fore: handAt.sub(elbow).normalize() };
}

// Fingers: a relaxed curl, not a flat cardboard hand; typing taps them.
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];
function hands(vrm, name, t) {
  const typing = name === 'type' || name === 'game';
  const holding = name === 'phone' || name === 'lounge' || name === 'read' || name === 'carry' || name === 'sip';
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

const HAPPY = new Set(['cheer', 'wave', 'chat']);
const ANGRY = new Set(['steaming', 'strike']);
// The figures bob up and down as a whole in most poses (fine for a round
// little figure, odd for a person): the model stays on its feet, except
// where a bounce means something (a cheer, stomping, a stretch, falling over).
const BOUNCY = new Set(['cheer', 'steaming', 'stretch', 'strike']);
const STEP = 0.74;                 // metres per step, for a person this tall
const fw = V(), moved = V();
function sync(ch, dt, name, sit) {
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
  const dirSign = moved.dot(fw) >= 0 ? 1 : -1;                     // (a moonwalk on the back of the floor)
  const sp = dt > 0 ? Math.min(6, dist / dt) : 0;
  m.speed += (sp - m.speed) * (1 - Math.exp(-dt * 8));
  const walking = (name === 'walk' || name === 'run') && m.speed > 0.15;
  m.walk += ((walking ? 1 : 0) - m.walk) * (1 - Math.exp(-dt * (walking ? 6 : 4)));
  m.phase += (dist / (STEP * ch.root.scale.x)) * Math.PI * dirSign;
  const W = ease(Math.min(1, m.walk)), run = name === 'run' ? 1 : 0;
  const ph = m.phase;

  // ── Height: on the chair, no bouncing, a gentle rise and fall walking ──
  const bob = BOUNCY.has(name) ? 0 : ch.body.position.y - SIT_LIFT * sit; // what the figure bobs: cancel it
  const walkBob = (0.02 + 0.03 * run) * Math.cos(2 * ph) * W;
  m.holder.position.y = sit * (SEAT_HIPS - SIT_LIFT - m.hipY) - bob + walkBob;
  m.shades.visible = ch.shades.visible;

  // ── Hips and back: twist with the stride, lean into a run, breathe ──
  const breathe = Math.sin(t * 1.7);
  const lean = (0.04 + 0.14 * run) * W;
  bone(vrm, 'hips').rotation.set(-FWD() * lean * 0.5, 0.11 * Math.sin(ph) * W, 0.03 * Math.sin(t * 0.35) * (1 - W) * (1 - sit));
  bone(vrm, 'spine').rotation.set(-FWD() * lean * 0.5, 0, 0);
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
  for (const [side, pivot, off] of [['right', ch.armL, 0], ['left', ch.armR, Math.PI]]) {
    const r = reach(m, dt, ch, side, pivot, L);
    if (W > 0.01) {
      // swinging against the legs; a runner's arms bend at the elbow and pump
      const swing = -(0.3 + 0.3 * run) * Math.sin(ph + off);
      const out = side === 'right' ? -1 : 1;
      const wUp = swingDir(swing, out * 0.2, V()), wFore = swingDir(swing + 0.25 + 1.2 * run, out * 0.12, V());
      setArm(vrm, side, r.up.lerp(wUp, W).normalize(), r.fore.lerp(wFore, W).normalize());
    } else setArm(vrm, side, r.up, r.fore);
  }
  hands(vrm, name, t);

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

  placeProps(ch, vrm);
  vrm.update(dt);
}

// The props were placed for the little figures' short arms: move them to
// where this model's hands are.
const hl = V(), hr = V(), mid = V(), mouth = V(), off = V();
function placeProps(ch, vrm) {
  const any = ch.phone.visible || ch.book.visible || ch.parcel.visible || ch.envelope.visible || ch.cup.visible;
  if (!any) return;
  ch.body.updateMatrixWorld(true);
  const h = vrm.humanoid;
  h.getNormalizedBoneNode('leftHand').getWorldPosition(hl);
  h.getNormalizedBoneNode('rightHand').getWorldPosition(hr);
  ch.body.worldToLocal(hl);
  ch.body.worldToLocal(hr);
  mid.copy(hl).add(hr).multiplyScalar(0.5);
  if (ch.phone.visible) ch.phone.position.copy(mid).add(off.set(0, 0.04, 0.05));
  if (ch.book.visible) ch.book.position.copy(mid).add(off.set(0, 0.06, 0.06));
  if (ch.parcel.visible) ch.parcel.position.copy(mid).add(off.set(0, 0.05, 0.14));
  if (ch.envelope.visible) ch.envelope.position.copy(hl).add(off.set(0, 0.03, 0.05));
  if (ch.cup.visible) {
    // The office moves the cup from the hand (y 0.62) up to the mouth (y 1.02).
    const k = Math.min(1, Math.max(0, (ch.cup.position.y - 0.62) / 0.4));
    h.getNormalizedBoneNode('head').getWorldPosition(mouth);
    ch.body.worldToLocal(mouth);
    mouth.y -= 0.02; mouth.z += 0.1;
    ch.cup.position.copy(hl).add(off.set(0, 0.06, 0.03)).lerp(mouth, k);
  }
}
