// Public dossier links: the runtime role reads one approved dossier through a valid token, and nothing else.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

const admin = postgres(process.env.DATABASE_ADMIN_URL!, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
let org = "";
const content = { title: "T", intro: "", whyYou: "", audience: "", mutualBenefits: [], options: [], activation: [], limits: [], questions: [], nextSteps: "" };

beforeAll(async () => {
  [{ id: org }] = await admin`insert into organizations (name) values ('Share test') returning id`;
  const [{ id: ev }] = await admin`insert into events (organization_id, name) values (${org}, 'Ev') returning id`;
  const [{ id: co }] = await admin`insert into companies (organization_id, name, sector) values (${org}, 'Co', 'x') returning id`;
  const [{ id: p }] = await admin`insert into prospects (organization_id, event_id, company_id, match) values (${org}, ${ev}, ${co}, '{}') returning id`;
  const dv = async (version: number, status: string) =>
    (await admin`insert into dossier_versions (organization_id, prospect_id, version, content, status, brief_version, qualification_version, content_hash)
      values (${org}, ${p}, ${version}, ${admin.json(content)}, ${status}, 1, 1, 'h') returning id`)[0].id;
  const sent = await dv(1, "sent"), draft = await dv(2, "draft");
  const link = (dossier: string, token: string, expires: string, revoked: string | null = null) =>
    admin`insert into share_links (organization_id, dossier_version_id, token, expires_at, revoked_at) values (${org}, ${dossier}, ${token}, ${expires}, ${revoked})`;
  await link(sent, "share-test-ok", "2999-01-01");
  await link(sent, "share-test-expired", "2000-01-01");
  await link(sent, "share-test-revoked", "2999-01-01", "2020-01-01");
  await link(draft, "share-test-draft", "2999-01-01");
});
afterAll(async () => {
  await admin`delete from organizations where id = ${org}`;
  await admin.end(); await app.end();
});

const read = (token: string) => app`select * from public_dossier_by_token(${token})`;

describe("public dossier by token", () => {
  it("serves a sent dossier through a valid link, with no organization context", async () => {
    const rows = await read("share-test-ok");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ company_name: "Co", event_name: "Ev", currency: "TND", version: 1 });
  });
  it("refuses expired, revoked, draft and unknown links", async () => {
    for (const t of ["share-test-expired", "share-test-revoked", "share-test-draft", "share-test-nope"]) expect(await read(t)).toHaveLength(0);
  });
  it("keeps the tables themselves closed to the runtime role", async () => {
    expect(await app`select id from share_links`).toHaveLength(0);
    expect(await app`select id from dossier_versions`).toHaveLength(0);
  });
});
