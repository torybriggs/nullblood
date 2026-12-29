// Writes engine/box2d/planck_data_tests.blood: one number for all values of the test scenes in planck, at each 20 steps.
//   node bench/box2d/planck.mjs            writes the file
//   node bench/box2d/planck.mjs bike 137   prints all values of a scene after a step
// First: npm install --prefix .build/planck --no-save planck@1.5.1. PLANCK is the path of another copy of dist/planck.mjs.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as trig from './trig.mjs';
import { scenes } from './scenes.mjs';

if (!process.env.REAL_TRIG) Object.assign(Math, { sin: trig.sin, cos: trig.cos, atan2: trig.atan2 });
const path = resolve(process.env.PLANCK ?? '.build/planck/node_modules/planck/dist/planck.mjs');
const all = scenes(await import(path));

/** All values of the step, in the order of `Lab.values` in planck_tests.blood. */
function values(l) {
  const out = [l.bodies.length];
  for (const b of l.bodies) {
    const p = b.getPosition(), c = b.getWorldCenter(), u = b.getLinearVelocity();
    out.push(p.x, p.y, b.getAngle(), c.x, c.y, u.x, u.y, b.getAngularVelocity(), b.isAwake() ? 1 : 0);
  }
  for (const j of l.joints) out.push(j.getJointSpeed(), j.getJointTranslation ? j.getJointTranslation() : j.getJointAngle());
  out.push(l.events.length, ...l.events, l.rays.length, ...l.rays, l.walk.length, ...l.walk);
  l.events = []; l.rays = []; l.walk = [];
  return out;
}
const mix = (h, x) => BigInt.asUintN(64, (h ^ trig.bits(x + 0)) * 1099511628211n);

const [only, at] = process.argv.slice(2);
if (only) {
  const l = all[only].make();
  for (let i = 0; i <= at; i++) {
    l.tick(i);
    const row = values(l);
    if (i === Number(at)) for (const x of row) console.log(x);
  }
} else {
  let text = '// Written by bench/box2d/planck.mjs. Do not edit.\nnamespace nullblood.box2d\n';
  for (const [name, scene] of Object.entries(all)) {
    const l = scene.make(), marks = [];
    let h = 14695981039346656037n;
    for (let i = 0; i < scene.steps; i++) {
      l.tick(i);
      for (const x of values(l)) h = mix(h, x);
      if (i % 20 === 19) marks.push('0x' + h.toString(16).padStart(16, '0'));
    }
    text += `\npriv const ${name.toUpperCase()}: [u64; ${marks.length}] = [\n`;
    for (let i = 0; i < marks.length; i += 6) text += '    ' + marks.slice(i, i + 6).join(', ') + ',\n';
    text += ']\n';
  }
  writeFileSync(new URL('../../engine/box2d/planck_data_tests.blood', import.meta.url), text);
}
