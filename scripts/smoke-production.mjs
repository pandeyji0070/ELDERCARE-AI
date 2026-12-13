import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';

const HOST = '127.0.0.1';
const STARTUP_TIMEOUT_MS = 20_000;

async function getAvailablePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, HOST, resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  return address.port;
}

const port = await getAvailablePort();
const baseUrl = `http://${HOST}:${port}`;
const child = spawn(process.execPath, ['server.ts'], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    NODE_ENV: 'production',
    APP_CHECK_ENFORCEMENT: 'true',
    PORT: String(port),
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverOutput = '';
child.stdout.setEncoding('utf8').on('data', (chunk) => {
  serverOutput += chunk;
});
child.stderr.setEncoding('utf8').on('data', (chunk) => {
  serverOutput += chunk;
});
const childExit = once(child, 'exit');

async function waitForHealth() {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  let lastError = 'No response received';
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Production server exited before becoming healthy.\n${serverOutput}`);
    }
    try {
      const response = await fetch(`${baseUrl}/api/health`, {
        signal: AbortSignal.timeout(1_500),
      });
      if (response.ok) return response;
      lastError = `Health endpoint returned HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Production server did not become healthy: ${lastError}\n${serverOutput}`);
}

try {
  const health = await waitForHealth();
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(health.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(health.headers.get('x-powered-by'), null);
  assert.match(health.headers.get('x-request-id') || '', /^[a-f0-9-]{36}$/i);

  const healthWithRequestId = await fetch(`${baseUrl}/api/health`, {
    headers: { 'x-request-id': 'release-smoke-2026' },
  });
  assert.equal(healthWithRequestId.status, 200);
  assert.equal(healthWithRequestId.headers.get('x-request-id'), 'release-smoke-2026');
  assert.deepEqual(await healthWithRequestId.json(), {
    status: 'ok',
    service: 'eldercare-ai',
  });

  // Verify the opt-in App Check gate is active for APIs while the liveness
  // endpoint above stays public for Cloud Run health probes.
  const missingAppCheck = await fetch(`${baseUrl}/api/ai/status`);
  assert.equal(missingAppCheck.status, 401);
  assert.deepEqual(await missingAppCheck.json(), {
    error: 'A valid App Check token is required.',
  });

  const invalidAppCheck = await fetch(`${baseUrl}/api/ai/status`, {
    headers: { 'X-Firebase-AppCheck': 'not-a-valid-token' },
  });
  assert.equal(invalidAppCheck.status, 401);
  assert.deepEqual(await invalidAppCheck.json(), {
    error: 'App Check verification failed.',
  });

  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type') || '', /text\/html/i);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  const html = await page.text();
  assert.match(html, /<html|<!doctype html/i);
  assert.match(html, /ELDERCARE/i);

  // Ensure request-finish log events have been flushed before reading child output.
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.match(serverOutput, /"event":"http_request"/);
  assert.match(serverOutput, /"requestId":"release-smoke-2026"/);

  console.log('Production server smoke test passed: health endpoint, built SPA, security headers, request ID propagation, and structured request logs.');
} finally {
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGTERM');
    await Promise.race([
      childExit,
      new Promise((resolve) => setTimeout(resolve, 3_000)),
    ]);
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');
    }
  }
}
