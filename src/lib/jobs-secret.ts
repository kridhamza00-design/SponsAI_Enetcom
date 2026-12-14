import { createHash, timingSafeEqual } from "node:crypto";

/** Shared secret for the internal scheduler endpoint. JOBS_SECRET if set, else derived from SESSION_SECRET. */
export function jobsSecret() {
  if (process.env.JOBS_SECRET) return process.env.JOBS_SECRET;
  const base = process.env.SESSION_SECRET;
  if (!base) throw new Error("SESSION_SECRET is required");
  return createHash("sha256").update(`jobs:${base}`).digest("base64url");
}

export function checkJobsSecret(given: string | null) {
  if (!given) return false;
  const a = Buffer.from(given), b = Buffer.from(jobsSecret());
  return a.length === b.length && timingSafeEqual(a, b);
}
