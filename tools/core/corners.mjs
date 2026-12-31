// The reader of what a shader does with its corners (src/core/scene/corners.ts): three's own shaders are read as leaving them, and every way of moving them is caught unless its line says how far.
//   node tools/core/corners.mjs
import { ShaderChunk, ShaderLib } from 'three';
import { read } from '../../src/core/scene/corners.ts';
const full = (s) => { for (let was = ''; was !== s;) { was = s; s = s.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (_, k) => ShaderChunk[k]); } return s; };
let bad = 0; const say = (what, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) { bad++; console.log(`FAIL ${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`); } };
for (const k of ['basic', 'standard', 'physical', 'lambert', 'phong', 'toon', 'matcap', 'shadow', 'normal']) say(`three's ${k}`, read(full(ShaderLib[k].vertexShader)), { room: 0 });
const V = full(ShaderLib.standard.vertexShader), at = (extra) => V.replace('vec3 transformed = vec3( position );', `vec3 transformed = vec3( position );\n${extra}`), end = (extra) => V.replace('gl_Position = projectionMatrix * mvPosition;', `gl_Position = projectionMatrix * mvPosition;\n${extra}`);
for (const l of ['transformed.y += 2.0;', 'transformed = turn(transformed);', 'transformed.xz *= k;', 'transformed+=wind;', 'if (a > 0.5) transformed = b;', 'transformed.x -= 1.0; // core: said nowhere', 'transformed = vec3(0.0, uUp, 0.0);']) say(l, read(at(l)), null);
for (const l of ['gl_Position = vec4(at, 1.0);', 'gl_Position.xy += off;', 'mvPosition.xyz += side;', 'mvPosition = viewMatrix * vec4(p, 1.0);\ngl_Position = projectionMatrix * mvPosition;']) say(l, read(end(l)), null);
say('its own begin', read(V.replace('vec3 transformed = vec3( position );', 'vec3 transformed = gP;')), null);
say('said', read(at('transformed.y += k; /* core: room 2 */')), { room: 2 });
say('said twice', read(at('transformed.y += k; /* core: room 2 */\ntransformed = bRot * transformed; /* core: room 1.5 */')), { room: 3.5 });
say('one said, one not', read(at('transformed.y += k; /* core: room 2 */\ntransformed.x += j;')), null);
say('corners in attributes', read(V.replace('vec3 transformed = vec3( position );', 'vec3 transformed = position.x < 0.5 ? aA : aB; /* core: corners aA aB aC aD */')), { room: 0, of: ['aA', 'aB', 'aC', 'aD'] });
for (const l of ['if (gone) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);', 'if (trGone) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);', 'if (w > 7.5) { mvPosition.xyz *= 0.9995; gl_Position = projectionMatrix * mvPosition; }', 'gl_Position.z += 0.001 * gl_Position.w;']) say(l, read(end(l)), { room: 0 });
console.log(bad ? `FAIL: ${bad}` : 'ok: three\'s own shaders are read as leaving their corners, what moves them is caught, what is said is believed'); process.exit(bad ? 1 : 0);
