/**
 * A tiny local HTTP server for Escape City Drift.
 *
 * Usage:
 *   node tools/dev-server.mjs
 *
 * Browser scripts and images load more reliably from http://localhost
 * than when index.html uses file://.
 * Uses only built-in Node.js modules; no npm install is required.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const hosted = !process.argv.includes('--legacy');
const webRoot = resolve(projectRoot, hosted ? 'site' : 'web');
// Separate local origins prevent writes to the earlier version's local profile.
const port = Number(process.env.PORT || (hosted ? 8042 : 8000));
const host = '127.0.0.1';

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.apk': 'application/vnd.android.package-archive',
  '.zip': 'application/zip',
};

const server = createServer(async (request, response) => {
  // Only the optional private-room endpoint uses a server. Other routes stay static.
  if ((request.url === '/_city/v1' && request.method === 'POST') || (hosted && request.url === '/api/room')) {
    const { default: room } = hosted ? await import('../site/api/room.mjs') : await import('../api/room.mjs');
    return room(request, response);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' });
    response.end('Method not allowed');
    return;
  }

  try {
    // Ignore query strings (?v=...), which bust browser caches.
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const requestedFile = pathname === '/' ? '/index.html' : pathname;
    const filePath = resolve(webRoot, '.' + requestedFile);

    // Never serve anything outside the game's web folder.
    if (!filePath.startsWith(webRoot + sep)) {
      response.writeHead(403);
      response.end('Forbidden');
      return;
    }

    if (hosted && (filePath.startsWith(resolve(webRoot, 'api') + sep) || filePath === resolve(webRoot, 'vercel.json'))) {
      response.writeHead(404);
      response.end('Not found');
      return;
    }
    let bytes = await readFile(filePath);
    if (hosted && ['index.html', 'crazygames.html'].includes(requestedFile.slice(1))) {
      // The hosted originals stay untouched. Use the identical copies in this checkout
      // for local play and skip the deployment-only feedback widget.
      const localHtml = bytes.toString('utf8')
        .replace(/src="https:\/\/oorkgpe7vvrbkp97\.public\.blob\.vercel-storage\.com\/escape-city-drift\/source\/v2\.4\.26\/(holdings-pack-pump-2426|fuel-experience)\.js"/g, 'src="city-life/$1.js"')
        .replace(/<script [^>]*src="https:\/\/vercel\.live\/_next-live\/feedback\/feedback\.js"><\/script>/g, '');
      bytes = Buffer.from(localHtml);
    }
    const contentType = contentTypes[extname(filePath)] || 'application/octet-stream';
    response.writeHead(200, { 'Content-Type': contentType, 'Content-Length': bytes.length });
    response.end(request.method === 'HEAD' ? undefined : bytes);
  } catch (error) {
    const status = error.code === 'ENOENT' || error.code === 'EISDIR' ? 404 : 400;
    response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(status === 404 ? 'Not found' : 'Invalid request');
  }
});

server.listen(port, host, () => {
  console.log('Escape City Drift is running at http://' + host + ':' + port);
  console.log('Press Ctrl + C to stop.');
});
