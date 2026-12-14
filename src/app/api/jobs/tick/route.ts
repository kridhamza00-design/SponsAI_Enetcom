import { checkJobsSecret } from "@/lib/jobs-secret";
import { runTick } from "@/server/jobs";

/** Internal scheduler endpoint: Gmail reply sync and the autopilot digest. Called by src/instrumentation.ts. */
export async function POST(req: Request) {
  if (!checkJobsSecret(req.headers.get("x-jobs-secret"))) return new Response("forbidden", { status: 403 });
  const result = await runTick();
  return Response.json(result);
}
