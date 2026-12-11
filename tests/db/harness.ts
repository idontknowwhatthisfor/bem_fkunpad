import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const root = join(__dirname, "..", "..");

/** Fresh database: Supabase stub + every migration + seed. */
export async function freshDb() {
  const db = await PGlite.create({ extensions: { pgcrypto, pg_trgm, btree_gist } });
  await db.exec(readFileSync(join(__dirname, "supabase-stub.sql"), "utf8"));
  const dir = join(root, "supabase", "migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(root, "supabase", "seed.sql"), "utf8"));
  return db;
}

/** Run fn as a Supabase request: role authenticated (or anon) with auth.uid() = authId. Rolled back. */
export async function as<T>(db: PGlite, authId: string | null, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  let result!: T;
  let failure: unknown;
  await db
    .transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [authId ?? ""]);
      await tx.exec(`set local role ${authId ? "authenticated" : "anon"}`);
      try {
        result = await fn(tx);
      } catch (e) {
        failure = e;
      }
      await tx.rollback();
    })
    .catch(() => {});
  if (failure) throw failure;
  return result;
}

export async function one<T = Record<string, unknown>>(tx: Transaction | PGlite, sql: string, params: unknown[] = []) {
  const r = await tx.query<T>(sql, params);
  return r.rows[0];
}

/** Like `as`, but commits: for multi-step workflows. Returns the first row. */
export async function act<T = Record<string, unknown>>(db: PGlite, authId: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [authId]);
    await tx.exec(`set local role authenticated`);
    return (await tx.query<T>(sql, params)).rows[0];
  });
}
