// Check that comments and formatting changed no JavaScript programs.
// Requires "acorn" from npm install; run before committing source edits.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const acorn = require('acorn');

const root = path.join(__dirname, '..');
const modules = fs.readdirSync(path.join(root, 'web')).filter((f) => f.endsWith('.js'));

function astWithoutFormatting(code) {
  const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
  return JSON.stringify(ast, (key, value) =>
    ['start', 'end', 'loc', 'range', 'raw'].includes(key) ? undefined : value,
  );
}

for (const file of modules) {
  const current = fs.readFileSync(path.join(root, 'web', file), 'utf8');
  const original = execFileSync('git', ['show', 'HEAD:web/' + file], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(astWithoutFormatting(current), astWithoutFormatting(original),
    'A behavior-affecting JavaScript change was found in ' + file);
}
console.log('PASS unchanged program structure in ' + modules.length + ' modules');
