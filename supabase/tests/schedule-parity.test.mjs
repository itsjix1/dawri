// The schedule maths exists twice: in TypeScript (the app, src/features/maintenance/schedule.ts)
// and in SQL (next_due_after_completion(), used when a technician finishes a job).
// This compares both on 2,000 random cases: every template, done dates, odometers and "today"s.
import { check, setup } from './harness.mjs';

const { nextDueAfterCompletion } = await import('../../src/features/maintenance/schedule.ts');

console.log('--- schedule maths: TypeScript vs SQL ---');
const { db } = await setup();
const templates = (await db.query('select * from public.maintenance_templates')).rows;
const iso = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : d);
let seed = 42; // fixed seed: the same cases every run
const rnd = (n) => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed % n;
};
const addDays = (s, n) => {
  const d = new Date(s + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

let mismatches = 0;
const CASES = 2000;
for (let i = 0; i < CASES; i++) {
  const tpl = templates[rnd(templates.length)];
  const today = addDays('2025-01-01', rnd(1200));
  const done = addDays(today, -rnd(500));
  const odometer = tpl.asset_type === 'car' ? 50000 + rnd(150000) : null;
  const doneKm = tpl.asset_type === 'car' && rnd(4) > 0 ? Math.max(0, (odometer ?? 0) - rnd(20000)) : null;
  const ts = nextDueAfterCompletion(tpl, { date: done, km: doneKm }, { today, odometerKm: odometer });
  const sql = (
    await db.query('select due_date, due_km from public.next_due_after_completion($1, $2, $3, $4, $5)', [
      tpl.id,
      done,
      doneKm,
      today,
      odometer,
    ])
  ).rows[0];
  const same =
    (ts.dueDate ?? null) === (sql.due_date ? iso(sql.due_date) : null) && (ts.dueKm ?? null) === (sql.due_km ?? null);
  if (!same && mismatches++ < 5) console.log('MISMATCH', tpl.code, { today, done, doneKm, odometer }, ts, sql);
}
check(mismatches === 0, `TypeScript and SQL agree on ${CASES} random cases`, mismatches ? `(${mismatches} mismatches)` : '');
