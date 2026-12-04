// fix_vrma_bones.mjs — repair the humanoid bone map inside the CMU .vrma clips.
//
// Usage (from tools/vrma-viewer/):  node fix_vrma_bones.mjs [srcDir] [--out vrma] [--check]
//   srcDir defaults to ./vrma (fixes in place). --check only reports, writes nothing.
//
// The old batch conversion wrote a broken VRMC_vrm_animation.humanoid map:
//   • every clip: "head" points at an empty ENDSITE node, so the real Head track is
//     ignored and the head never moves;
//   • 408 clips: the right-arm chain is shifted one joint up (rightUpperArm → the
//     RightShoulder node, rightLowerArm → RightArm, rightHand → RightForeArm…), so
//     the right arm is driven by the wrong joints and looks stuck/odd.
// The joint NAMES in every file are the standard CMU BVH ones, so this rebuilds the
// map from names (neck = Neck, head = Head). CMU's extra mid-neck joint (Neck1) is left
// out: its rotation carries a large per-subject offset (~35–50° on some subjects) that the
// original conversion never normalized, so including it bent heads unnaturally far.
// Neck × Head alone gives a natural 8–15° typical head-on-chest angle.
// Only the JSON map changes; nothing else in the file. (An earlier version of this script
// folded Neck1 into neck; clips it touched are restored by undoing that multiply.)
// (A rest-pose correction for CMU's splayed legs was tried and dropped: the VRM loader
// already retargets against the clip's own rest pose, so correcting it again doubled it.)

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'fs';
import { join, dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const outI = argv.indexOf('--out');
const SRC = argv.find((a, i) => !a.startsWith('--') && i !== outI + 1) || join(HERE, 'vrma');
const OUT = outI >= 0 ? resolve(HERE, argv[outI + 1]) : SRC;
const CHECK = argv.includes('--check');

// CMU joint name → VRM humanoid bone. Two spine layouts exist in the library:
// Spine/Spine1/Spine2 (2,404 clips) and LowerBack/Spine/Spine1 (144 clips).
const COMMON = {
  Hips: 'hips', Neck: 'neck', Head: 'head',
  LeftUpLeg: 'leftUpperLeg', LeftLeg: 'leftLowerLeg', LeftFoot: 'leftFoot', LeftToeBase: 'leftToes',
  RightUpLeg: 'rightUpperLeg', RightLeg: 'rightLowerLeg', RightFoot: 'rightFoot', RightToeBase: 'rightToes',
  LeftShoulder: 'leftShoulder', LeftArm: 'leftUpperArm', LeftForeArm: 'leftLowerArm', LeftHand: 'leftHand',
  RightShoulder: 'rightShoulder', RightArm: 'rightUpperArm', RightForeArm: 'rightLowerArm', RightHand: 'rightHand',
  LThumb: 'leftThumbMetacarpal', LeftFingerBase: 'leftIndexProximal', LeftHandIndex1: 'leftIndexIntermediate',
  RThumb: 'rightThumbMetacarpal', RightFingerBase: 'rightIndexProximal', RightHandIndex1: 'rightIndexIntermediate',
};
const SPINE_A = { Spine: 'spine', Spine1: 'chest', Spine2: 'upperChest' };
const SPINE_B = { LowerBack: 'spine', Spine: 'chest', Spine1: 'upperChest' };

function parse(buf) {
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binHeader = 20 + jsonLen;
  return { json, binChunk: buf.subarray(binHeader) }; // includes BIN chunk header
}
function build(json, binChunk) {
  let js = Buffer.from(JSON.stringify(json), 'utf8');
  const pad = (4 - (js.length % 4)) % 4;
  js = Buffer.concat([js, Buffer.alloc(pad, 0x20)]);
  const header = Buffer.alloc(20);
  header.write('glTF', 0); header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + js.length + binChunk.length, 8);
  header.writeUInt32LE(js.length, 12); header.write('JSON', 16);
  return Buffer.concat([header, js, binChunk]);
}

// Hamilton product a*b on float arrays (x,y,z,w).
function qmul(ax, ay, az, aw, bx, by, bz, bw) {
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
          aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}

function unfoldNeck1(json, binChunk, write) {
  const anim = json.animations[0];
  const idx = (n) => json.nodes.findIndex((x) => x.name === n);
  const rotCh = (n) => anim.channels.find((c) => c.target.path === 'rotation' && c.target.node === idx(n));
  const cN = rotCh('Neck'), cN1 = rotCh('Neck1');
  if (!cN || !cN1) return;
  const aN = json.accessors[anim.samplers[cN.sampler].output], aN1 = json.accessors[anim.samplers[cN1.sampler].output];
  const off = (acc) => 8 + (json.bufferViews[acc.bufferView].byteOffset || 0) + (acc.byteOffset || 0); // +8 = BIN chunk header
  const oN = off(aN), oN1 = off(aN1);
  for (let i = 0; i < aN.count; i++) {
    const a = [0, 1, 2, 3].map((k) => binChunk.readFloatLE(oN + (i * 4 + k) * 4));
    const b = [0, 1, 2, 3].map((k) => binChunk.readFloatLE(oN1 + (i * 4 + k) * 4));
    const q = qmul(...a, -b[0], -b[1], -b[2], b[3]);
    if (write) q.forEach((v, k) => binChunk.writeFloatLE(v, oN + (i * 4 + k) * 4));
  }
}

const files = readdirSync(SRC).filter((f) => f.endsWith('.vrma')).sort();
if (!CHECK) mkdirSync(OUT, { recursive: true });
let changed = 0, rightArm = 0, unfolded = 0, already = 0;
for (const f of files) {
  const buf = readFileSync(join(SRC, f));
  const { json, binChunk } = parse(buf);
  const ext = json.extensions?.VRMC_vrm_animation;
  if (!ext) continue;
  if (ext.extras?.boneMapFixed) {
    if (ext.extras.neck1FoldedIntoNeck) { // undo the earlier Neck × Neck1 fold: Neck = stored × Neck1⁻¹
      unfoldNeck1(json, binChunk, !CHECK);
      delete ext.extras.neck1FoldedIntoNeck;
      unfolded++; changed++;
      if (!CHECK) writeFileSync(join(OUT, f), build(json, binChunk));
    } else { already++; if (!CHECK && OUT !== SRC) writeFileSync(join(OUT, f), buf); }
    continue;
  }
  const byName = new Map(json.nodes.map((n, i) => [n.name, i]));
  const table = { ...COMMON, ...(byName.has('LowerBack') ? SPINE_B : SPINE_A) };
  const humanBones = {};
  for (const [name, bone] of Object.entries(table)) if (byName.has(name)) humanBones[bone] = { node: byName.get(name) };

  const old = ext.humanoid.humanBones;
  if (old.rightUpperArm?.node !== humanBones.rightUpperArm?.node) rightArm++;

  ext.humanoid.humanBones = humanBones;
  ext.extras = { ...(ext.extras || {}), boneMapFixed: true };
  changed++;
  if (!CHECK) writeFileSync(join(OUT, f), build(json, binChunk));
}
console.log(`${CHECK ? '[check] would fix' : 'Fixed'} ${changed} clips (${rightArm} had the shifted right arm; Neck1 fold undone in ${unfolded}).` +
  (already ? ` ${already} were already fixed.` : ''));
