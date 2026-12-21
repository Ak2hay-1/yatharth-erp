import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Bearer tokens for the Android app. A compact HS256 JWT signed with a key derived from
 * AUTH_SECRET, so no extra secret or database table is needed. Tokens carry only the user id;
 * role and active flag are re-read from the database on every request.
 */

const AUDIENCE = "yatharth-erp-mobile";
const TOKEN_DAYS = 30;

function signingKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return createHmac("sha256", secret).update("yatharth-erp:mobile-token:v1").digest();
}

function b64url(input: Buffer | string) {
  return Buffer.from(input).toString("base64url");
}

export type MobileTokenClaims = { sub: string; aud: string; iat: number; exp: number };

export function issueMobileToken(userId: string, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const claims: MobileTokenClaims = { sub: userId, aud: AUDIENCE, iat, exp: iat + TOKEN_DAYS * 86_400 };
  const head = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(claims));
  const sig = createHmac("sha256", signingKey()).update(`${head}.${body}`).digest();
  return { token: `${head}.${body}.${b64url(sig)}`, expiresAt: new Date(claims.exp * 1000).toISOString() };
}

export function verifyMobileToken(token: string, now = Date.now()): MobileTokenClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [head, body, sig] = parts;
  let expected: Buffer;
  try {
    expected = createHmac("sha256", signingKey()).update(`${head}.${body}`).digest();
  } catch {
    return null;
  }
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const header = JSON.parse(Buffer.from(head, "base64url").toString("utf8")) as { alg?: string };
    if (header.alg !== "HS256") return null;
    const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as MobileTokenClaims;
    if (claims.aud !== AUDIENCE || typeof claims.sub !== "string" || !claims.sub) return null;
    if (typeof claims.exp !== "number" || claims.exp * 1000 <= now) return null;
    return claims;
  } catch {
    return null;
  }
}

/** Read "Authorization: Bearer <token>" from a header value. */
export function bearerFrom(header: string | null | undefined) {
  if (!header) return null;
  const m = /^Bearer\s+(.+)$/i.exec(header.trim());
  return m ? m[1].trim() : null;
}
