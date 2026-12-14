import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * Opt-out links carry the organisation and the recipient, signed so nobody can forge one for another address.
 * Format: base64url(orgId|email).signature
 */
function key() {
  const k = process.env.SESSION_SECRET;
  if (!k) throw new Error("SESSION_SECRET is required");
  return k;
}
const sign = (payload: string) => createHmac("sha256", key()).update(`unsubscribe:${payload}`).digest("base64url").slice(0, 32);

export function unsubscribeToken(orgId: string, email: string) {
  const payload = Buffer.from(`${orgId}|${email.trim().toLowerCase()}`, "utf8").toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readUnsubscribeToken(token: string): { orgId: string; email: string } | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  const [orgId, email] = Buffer.from(payload, "base64url").toString("utf8").split("|");
  if (!/^[0-9a-f-]{36}$/i.test(orgId ?? "") || !email?.includes("@")) return null;
  return { orgId, email };
}

export function unsubscribeUrl(orgId: string, email: string) {
  return `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/u/${unsubscribeToken(orgId, email)}`;
}
