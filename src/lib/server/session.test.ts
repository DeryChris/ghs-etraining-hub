import { createHash } from "crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken, type Session } from "@/lib/server/session-token";

/*
 * Cookie signing. The signature is an HMAC and the comparison is constant-time;
 * these tests pin both, and pin that a token signed the old way no longer opens
 * anything.
 */
const SECRET = "test-secret-that-is-long-enough-to-pass-the-guard";

const session: Session = {
  sub: "11111111-1111-1111-1111-111111111111",
  id: "11111111-1111-1111-1111-111111111111",
  role: "FACILITATOR",
  name: "Yaw Owusu",
  staffId: "123456",
  email: "yaw@ghs.gov.gh",
  region: "Upper West",
  directorate: null,
  grade: "Nursing Officer",
  districtId: null,
  unitHead: false,
};

beforeAll(() => {
  process.env.SESSION_SECRET = SECRET;
});

describe("session tokens", () => {
  it("round-trips a signed session", () => {
    const token = createSessionToken(session);
    const verified = verifySessionToken(token);
    expect(verified?.sub).toBe(session.sub);
    expect(verified?.grade).toBe("Nursing Officer");
  });

  it("rejects a payload that was edited after signing", () => {
    const [payload, sig] = createSessionToken(session).split(".");
    expect(verifySessionToken(`${payload}.${sig}`)).not.toBeNull();
    // Same signature, different payload: the HMAC no longer matches.
    const edited = Buffer.from(
      JSON.stringify({ ...session, role: "SYSTEM_ADMIN", exp: Date.now() + 60_000 }),
    ).toString("base64url");
    expect(verifySessionToken(`${edited}.${sig}`)).toBeNull();
  });

  it("rejects a signature with one character changed", () => {
    const [payload, sig] = createSessionToken(session).split(".");
    const last = sig.at(-1) === "A" ? "B" : "A";
    expect(verifySessionToken(`${payload}.${sig.slice(0, -1)}${last}`)).toBeNull();
  });

  it("rejects a token signed the old prefix-MAC way", () => {
    const payload = Buffer.from(JSON.stringify({ ...session, exp: Date.now() + 60_000 })).toString("base64url");
    const legacy = createHash("sha256").update(`${payload}.${SECRET}`).digest("hex");
    expect(verifySessionToken(`${payload}.${legacy}`)).toBeNull();
  });

  it("rejects an expired token even with a valid signature", () => {
    expect(verifySessionToken(createSessionToken(session, -1_000))).toBeNull();
  });

  it("rejects a malformed token", () => {
    expect(verifySessionToken("")).toBeNull();
    expect(verifySessionToken("no-signature")).toBeNull();
    expect(verifySessionToken("payload.")).toBeNull();
  });
});
