import "server-only";
import postgres from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import * as schema from "./schema";

type DB = PostgresJsDatabase<typeof schema>;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as { appSql?: postgres.Sql };

function appSql() {
  if (!globalForDb.appSql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is required");
    globalForDb.appSql = postgres(url, { max: 10, onnotice: () => {} });
  }
  return globalForDb.appSql;
}

let instance: DB | undefined;
/**
 * Runtime database handle. Private tables are invisible unless accessed through withOrg().
 * Connects on first use, so `next build` runs without a database.
 */
export const db: DB = new Proxy({} as DB, {
  get(_, key) {
    instance ??= drizzle(appSql(), { schema });
    const value = Reflect.get(instance, key);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export type OrgContext = { orgId: string; userId: string };

/**
 * Runs fn inside a transaction where row-level security is scoped to one organization.
 * Every read or write of private data must go through here.
 */
export async function withOrg<T>(ctx: OrgContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.org_id', ${ctx.orgId}, true), set_config('app.user_id', ${ctx.userId}, true)`);
    return fn(tx);
  });
}

/** Scope for looking up a user's own memberships before an organization is chosen. */
export async function withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return fn(tx);
  });
}

export { schema };
