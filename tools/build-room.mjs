// Package the reviewed GitHub room service in a standalone Vercel function.
// The web root is site/, so its imports must stay within that directory.
import { readFileSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const read = (relative) => readFileSync(new URL(relative, import.meta.url), 'utf8');
const server = read('./city-life-server.mjs');
const adapter = read('../api/room.mjs');
const start = server.indexOf('\nif (process.argv[1]');
const include = "import { createCityServer } from '../tools/city-life-server.mjs';";
assert(start > 0 && adapter.includes(include), 'Review room source layout before packaging');
const result = server.slice(0, start) + adapter.replace(include + '\n', '');
if (process.argv.includes('--check')) {
  assert.equal(read('../site/api/room.mjs') === result, true, 'Run node tools/build-room.mjs to refresh the room function');
} else {
  writeFileSync(new URL('../site/api/room.mjs', import.meta.url), result);
}
