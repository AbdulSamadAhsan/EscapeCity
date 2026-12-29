// Run with node --test QA/hosted-api.test.mjs. No network or dependencies required.
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import download from '../site/api/download-3d-screenshot.mjs';
import room from '../site/api/room.mjs';
import original from '../api/room.mjs';

// The room handler finishes asynchronously via res.end. The download handler
// also uses Vercel's status and json helpers.
function invoke(handler, req) {
  return new Promise((resolve, reject) => {
    const headers = new Headers();
    const res = {
      setHeader(key, value) {
        headers.set(key, value);
      },
      writeHead(code, fields = {}) {
        this.code = code;
        for (const [key, value] of Object.entries(fields)) headers.set(key, value);
      },
      status(code) {
        this.code = code;
        return this;
      },
      json(data) {
        this.end(data);
      },
      end(body) {
        resolve({ code: this.code, headers, body });
      },
    };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}

async function playSession(handler, input) {
  const trace = [];
  async function send(message, status = 200) {
    const bytes = Buffer.from(JSON.stringify(message));
    const req =
      input === 'parsed'
        ? { body: message }
        : Readable.from([bytes.subarray(0, 5), bytes.subarray(5)]);
    req.method = 'POST';
    req.headers = { 'content-type': 'application/json', 'content-length': String(bytes.length) };
    req.socket = { remoteAddress: '127.0.0.1' };
    const res = await invoke(handler, req);
    // Each run creates its own random room code and player credentials.
    // Compare every other response field, HTTP status, and header.
    const data = status === 204 ? null : JSON.parse(res.body);
    const view = data && { ...data };
    if (view?.code) view.code = '<room>';
    if (view?.token) view.token = '<session>';
    trace.push({ op: message.op, status: res.code, headers: [...res.headers], data: view });
    assert.equal(res.code, status, message.op);
    if (status === 204) return assert.equal(res.body, undefined);
    assert.match(res.headers.get('content-type'), /^application\/json/);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    return data;
  }

  const host = await send({ op: 'create' });
  const { code } = host;
  assert.equal(host.host, true);
  assert.equal(code.length, 8);
  const guest = await send({ op: 'join', code });
  assert.equal(guest.host, false);
  assert.notEqual(guest.token, host.token);
  assert.deepEqual(guest.players, [host.name, guest.name]);
  const pose = { x: 10, y: 3, a: 0, speed: 1 };
  await send({ op: 'sync', code, token: host.token, pose });
  const sync = await send({ op: 'sync', code, token: guest.token });
  assert.deepEqual(sync.peers, [{ name: host.name, ...pose }]);
  assert.equal(sync.token, undefined);
  assert.deepEqual(await send({ op: 'mark', code, token: guest.token, pose }, 403), {
    error: 'Host only',
  });
  await send({ op: 'mark', code, token: host.token, pose });
  const second = { ...pose, x: 35 };
  const course = await send({ op: 'mark', code, token: host.token, pose: second });
  assert.equal(course.gates.length, 2);
  const start = await send({ op: 'start', mode: 'relay', code, token: host.token });
  assert.equal(start.mode, 'relay');
  await send({ op: 'leave', code, token: host.token }, 204);
  assert.equal((await send({ op: 'sync', code, token: guest.token })).host, true);
  await send({ op: 'leave', code, token: guest.token }, 204);
  assert.deepEqual(await send({ op: 'join', code }, 404), {
    error: 'Room not found or expired',
  });
  return trace;
}
for (const input of ['streamed', 'parsed']) {
  test(`GitHub and packaged rooms agree over 12 ${input} requests`, async () => {
    const expected = await playSession(original, input);
    const actual = await playSession(room, input);
    assert.equal(actual.length, 12);
    assert.deepEqual(actual, expected);
  });
}

function screenshot(image, method = 'GET') {
  return invoke(download, { method, query: { image } });
}

test('screenshot GET returns the selected PNG as a cacheable attachment', async (t) => {
  const bytes = Buffer.alloc(1024);
  bytes.write('89504e470d0a1a0a', 'hex'); // Only the signature and length are inspected.
  const upstream = t.mock.method(globalThis, 'fetch', async () => new Response(bytes));
  const { code, headers, body } = await screenshot('1');
  assert.equal(code, 200);
  assert.deepEqual(body, bytes);
  assert.equal(headers.get('content-type'), 'image/png');
  assert.equal(headers.get('content-length'), String(bytes.length));
  assert.equal(headers.get('cache-control'), 'public, max-age=3600');
  const filename = '01-arcade-highway-3d.png';
  assert.equal(headers.get('content-disposition'), `attachment; filename="${filename}"`);
  assert.equal(upstream.mock.callCount(), 1);
  assert.ok(upstream.mock.calls[0].arguments[0].endsWith('/' + filename));
});

test('missing images and unsupported methods are rejected without an upstream call', async (t) => {
  const upstream = t.mock.method(globalThis, 'fetch', async () => new Response());
  for (const image of [undefined, '7']) {
    const res = await screenshot(image);
    assert.equal(res.code, 404);
    assert.deepEqual(res.body, { error: 'Unknown screenshot' });
  }
  assert.equal((await screenshot('1', 'POST')).code, 405);
  assert.equal(upstream.mock.callCount(), 0);
});

test('unavailable or invalid screenshot data returns a safe error', async (t) => {
  const upstream = t.mock.method(globalThis, 'fetch', async () => new Response('not a PNG'));
  upstream.mock.mockImplementationOnce(async () => new Response('offline', { status: 503 }));
  for (const error of ['Screenshot unavailable', 'Invalid PNG']) {
    const res = await screenshot('3');
    assert.equal(res.code, 502);
    assert.deepEqual(res.body, { error });
    assert.equal(res.headers.has('content-disposition'), false);
  }
});
