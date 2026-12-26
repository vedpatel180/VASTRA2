import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { FirebaseTokenError, verifyFirebaseIdToken } from './firebase-admin.ts';

function generateSelfSignedTestKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKey, privateKey };
}

function signTestJwt(
  privateKey: string,
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
): string {
  const h = Buffer.from(JSON.stringify(header)).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${h}.${p}`);
  signer.end();
  const sig = signer.sign(privateKey).toString('base64url');
  return `${h}.${p}.${sig}`;
}

test('verifyFirebaseIdToken accepts valid RS256 Firebase ID tokens', async () => {
  const { publicKey, privateKey } = generateSelfSignedTestKeyPair();
  const now = 1_760_000_000;
  const token = signTestJwt(
    privateKey,
    { alg: 'RS256', typ: 'JWT', kid: 'test-kid-1' },
    {
      iss: 'https://securetoken.google.com/vastra-64329',
      aud: 'vastra-64329',
      sub: 'user-abc-123',
      email: 'client@vastra.test',
      email_verified: true,
      name: 'Asha Rao',
      iat: now - 30,
      exp: now + 3600,
      auth_time: now - 60,
    },
  );
  const decoded = await verifyFirebaseIdToken(token, {
    projectId: 'vastra-64329',
    nowSeconds: now,
    certs: { 'test-kid-1': publicKey },
  });
  assert.equal(decoded.uid, 'user-abc-123');
  assert.equal(decoded.email, 'client@vastra.test');
  assert.equal(decoded.email_verified, true);
  assert.equal(decoded.name, 'Asha Rao');
});

test('verifyFirebaseIdToken rejects expired tokens, wrong audience, and missing kid', async () => {
  const { publicKey, privateKey } = generateSelfSignedTestKeyPair();
  const now = 1_760_000_000;

  const expiredToken = signTestJwt(
    privateKey,
    { alg: 'RS256', kid: 'k1' },
    {
      iss: 'https://securetoken.google.com/vastra-64329',
      aud: 'vastra-64329',
      sub: 'u1',
      iat: now - 7200,
      exp: now - 3600,
    },
  );
  await assert.rejects(
    verifyFirebaseIdToken(expiredToken, {
      projectId: 'vastra-64329',
      nowSeconds: now,
      certs: { k1: publicKey },
    }),
    (err: unknown) => err instanceof FirebaseTokenError && err.code === 'auth/id-token-expired',
  );

  const wrongAudToken = signTestJwt(
    privateKey,
    { alg: 'RS256', kid: 'k1' },
    {
      iss: 'https://securetoken.google.com/vastra-64329',
      aud: 'other-project',
      sub: 'u1',
      iat: now - 30,
      exp: now + 3600,
    },
  );
  await assert.rejects(
    verifyFirebaseIdToken(wrongAudToken, {
      projectId: 'vastra-64329',
      nowSeconds: now,
      certs: { k1: publicKey },
    }),
    (err: unknown) => err instanceof FirebaseTokenError && err.code === 'auth/invalid-id-token',
  );

  const missingKidToken = signTestJwt(
    privateKey,
    { alg: 'RS256' },
    {
      iss: 'https://securetoken.google.com/vastra-64329',
      aud: 'vastra-64329',
      sub: 'u1',
      iat: now - 30,
      exp: now + 3600,
    },
  );
  await assert.rejects(
    verifyFirebaseIdToken(missingKidToken, {
      projectId: 'vastra-64329',
      nowSeconds: now,
      certs: { k1: publicKey },
    }),
    (err: unknown) => err instanceof FirebaseTokenError && err.code === 'auth/argument-error',
  );
});

test('verifyFirebaseIdToken rejects tampered signatures', async () => {
  const { publicKey, privateKey } = generateSelfSignedTestKeyPair();
  const { privateKey: otherPrivateKey } = generateSelfSignedTestKeyPair();
  const now = 1_760_000_000;
  const forged = signTestJwt(
    otherPrivateKey,
    { alg: 'RS256', kid: 'k1' },
    {
      iss: 'https://securetoken.google.com/vastra-64329',
      aud: 'vastra-64329',
      sub: 'attacker',
      iat: now - 30,
      exp: now + 3600,
    },
  );
  assert.ok(privateKey.length > 0);
  await assert.rejects(
    verifyFirebaseIdToken(forged, {
      projectId: 'vastra-64329',
      nowSeconds: now,
      certs: { k1: publicKey },
    }),
    (err: unknown) => err instanceof FirebaseTokenError && err.code === 'auth/invalid-id-token',
  );
});
