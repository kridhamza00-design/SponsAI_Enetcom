// Gmail reply sync against the real database, with Google's HTTP API stubbed.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import postgres from "postgres";
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
delete process.env.ANTHROPIC_API_KEY; // deterministic demo AI
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const admin = postgres(process.env.DATABASE_ADMIN_URL!, { max: 1, onnotice: () => {} });
let orgId = "", userId = "", eventId = "", prospectId = "", companyId = "";
const sent: { raw: string; threadId?: string }[] = [];
const enc = (s: string) => Buffer.from(s, "utf8").toString("base64url");
let inbox: { id: string; from: string; text: string; thread: string }[] = [];

function gmailStub(url: string, init?: RequestInit) {
  const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
  if (url.startsWith("https://oauth2.googleapis.com/token")) return j({ access_token: "at", expires_in: 3600 });
  const path = url.replace("https://gmail.googleapis.com/gmail/v1/users/me", "");
  if (path === "/profile") return j({ emailAddress: "club@gmail.com", historyId: "900" });
  if (path.startsWith("/history")) return j({ history: inbox.map((m) => ({ messagesAdded: [{ message: { id: m.id } }] })), historyId: "901" });
  if (path.startsWith("/messages?")) return j({ messages: inbox.map((m) => ({ id: m.id })) });
  if (path.startsWith("/threads/")) return j({ id: "t-1", messages: [{ id: "x", threadId: "t-1", payload: { headers: [{ name: "Message-ID", value: "<last@mail>" }] } }] });
  if (path === "/messages/send") { const b = JSON.parse(String(init?.body)); sent.push(b); return j({ id: `s${sent.length}`, threadId: b.threadId ?? "t-new" }); }
  const m = inbox.find((x) => path.startsWith(`/messages/${x.id}`));
  if (m) return j({ id: m.id, threadId: m.thread, labelIds: ["INBOX"], internalDate: String(Date.now()), payload: { mimeType: "text/plain", headers: [{ name: "From", value: m.from }, { name: "Subject", value: "Re: Partenariat" }], body: { data: enc(m.text) } } });
  return j({ error: "not stubbed " + path }, 404);
}

beforeAll(async () => {
  process.env.GOOGLE_CLIENT_ID = "cid"; process.env.GOOGLE_CLIENT_SECRET = "cs";
  vi.stubGlobal("fetch", vi.fn(async (u: string | URL, i?: RequestInit) => gmailStub(String(u), i)));
  const { encryptSecret } = await import("@/lib/crypto");
  [{ id: orgId }] = await admin`insert into organizations (name) values ('Sync Test Club') returning id`;
  [{ id: userId }] = await admin`insert into users (email, name, password_hash) values (${`sync-${Date.now()}@test.tn`}, 'Owner', 'x') returning id`;
  await admin`insert into memberships (organization_id, user_id, role) values (${orgId}, ${userId}, 'owner')`;
  [{ id: eventId }] = await admin`insert into events (organization_id, name, negotiation_mode, status) values (${orgId}, 'Sync Fest', 'autopilot', 'negotiation') returning id`;
  [{ id: companyId }] = await admin`insert into companies (name, sector) values ('Sync Sponsor SA', 'telecom') returning id`;
  [{ id: prospectId }] = await admin`insert into prospects (organization_id, event_id, company_id, stage, match, contact_email, first_contact_at, mandate)
    values (${orgId}, ${eventId}, ${companyId}, 'negotiation', '{}'::jsonb, 'sana@sponsor.tn', now(), ${admin.json({ maxDealValue: 1500, minPrice: 800, allowedConcessions: [], forbidden: [] })}) returning id`;
  await admin`insert into messages (organization_id, prospect_id, direction, kind, to_email, subject, body, content_hash, status, sent_at, thread_key)
    values (${orgId}, ${prospectId}, 'outbound', 'handshake', 'sana@sponsor.tn', 'Partenariat', 'Bonjour', 'h', 'sent', now() - interval '1 day', 't-1')`;
  await admin`insert into integrations (organization_id, provider, account, secret_enc, status, meta) values (${orgId}, 'gmail', 'club@gmail.com', ${encryptSecret(JSON.stringify({ refreshToken: "rt" }))}, 'active', ${admin.json({ historyId: "899" })})`;
});
afterAll(async () => {
  await admin`delete from organizations where id = ${orgId}`;
  await admin`delete from users where id = ${userId}`;
  await admin`delete from companies where id = ${companyId}`;
  await admin.end();
  vi.unstubAllGlobals();
});

describe("Gmail reply sync", () => {
  it("files a sponsor reply into its conversation and lets the autopilot answer within the mandate", async () => {
    inbox = [
      { id: "g1", from: "Sana <sana@sponsor.tn>", text: "Oui, nous sommes intéressés, avec plaisir.\n\nLe lun. 8 déc. 2026, Club a écrit :\n> Bonjour", thread: "t-1" },
      { id: "g2", from: "Stranger <who@else.tn>", text: "Spam offer", thread: "t-9" },
    ];
    const { syncGmail } = await import("@/server/jobs");
    const r = await syncGmail(orgId);
    expect(r).toMatchObject({ imported: 1, autoSent: 1, escalated: 0 });
    const inbound = await admin`select body, classification, provider_message_id from messages where prospect_id = ${prospectId} and direction = 'inbound'`;
    expect(inbound).toHaveLength(1);
    expect(inbound[0].body).toBe("Oui, nous sommes intéressés, avec plaisir.");
    expect(inbound[0].classification).toBe("interest");
    const ai = await admin`select status, sent_by_ai, thread_key from messages where prospect_id = ${prospectId} and direction = 'outbound' and sent_by_ai`;
    expect(ai).toMatchObject([{ status: "sent", sent_by_ai: true, thread_key: "t-1" }]);
    const raw = Buffer.from(sent[0].raw, "base64url").toString("utf8");
    expect(raw).toContain("In-Reply-To: <last@mail>");
    expect(raw).toMatch(/List-Unsubscribe: <http.+\/u\/.+>/);
    const [integ] = await admin`select meta, last_sync_at from integrations where organization_id = ${orgId}`;
    expect(integ.meta.historyId).toBe("901");
    expect(integ.last_sync_at).not.toBeNull();
  });

  it("does not import the same message twice", async () => {
    const { syncGmail } = await import("@/server/jobs");
    const r = await syncGmail(orgId);
    expect(r.imported).toBe(0);
  });

  it("hands back to the team when the sponsor mentions the contract", async () => {
    inbox = [{ id: "g3", from: "sana@sponsor.tn", text: "Merci. Notre service juridique doit relire le contrat avant signature.", thread: "t-1" }];
    const { syncGmail, runDigest } = await import("@/server/jobs");
    const r = await syncGmail(orgId);
    expect(r).toMatchObject({ imported: 1, autoSent: 0, escalated: 1 });
    const [draft] = await admin`select status, escalation_reason from messages where prospect_id = ${prospectId} and direction = 'outbound' and status = 'draft'`;
    expect(draft.escalation_reason).toBeTruthy();
    // Digest for today: forced, built from the same data, emailed to the owner from the connected mailbox.
    const before = sent.length;
    const tomorrow = new Date(Date.now() + 86_400_000);
    tomorrow.setUTCHours(10);
    const d = await runDigest(orgId, { now: tomorrow });
    expect(d!.content.sent).toHaveLength(1);
    expect(d!.content.escalated).toHaveLength(1);
    expect(d!.content.waiting).toHaveLength(1);
    expect(d!.emailedTo).toHaveLength(1);
    expect(sent.length).toBe(before + 1);
    const again = await runDigest(orgId, { now: tomorrow });
    expect(sent.length).toBe(before + 1);
    expect(again!.id).toBe(d!.id);
  });

  it("marks the mailbox for reconnection when Google revokes access", async () => {
    vi.stubGlobal("fetch", vi.fn(async (u: string | URL, i?: RequestInit) => String(u).includes("/token") ? new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }) : gmailStub(String(u), i)));
    (globalThis as unknown as { gmailTokens?: Map<string, unknown> }).gmailTokens?.clear();
    const { syncGmail } = await import("@/server/jobs");
    const r = await syncGmail(orgId);
    expect(r.error).toBe("auth");
    const [integ] = await admin`select status from integrations where organization_id = ${orgId}`;
    expect(integ.status).toBe("error");
  });
});
