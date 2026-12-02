import "server-only";
import { cache } from "react";
import { createHash } from "crypto";
import { cookies } from "next/headers";
import { and, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/db/index";
import { users, sessions } from "@/db/schema";
import type { Role } from "@/lib/rbac/capabilities";

/**
 * The signed-in identity. It carries the cohort attributes (region, directorate,
 * grade) that content visibility depends on, so a page never has to re-read the
 * user row to decide whether a material is meant for this member of staff.
 */
export interface Session {
  /** public.users.id — the identity every foreign key and audit row uses. */
  sub: string;
  id: string;
  role: Role;
  name: string;
  staffId: string;
  email: string;
  /** Cohort attributes. `null` means "not recorded", which is what the row holds. */
  region: string | null;
  directorate: string | null;
  grade: string | null;
  /**
   * The district this person belongs to, as a row id. It is the boundary of a
   * District HR's authority; for everybody else it is where they work.
   */
  districtId: string | null;
  unitHead?: boolean;
  /** Set while the account still carries the password ICT issued. */
  mustChange?: boolean;
  /** Epoch milliseconds. Written by createSessionToken, checked by verifySessionToken. */
  exp?: number;
}

export type AccountState =
  | { state: "anonymous" }
  | { state: "unprovisioned"; email: string }
  | { state: "inactive"; email: string }
  | { state: "active"; session: Session };

const COOKIE_NAME = "ghs_session";

/**
 * Identity comes from our own session cookie ("who you are"). Authority comes
 * from public.users ("what you may do"). No Supabase Auth involved.
 */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/*
 * Signing lives in `session-token.ts`, which is pure crypto and therefore
 * testable without a request context. This module is the half that needs one.
 */
import { createSessionToken, verifySessionToken } from "@/lib/server/session-token";

export { createSessionToken, sessionSecretProblem, verifySessionToken, SESSION_TTL_MS } from "@/lib/server/session-token";

/**
 * Resolve the current account from the ghs_session cookie.
 * No Supabase Auth involved — identity comes from our own signed cookie,
 * authority comes from public.users.
 */
export const resolveAccount = cache(async (): Promise<AccountState> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return { state: "anonymous" };

  const parsed = verifySessionToken(token);
  if (!parsed) return { state: "anonymous" };

  const tokenHash = hashToken(token);
  const [sessionRow] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);

  if (!sessionRow || sessionRow.revokedAt || sessionRow.expiresAt < new Date()) {
    return { state: "anonymous" };
  }

  const [user] = await db.select().from(users).where(eq(users.id, sessionRow.userId)).limit(1);

  if (!user) return { state: "anonymous" };
  if (!user.isActive) return { state: "inactive", email: user.email ?? "" };

  return {
    state: "active",
    session: {
      sub: user.id,
      id: user.id,
      role: user.role,
      name: user.fullName,
      staffId: user.ghsStaffId,
      email: user.email ?? "",
      region: user.region,
      directorate: user.directorate,
      grade: user.grade,
      districtId: user.districtId,
      unitHead: user.isUnitHead,
      mustChange: user.mustChangePassword,
    },
  };
});

export async function getSession(): Promise<Session | null> {
  const account = await resolveAccount();
  return account.state === "active" ? account.session : null;
}

/**
 * The one place a session is issued: sign the cookie, write the row, hand back.
 *
 * There used to be two. `createDbSession` returned a token without setting the
 * cookie; nothing outside this file called it, and it still wrote a row — so a
 * database could carry live sessions that no browser held. It is gone.
 */
export async function setSessionCookie(
  session: Session,
  maxAgeSeconds: number,
  options: { retirePrevious?: boolean } = {},
) {
  const token = createSessionToken(session);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: maxAgeSeconds,
    path: "/",
  });

  // Separate from the signing failure above: a reachable-but-wrong database is a
  // different problem from a missing key, and blaming the key sends people to
  // the wrong place.
  const tokenHash = hashToken(token);
  const exp = new Date(Date.now() + maxAgeSeconds * 1000);
  try {
    await db.insert(sessions).values({
      userId: session.sub,
      tokenHash,
      expiresAt: exp,
    });
  } catch (cause) {
    throw new Error(`session-row-not-recorded: ${cause instanceof Error ? cause.message : String(cause)}`);
  }

  /*
   * A new credential retires the sessions issued under the old one. Ordinary
   * sign-in does not: two devices are meant to stay signed in.
   */
  if (options.retirePrevious) await revokeOtherSessions(session.sub, token);
}

/**
 * Retire every other live session for one person.
 *
 * Called when the credential changes, because a session issued before the change
 * should not survive it. The token being reissued is spared, so the person is not
 * signed out of the tab they are standing in.
 */
export async function revokeOtherSessions(userId: string, keepToken: string): Promise<void> {
  const keep = hashToken(keepToken);
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, keep), isNull(sessions.revokedAt)));
}

/** Clear the session cookie + revoke the DB row. */
export async function clearSessionCookie() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (token) {
    const tokenHash = hashToken(token);
    await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.tokenHash, tokenHash));
  }
  cookieStore.set(COOKIE_NAME, "", { maxAge: 0, path: "/" });
}
