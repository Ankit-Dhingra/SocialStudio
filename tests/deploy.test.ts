import assert from 'node:assert/strict';
import test from 'node:test';
import { studioAuthConfig } from '../src/modules/accounts/auth.js';
import { trustProxy } from '../src/app.js';

const testKey = `pk_test_${Buffer.from('example.clerk.accounts.dev$').toString('base64')}`;
const production = {
  NODE_ENV: 'production',
  FRONTEND_URL: 'https://dycstudio.in',
  CLERK_PUBLISHABLE_KEY: testKey,
  CLERK_SECRET_KEY: 'sk_test_x',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster0.example.mongodb.net/dycstudio_production',
} as NodeJS.ProcessEnv;

test('production refuses Clerk development keys unless the temporary switch is on', () => {
  assert.throws(() => studioAuthConfig(production), /Clerk production keys/);
  const warn = console.warn; console.warn = () => {};
  try {
    const config = studioAuthConfig({ ...production, CLERK_TEST_KEYS_IN_PRODUCTION: 'yes' });
    assert.equal(config.frontendOrigin, 'https://dycstudio.in');
    assert.equal(config.issuer, 'https://example.clerk.accounts.dev');
  } finally { console.warn = warn; }
  assert.throws(() => studioAuthConfig({ ...production, CLERK_TEST_KEYS_IN_PRODUCTION: 'no' }), /Clerk production keys/);
});

test('production still demands a TLS database with the temporary Clerk switch', () => {
  assert.throws(() => studioAuthConfig({ ...production, CLERK_TEST_KEYS_IN_PRODUCTION: 'yes', MONGODB_URI: 'mongodb://127.0.0.1:27029/x' }), /TLS/);
});

test('TRUST_PROXY: hop counts become numbers, empty keeps loopback', () => {
  assert.equal(trustProxy(undefined), 'loopback');
  assert.equal(trustProxy(' '), 'loopback');
  assert.equal(trustProxy('2'), 2);
  assert.equal(trustProxy('loopback, uniquelocal'), 'loopback, uniquelocal');
});

test('API answers carry Cache-Control: no-store, so a CDN never shares them', async () => {
  const { createApp } = await import('../src/app.js');
  const config = studioAuthConfig({ ...production, NODE_ENV: 'test', FRONTEND_URL: 'http://localhost:5179', MONGODB_URI: 'mongodb://127.0.0.1:1/x' });
  const server = createApp(config).listen(0);
  try {
    const port = (server.address() as { port: number }).port;
    const res = await fetch(`http://127.0.0.1:${port}/api/auth-config`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  } finally { server.close(); }
});
