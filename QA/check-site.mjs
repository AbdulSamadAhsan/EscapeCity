// Check the import against the recorded Vercel source IDs, independent of Git's blob IDs.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const original = JSON.parse(readFileSync(new URL('./site-2.4.27.json', import.meta.url)));
const files = readdirSync(site, { recursive: true })
  .filter((name) => {
    const stat = lstatSync(join(site, name));
    assert(!stat.isSymbolicLink(), 'Unexpected symlink in site');
    return stat.isFile();
  })
  .map((name) => name.split(sep).join('/'))
  .sort();
assert.equal(files.length, 200);
assert.deepEqual(
  files.filter((name) => name !== 'highway-realism.js'),
  Object.keys(original).sort(),
  'Review missing or additional deployment paths',
);
assert.equal(files.filter((name) => name.endsWith('.apk')).length, 30);
assert.equal(files.filter((name) => name.endsWith('.zip')).length, 8);
let matches = 0;
for (const name of files) {
  const digest = createHash('sha1')
    .update(readFileSync(join(site, name)))
    .digest('hex');
  // build-room.mjs --check verifies the regenerated function against both GitHub sources.
  if (!['api/room.mjs', 'index.html', 'highway-realism.js'].includes(name))
    assert.equal(digest, original[name], 'Source differs from the release baseline: ' + name);
  if (digest === original[name]) matches++;
}
console.log(
  'Verified',
  files.length,
  'paths,',
  matches,
  'release files unchanged; 30 APKs and 8 ZIPs preserved',
);
