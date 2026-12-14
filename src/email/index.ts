import "server-only";
import { eq, and } from "drizzle-orm";
import { schema as s, type Tx } from "@/db";
import { mockMailer, type Mailer } from "./mailer";
import { gmailMailer } from "./gmail";

/** Picks the organization's connected mailbox, or the demo outbox. */
export async function getMailer(tx: Tx, orgId: string): Promise<{ mailer: Mailer; from: string | null }> {
  const [g] = await tx.select().from(s.integrations).where(and(eq(s.integrations.organizationId, orgId), eq(s.integrations.provider, "gmail"), eq(s.integrations.status, "active")));
  if (g?.secretEnc && g.account) return { mailer: gmailMailer(g.secretEnc, g.account), from: g.account };
  return { mailer: mockMailer, from: null };
}
