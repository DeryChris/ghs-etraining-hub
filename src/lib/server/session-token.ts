import { createHmac, timingSafeEqual } from "crypto";
import type { Session } from "@/lib/server/session";

/**
 * Signing and checking the session cookie.
 *
 * Kept apart from `session.ts` because this half is pure — no cookies, no
 * database — which is what makes it testable without a Next.js request context.
 */

export type { Session };

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The signing key. It must be present and long enough, because the alternative
 * is worse than a crash: `sha256(payload + undefined)` is a constant everybody
 * can reproduce, so every cookie would be forgeable by anyone who read this file.
 * Better to fail loudly on the first sign-in than to hand out admin sessions.
 */
const SHIPPED_PLACEHOLDERS = ["replace-with-32-char-min-secret", "change-me", "changeme", "secret"];

export function sessionSecretProblem(): string | null {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return "SESSION_SECRET is not set";
  if (SHIPPED_PLACEHOLDERS.includes(secret.trim().toLowerCase())) {
    return "SESSION_SECRET is still the example value from .env.example";
  }
  if (secret.length < 32) return `SESSION_SECRET is ${secret.length} characters; 32 is the minimum`;
  return null;
}

function signingSecret(): string {
  const problem = sessionSecretProblem();
  if (problem) {
    throw new Error(
      `${problem}. Generate one and put it in .env (and in Vercel): ` +
        "`openssl rand -base64 48`, or on Windows " +
        "`node -e \"console.log(require('crypto').randomBytes(48).toString('base64'))\"`.",
    );
  }
  return process.env.SESSION_SECRET as string;
}

/**
 * The signature is an HMAC over the payload, not a hash of "payload + secret".
 *
 * `sha256(payload + secret)` is a prefix-MAC: it is the construction Merkle–Damgård
 * length extension attacks were invented against, and it also meant the secret sat
 * at a guessable offset in the hashed string. HMAC is the primitive that exists for
 * exactly this, and it is one line.
 */
function sign(payload: string): string {
  return createHmac("sha256", signingSecret()).update(payload).digest("base64url");
}

/**
 * Compare two signatures without leaking where they first differ.
 *
 * A plain `!==` returns as soon as two strings disagree, so the time it takes is
 * a function of how much of the signature the attacker guessed. `timingSafeEqual`
 * needs equal lengths, so a length mismatch is compared against itself before
 * answering "no" — the branch is taken either way, and the cost is the same.
 */
function signaturesMatch(received: string, expected: string): boolean {
  const left = Buffer.from(received, "utf8");
  const right = Buffer.from(expected, "utf8");
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}

export function createSessionToken(session: Session, ttlMs = SESSION_TTL_MS): string {
  const payload = Buffer.from(JSON.stringify({ ...session, exp: Date.now() + ttlMs })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string): Session | null {
  try {
    // A missing secret surfaces here as "no session", which sends people to
    // sign-in instead of accepting a token signed with a guessable constant.
    signingSecret();
    const [payload, sig] = token.split(".");
    if (!payload || !sig) return null;
    if (!signaturesMatch(sig, sign(payload))) return null;
    const session: Session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!session.exp || session.exp < Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}
