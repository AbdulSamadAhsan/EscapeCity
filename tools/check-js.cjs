/**
 * Check the browser-only JavaScript files without executing their DOM code in Node.
 */
const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');

const folder = join(__dirname, '..', 'web');
const files = readdirSync(folder).filter((file) => file.endsWith('.js'));

for (const file of files) {
  execFileSync(process.execPath, ['--check', join(folder, file)], { stdio: 'pipe' });
}
console.log('PASS JavaScript syntax for ' + files.length + ' browser modules');
