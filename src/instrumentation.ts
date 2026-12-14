/**
 * Starts the in-process scheduler: every JOBS_INTERVAL_SECONDS (default 120, 0 turns it off) the server calls its own
 * /api/jobs/tick endpoint, which syncs Gmail replies and builds the autopilot digest. Going through a route keeps
 * the work inside a normal request, so cache revalidation works as it does for user actions.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const every = Number(process.env.JOBS_INTERVAL_SECONDS ?? 120);
  if (!Number.isFinite(every) || every <= 0) return;
  const { jobsSecret } = await import("@/lib/jobs-secret");
  const port = process.env.PORT ?? "3000";
  const url = `http://127.0.0.1:${port}/api/jobs/tick`;
  const tick = () => fetch(url, { method: "POST", headers: { "x-jobs-secret": jobsSecret() } }).catch(() => null);
  setTimeout(tick, 15_000);
  setInterval(tick, every * 1000).unref?.();
}
