// Row-level security: two organizations can never read or write each other's private data.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

const admin = postgres(process.env.DATABASE_ADMIN_URL!, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
let orgA = "", orgB = "", eventB = "";

async function asOrg<T>(org: string, fn: (sql: postgres.TransactionSql) => Promise<T>) {
  return app.begin(async (sql) => { await sql`select set_config('app.org_id', ${org}, true)`; return fn(sql); }) as Promise<T>;
}

beforeAll(async () => {
  [{ id: orgA }] = await admin`insert into organizations (name) values ('Test A') returning id`;
  [{ id: orgB }] = await admin`insert into organizations (name) values ('Test B') returning id`;
  [{ id: eventB }] = await admin`insert into events (organization_id, name) values (${orgB}, 'Secret B') returning id`;
});
afterAll(async () => {
  await admin`delete from organizations where id in (${orgA}, ${orgB})`;
  await admin.end(); await app.end();
});

describe("isolation between organizations", () => {
  it("hides another org's events, even by direct id", async () => {
    const rows = await asOrg(orgA, (sql) => sql`select id from events where id = ${eventB}`);
    expect(rows).toHaveLength(0);
    const own = await asOrg(orgB, (sql) => sql`select id from events where id = ${eventB}`);
    expect(own).toHaveLength(1);
  });
  it("cannot update another org's rows", async () => {
    const res = await asOrg(orgA, (sql) => sql`update events set name = 'hacked' where id = ${eventB}`);
    expect(res.count).toBe(0);
  });
  it("cannot insert rows into another org", async () => {
    await expect(asOrg(orgA, (sql) => sql`insert into events (organization_id, name) values (${orgB}, 'x')`)).rejects.toThrow(/row-level security/);
  });
  it("sees nothing without an organization context", async () => {
    const rows = await app`select id from events`;
    expect(rows).toHaveLength(0);
  });
});
