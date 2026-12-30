import assert from 'node:assert/strict';
import test from 'node:test';
import { postWithIdToken } from '../src/postWithIdToken';
import worker from './index';

const env = { ENTITLEMENT_HMAC_SECRET: 'dummy' };
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** Routes app requests into the Worker and stubs Google, so nothing leaves the process. */
function stubNetwork(t: test.TestContext, google: (url: URL, init?: RequestInit) => Response) {
  const realFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input), 'https://nakshatralive.com');
    if (url.host !== 'nakshatralive.com') return google(url, init);
    const response = await worker.fetch(new Request(url, init), env);
    t.diagnostic(`${url.pathname} -> ${response.status}`);
    return response;
  }) as typeof fetch;
}

test('an expired token is force-refreshed and retried once', async (t) => {
  stubNetwork(t, (url, init) => {
    if (url.host === 'identitytoolkit.googleapis.com' && JSON.parse(String(init?.body)).idToken === 'fresh') {
      return Response.json({ users: [{ localId: 'dummy-uid' }] });
    }
    return Response.json({ error: { message: 'TOKEN_EXPIRED' } }, { status: 400 });
  });
  const refreshes: boolean[] = [];
  const user = {
    getIdToken: async (force = false) => {
      refreshes.push(force);
      return force ? 'fresh' : 'expired';
    },
  };

  const response = await postWithIdToken(user, '/api/entitlements/start-checkout', { planId: 'monthly' });
  const order = (await response.json()) as { amountInr: number };

  assert.equal(response.status, 200);
  assert.equal(order.amountInr, 29);
  assert.deepEqual(refreshes, [false, true]);
});

test('a blocked API-key lookup falls back to signature verification', async (t) => {
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const pair = await crypto.subtle.generateKey(
    { ...algorithm, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ['sign', 'verify']
  );
  const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'dummy' };
  stubNetwork(t, (url) =>
    url.host === 'identitytoolkit.googleapis.com'
      ? Response.json({ error: { message: 'Requests from referer <empty> are blocked.' } }, { status: 403 })
      : Response.json({ keys: [jwk] })
  );
  const sign = async (overrides: object) => {
    const nowSec = Math.floor(Date.now() / 1000);
    const data = `${encode({ alg: 'RS256', kid: 'dummy' })}.${encode({
      aud: 'stone-flight-zlhpf',
      iss: 'https://securetoken.google.com/stone-flight-zlhpf',
      sub: 'dummy-uid',
      iat: nowSec - 10,
      exp: nowSec + 600,
      ...overrides,
    })}`;
    const signature = await crypto.subtle.sign(algorithm, pair.privateKey, new TextEncoder().encode(data));
    return `${data}.${Buffer.from(signature).toString('base64url')}`;
  };
  const checkout = async (token: string) =>
    (await postWithIdToken({ getIdToken: async () => token }, '/api/entitlements/start-checkout', { planId: 'yearly' }))
      .status;

  const valid = await sign({});
  assert.equal(await checkout(valid), 200);
  assert.equal(await checkout(await sign({ exp: 1 })), 401);
  assert.equal(await checkout(await sign({ aud: 'another-project' })), 401);
  const [head, , signature] = valid.split('.');
  assert.equal(await checkout(`${head}.${encode({ sub: 'attacker' })}.${signature}`), 401);
});
