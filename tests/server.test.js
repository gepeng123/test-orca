import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../server.js';

describe('HTTP static server', () => {
  let server;
  let baseUrl;

  before(async () => {
    server = createAppServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('serves the main editor HTML at /', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    const body = await res.text();
    assert.match(body, /id="editor"/);
    assert.match(body, /src="\/src\/app\.js"/);
  });

  it('serves CSS, JS modules, and /health', async () => {
    const cssRes = await fetch(`${baseUrl}/styles.css`);
    assert.equal(cssRes.status, 200);
    assert.match(cssRes.headers.get('content-type') || '', /text\/css/);

    const jsRes = await fetch(`${baseUrl}/src/app.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type') || '', /application\/javascript/);

    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { status: 'ok' });
  });

  it('rejects unsupported HTTP methods and missing files', async () => {
    const postRes = await fetch(`${baseUrl}/`, { method: 'POST' });
    assert.equal(postRes.status, 405);

    const notFound = await fetch(`${baseUrl}/does-not-exist.js`);
    assert.equal(notFound.status, 404);
  });

  it('blocks directory traversal attempts', async () => {
    const paths = ['/../package.json', '/%2e%2e/package.json', '/src/../package.json'];
    for (const p of paths) {
      const res = await fetch(`${baseUrl}${p}`);
      assert.ok(res.status === 403 || res.status === 404, `Expected 403/404 for ${p}, got ${res.status}`);
      const text = await res.text();
      assert.doesNotMatch(text, /orca-rich-text-editor/);
    }
  });
});
