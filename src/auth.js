// Air Studio — Firebase ID token verification using the Web Crypto API only.
// No Firebase Admin SDK, no npm runtime dependency: fetches Google's public
// JWKS and verifies the RS256 signature, audience, issuer and expiry by hand.

const JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

let cachedJwks = null;
let jwksExpiresAt = 0;

function base64UrlToUint8Array(str) {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  const b64 = (str + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

function decodeJwtPart(part) {
  return JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(part)));
}

async function getFirebasePublicKeys() {
  const now = Date.now();
  if (cachedJwks && now < jwksExpiresAt) return cachedJwks;

  const res = await fetch(JWKS_URL);
  if (!res.ok) throw new Error("Google public key ফেচ করতে ব্যর্থ হয়েছে।");

  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;

  const data = await res.json();
  cachedJwks = data.keys || [];
  jwksExpiresAt = now + maxAgeSec * 1000;
  return cachedJwks;
}

/**
 * Verifies a Firebase ID token's signature, audience, issuer and expiry.
 * @param {string} token - the raw Firebase ID token (JWT)
 * @param {string} projectId - the Firebase project id (JWT `aud` claim)
 * @returns {Promise<object>} the decoded, verified payload
 */
export async function verifyFirebaseIdToken(token, projectId) {
  if (!token || typeof token !== "string") throw new Error("টোকেন পাওয়া যায়নি।");

  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("টোকেন ফরম্যাট সঠিক নয়।");

  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeJwtPart(headerB64);
  const payload = decodeJwtPart(payloadB64);

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("অসমর্থিত টোকেন অ্যালগরিদম।");
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp < nowSec) throw new Error("টোকেনের মেয়াদ শেষ হয়ে গেছে।");
  if (!payload.iat || payload.iat > nowSec + 60) throw new Error("টোকেন এখনও কার্যকর নয়।");
  if (payload.aud !== projectId) throw new Error("টোকেনের audience সঠিক নয়।");
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error("টোকেনের issuer সঠিক নয়।");
  }
  if (!payload.sub) throw new Error("টোকেনে ব্যবহারকারী আইডি নেই।");

  const keys = await getFirebasePublicKeys();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("মিলে যাওয়া public key পাওয়া যায়নি।");

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const signedData = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = base64UrlToUint8Array(sigB64);
  const isValid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    signature,
    signedData
  );

  if (!isValid) throw new Error("টোকেনের স্বাক্ষর যাচাই ব্যর্থ হয়েছে।");

  return payload;
}
