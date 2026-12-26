import crypto from 'node:crypto';

export const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID?.trim() || 'vastra-64329';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const CLOCK_SKEW_SECONDS = 300;
const MAX_CERT_TTL_MS = 6 * 60 * 60 * 1000;

export interface DecodedFirebaseIdToken {
  uid: string;
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  phone_number?: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  auth_time?: number;
}

export class FirebaseTokenError extends Error {
  readonly code: string;
  readonly isTransient: boolean;

  constructor(code: string, message: string, isTransient = false) {
    super(message);
    this.name = 'FirebaseTokenError';
    this.code = code;
    this.isTransient = isTransient;
  }
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;

function parseMaxAgeMs(cacheControl: string | null): number {
  if (!cacheControl) return 60 * 60 * 1000;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 60 * 60 * 1000;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return 60 * 60 * 1000;
  return Math.min(seconds * 1000, MAX_CERT_TTL_MS);
}

async function fetchGoogleCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(GOOGLE_CERTS_URL, { signal: controller.signal });
    if (!response.ok) {
      throw new FirebaseTokenError(
        'auth/cert-fetch-failed',
        `Unable to verify Google sign-in certificates (${response.status}).`,
        true,
      );
    }
    const json = (await response.json()) as Record<string, unknown>;
    const certs: Record<string, string> = {};
    for (const [k, v] of Object.entries(json)) {
      if (typeof v === 'string' && v.includes('BEGIN CERTIFICATE')) {
        certs[k] = v;
      }
    }
    if (Object.keys(certs).length === 0) {
      throw new FirebaseTokenError(
        'auth/cert-fetch-failed',
        'Google sign-in certificate list was empty.',
        true,
      );
    }
    certCache = {
      certs,
      expiresAt: now + parseMaxAgeMs(response.headers.get('cache-control')),
    };
    return certs;
  } catch (err) {
    if (err instanceof FirebaseTokenError) throw err;
    throw new FirebaseTokenError(
      'auth/cert-fetch-failed',
      'Unable to reach Google sign-in certificate service.',
      true,
    );
  } finally {
    clearTimeout(timer);
  }
}

function decodeBase64UrlJson<T>(segment: string): T {
  try {
    return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as T;
  } catch {
    throw new FirebaseTokenError('auth/argument-error', 'Malformed Firebase ID token.');
  }
}

export interface VerifyFirebaseTokenOptions {
  projectId?: string;
  nowSeconds?: number;
  certs?: Record<string, string>;
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256) using Google's
 * public x509 certificates and Node's built-in crypto module.
 * Requires zero IAM permissions and avoids heavy firebase-admin cold starts on serverless runtimes.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  options: VerifyFirebaseTokenOptions = {},
): Promise<DecodedFirebaseIdToken> {
  if (typeof idToken !== 'string' || idToken.trim().length < 20) {
    throw new FirebaseTokenError('auth/argument-error', 'Missing Firebase ID token.');
  }
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) {
    throw new FirebaseTokenError('auth/argument-error', 'Malformed Firebase ID token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: unknown; kid?: unknown }>(headerB64);
  if (header.alg !== 'RS256') {
    throw new FirebaseTokenError('auth/argument-error', 'Unsupported Firebase token algorithm.');
  }
  if (typeof header.kid !== 'string' || !header.kid) {
    throw new FirebaseTokenError('auth/argument-error', 'Firebase ID token is missing key ID.');
  }

  const projectId = options.projectId?.trim() || FIREBASE_PROJECT_ID;
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);

  let certs = options.certs ?? (await fetchGoogleCerts(false));
  let certPem = certs[header.kid];
  if (!certPem && !options.certs) {
    certs = await fetchGoogleCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new FirebaseTokenError('auth/invalid-id-token', 'Firebase signing certificate not found.');
  }

  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = Buffer.from(sigB64, 'base64url');
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(signingInput);
  verifier.end();
  if (!verifier.verify(certPem, signature)) {
    throw new FirebaseTokenError('auth/invalid-id-token', 'Firebase ID token signature is invalid.');
  }

  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadB64);
  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  const aud = typeof payload.aud === 'string' ? payload.aud : '';
  const iss = typeof payload.iss === 'string' ? payload.iss : '';
  const iat = typeof payload.iat === 'number' ? payload.iat : NaN;
  const exp = typeof payload.exp === 'number' ? payload.exp : NaN;
  const authTime = typeof payload.auth_time === 'number' ? payload.auth_time : undefined;

  if (!sub || sub.length > 128) {
    throw new FirebaseTokenError('auth/invalid-id-token', 'Firebase token subject is invalid.');
  }
  if (aud !== projectId) {
    throw new FirebaseTokenError('auth/invalid-id-token', 'Firebase token audience mismatch.');
  }
  if (iss !== expectedIssuer) {
    throw new FirebaseTokenError('auth/invalid-id-token', 'Firebase token issuer mismatch.');
  }
  if (!Number.isFinite(exp) || exp <= nowSec - CLOCK_SKEW_SECONDS) {
    throw new FirebaseTokenError('auth/id-token-expired', 'Firebase ID token has expired.');
  }
  if (!Number.isFinite(iat) || iat > nowSec + CLOCK_SKEW_SECONDS) {
    throw new FirebaseTokenError('auth/invalid-id-token', 'Firebase token issued-at time is invalid.');
  }
  if (authTime !== undefined && (!Number.isFinite(authTime) || authTime > nowSec + CLOCK_SKEW_SECONDS)) {
    throw new FirebaseTokenError('auth/invalid-id-token', 'Firebase token auth_time is invalid.');
  }

  return {
    uid: sub,
    sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    email_verified: typeof payload.email_verified === 'boolean' ? payload.email_verified : undefined,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    phone_number: typeof payload.phone_number === 'string' ? payload.phone_number : undefined,
    iss,
    aud,
    iat,
    exp,
    auth_time: authTime,
  };
}

export const firebaseAdminAuth = {
  verifyIdToken: (idToken: string) => verifyFirebaseIdToken(idToken),
};
