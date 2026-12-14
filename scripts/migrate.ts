import { config } from "dotenv";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

config({ path: ".env.local", quiet: true });

async function main() {
  const url = process.env.DATABASE_ADMIN_URL;
  if (!url) throw new Error("DATABASE_ADMIN_URL is required");
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });
  // Local development convenience: let the runtime role log in with the password from DATABASE_URL.
  const appUrl = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
  if (appUrl && appUrl.username === "sponsai_app" && (process.env.NODE_ENV !== "production" || process.env.ALLOW_APP_ROLE_PASSWORD === "1")) {
    await sql.unsafe(`ALTER ROLE sponsai_app LOGIN PASSWORD '${decodeURIComponent(appUrl.password).replace(/'/g, "''")}'`);
  }
  console.log("Migrations applied");
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
