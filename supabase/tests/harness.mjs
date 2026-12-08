/**
 * Database tests without Docker: every migration runs in PGlite (Postgres compiled to
 * WebAssembly, in memory), with small stand-ins for what Supabase provides (the auth
 * schema, auth.uid(), the anon/authenticated roles and the Realtime publication).
 *
 *   q(label, sql)        must succeed          → ✅ / ❌ FAIL
 *   q(label, sql, true)  must be refused       → ✅ (blocked) / ❌ UNEXPECTED OK
 *   as(userId)           SQL prefix: act as that signed-in user (RLS applies)
 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

let failures = 0;
let checks = 0;

export async function setup() {
  const db = new PGlite();
  const q = async (label, sql, expectError = false) => {
    checks++;
    try {
      const r = await db.exec(sql);
      const rows = r.at(-1)?.rows;
      if (expectError) failures++;
      console.log(expectError ? '❌ UNEXPECTED OK' : '✅', label, rows?.length ? JSON.stringify(rows) : '');
      return rows;
    } catch (e) {
      if (!expectError) failures++;
      console.log(expectError ? '✅ (blocked)' : '❌ FAIL', label, '→', e.message);
    }
  };
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create publication supabase_realtime;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, is_anonymous boolean not null default false);
    create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users, provider text, identity_data jsonb, created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
    grant execute on function auth.uid() to authenticated, anon;
  `);
  const dir = path.join(ROOT, 'supabase/migrations');
  for (const f of fs.readdirSync(dir).sort()) {
    checks++;
    try {
      await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
    } catch (e) {
      failures++;
      console.log('❌ FAIL migration', f, '→', e.message);
    }
  }
  const as = (u) => `reset role; set role authenticated; select set_config('request.jwt.claim.sub', '${u}', false);`;
  return { db, q, as };
}

/** Adds a result checked in plain JavaScript (e.g. the parity test). */
export function check(ok, label, detail = '') {
  checks++;
  if (!ok) failures++;
  console.log(ok ? '✅' : '❌ FAIL', label, detail);
}

export function report() {
  console.log(`\n${checks - failures}/${checks} checks passed`);
  if (failures > 0) process.exitCode = 1;
}
