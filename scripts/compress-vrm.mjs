#!/usr/bin/env node
// Shrinks VRM models for the office: textures scaled down (opaque ones to
// JPEG, the rest to palette PNG), and the normals of the facial-expression
// morph targets dropped (positions are kept, so every expression still works;
// the toon shading doesn't need the normals). Everything VRM-specific (the
// humanoid, expressions, spring bones, MToon materials) is left untouched.
//
// A development tool, not shipped. It needs the sharp image library:
//   npm i --prefix /tmp/vrm-tool sharp
//   NODE_PATH=/tmp/vrm-tool/node_modules node scripts/compress-vrm.mjs --max 1024 --out web/models in/*.vrm
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const args = process.argv.slice(2);
const opt = { max: 1024, out: '.', quality: 82, files: [] };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--max') opt.max = Number(args[++i]);
  else if (args[i] === '--out') opt.out = args[++i];
  else if (args[i] === '--quality') opt.quality = Number(args[++i]);
  else opt.files.push(args[i]);
}
mkdirSync(opt.out, { recursive: true });

function readGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB/VRM file');
  let off = 12, json = null, bin = null;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    const chunk = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8'));
    else if (type === 0x004e4942) bin = chunk;
    off += 8 + len;
  }
  return { json, bin };
}
function writeGlb(json, bin) {
  const pad = (b, fill) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4), fill)]) : b);
  const j = pad(Buffer.from(JSON.stringify(json), 'utf8'), 0x20);
  const b = pad(bin, 0);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
  const ch = (len, type) => { const c = Buffer.alloc(8); c.writeUInt32LE(len, 0); c.writeUInt32LE(type, 4); return c; };
  return Buffer.concat([head, ch(j.length, 0x4e4f534a), j, ch(b.length, 0x004e4942), b]);
}

async function shrink(file) {
  const src = readFileSync(file);
  const { json, bin } = readGlb(src);
  const views = json.bufferViews;
  const viewBytes = (i) => bin.subarray(views[i].byteOffset ?? 0, (views[i].byteOffset ?? 0) + views[i].byteLength);
  const replaced = new Map(); // bufferView index → new bytes

  // 1. Textures
  for (const img of json.images ?? []) {
    if (img.bufferView == null) continue;
    const s = sharp(viewBytes(img.bufferView));
    const meta = await s.metadata();
    const { isOpaque } = await sharp(viewBytes(img.bufferView)).stats();
    let p = sharp(viewBytes(img.bufferView));
    if (Math.max(meta.width, meta.height) > opt.max) p = p.resize({ width: opt.max, height: opt.max, fit: 'inside' });
    let out;
    if (isOpaque) { out = await p.jpeg({ quality: opt.quality, mozjpeg: true }).toBuffer(); img.mimeType = 'image/jpeg'; }
    else { out = await p.png({ palette: true, quality: 95, compressionLevel: 9, effort: 10 }).toBuffer(); img.mimeType = 'image/png'; }
    replaced.set(img.bufferView, out);
  }

  // 2. Morph-target normals and tangents: not needed by the toon shading
  for (const mesh of json.meshes ?? []) for (const prim of mesh.primitives) for (const t of prim.targets ?? []) { delete t.NORMAL; delete t.TANGENT; }

  // 3. Which accessors and views are still used; repack the binary
  const usedAcc = new Set();
  for (const mesh of json.meshes ?? []) for (const prim of mesh.primitives) {
    Object.values(prim.attributes).forEach((a) => usedAcc.add(a));
    if (prim.indices != null) usedAcc.add(prim.indices);
    for (const t of prim.targets ?? []) Object.values(t).forEach((a) => usedAcc.add(a));
  }
  for (const skin of json.skins ?? []) if (skin.inverseBindMatrices != null) usedAcc.add(skin.inverseBindMatrices);
  for (const anim of json.animations ?? []) for (const s of anim.samplers) { usedAcc.add(s.input); usedAcc.add(s.output); }
  const usedView = new Set((json.images ?? []).filter((i) => i.bufferView != null).map((i) => i.bufferView));
  json.accessors.forEach((a, i) => {
    if (!usedAcc.has(i)) { delete a.bufferView; delete a.byteOffset; return; } // (still valid glTF: reads as zeros)
    if (a.bufferView != null) usedView.add(a.bufferView);
    if (a.sparse) { usedView.add(a.sparse.indices.bufferView); usedView.add(a.sparse.values.bufferView); }
  });
  const remap = new Map(), newViews = [], parts = [];
  let len = 0;
  views.forEach((v, i) => {
    if (!usedView.has(i)) return;
    const bytes = replaced.get(i) ?? viewBytes(i);
    const pad = (4 - (len % 4)) % 4;
    if (pad) { parts.push(Buffer.alloc(pad)); len += pad; }
    remap.set(i, newViews.length);
    newViews.push({ ...v, buffer: 0, byteOffset: len, byteLength: bytes.length });
    parts.push(bytes); len += bytes.length;
  });
  json.bufferViews = newViews;
  for (const img of json.images ?? []) if (img.bufferView != null) img.bufferView = remap.get(img.bufferView);
  for (const a of json.accessors) {
    if (a.bufferView != null) a.bufferView = remap.get(a.bufferView);
    if (a.sparse) { a.sparse.indices.bufferView = remap.get(a.sparse.indices.bufferView); a.sparse.values.bufferView = remap.get(a.sparse.values.bufferView); }
  }
  json.buffers = [{ byteLength: len }];
  const out = writeGlb(json, Buffer.concat(parts, len));
  const dest = join(opt.out, basename(file));
  writeFileSync(dest, out);
  console.log(`${basename(file)}: ${(src.length / 1e6).toFixed(1)} MB → ${(out.length / 1e6).toFixed(1)} MB`);
}

for (const f of opt.files) await shrink(f);
