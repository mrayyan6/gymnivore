import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'
let db: PGlite

// The small part of a Supabase database that schema.sql relies on.
const SUPABASE_STUB = `
create role anon nologin; create role authenticated nologin;
create schema auth; create schema storage;
create table auth.users (id uuid primary key);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema public, auth, storage to anon, authenticated;
grant execute on all functions in schema auth, storage to anon, authenticated;
grant all on storage.objects to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
insert into auth.users values ('${A}'), ('${B}');
`

type Who = { sub?: string; aal?: string; amr?: unknown }
async function as<T = Record<string, unknown>>(who: Who, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(who)])
    await tx.exec(`set local role ${who.sub ? 'authenticated' : 'anon'}`)
    return (await tx.query<T>(sql, params)).rows
  })
}
const a2 = { sub: A, aal: 'aal2' }
const b2 = { sub: B, aal: 'aal2' }
const denied = /permission denied|row-level security|not allowed/

const SAMPLE: Record<string, string> = {
  user_settings: `insert into user_settings (display_name) values ('x')`,
  equipment: `insert into equipment (type, name) values ('leg_press', 'x')`,
  plan_items: `insert into plan_items (weekday, position, exercise_id, sets, rep_min, rep_max) values (1, 0, 'x', 3, 8, 10)`,
  focuses: `insert into focuses (month) values ('2027-01-01')`,
  workouts: `insert into workouts (id, local_date) values ('00000000-0000-4000-8000-0000000000f1', '2026-12-24')`,
  sets: `insert into sets (workout_id, local_date, exercise_id, set_no) values ('00000000-0000-4000-8000-0000000000f1', '2026-12-24', 'x', 1)`,
  foods: `insert into foods (name, kcal) values ('x', 100)`,
  food_entries: `insert into food_entries (local_date, name) values ('2026-12-24', 'x')`,
  body_logs: `insert into body_logs (local_date, weight_kg) values ('2026-12-24', 70)`,
  widget_snapshots: `insert into widget_snapshots (days) values ('{}')`,
  widget_tokens: `insert into widget_tokens (token_hash) values ('${'a'.repeat(64)}')`,
  activities: `insert into activities (local_date, kind, minutes) values ('2026-12-24', 'football', 60)`,
  my_exercises: `insert into my_exercises (name, muscle) values ('x', 'legs')`,
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(SUPABASE_STUB)
  await db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'))
  for (const sql of Object.values(SAMPLE)) await as(a2, sql)
}, 60_000)

describe('every table', () => {
  it('is covered by these tests and has row level security with the second factor rule', async () => {
    const { rows } = await db.query<{ name: string; rls: boolean; mfa: number }>(`
      select c.relname as name, c.relrowsecurity as rls,
        (select count(*)::int from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname and p.permissive = 'RESTRICTIVE') as mfa
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'`)
    expect(rows.map((r) => r.name).sort()).toEqual([...Object.keys(SAMPLE), 'usage_counters'].sort())
    for (const r of rows) expect(r, r.name).toMatchObject({ rls: true, mfa: 1 })
  })

  for (const table of Object.keys(SAMPLE)) {
    it(`${table}: only the owner with a second factor gets in`, async () => {
      expect(await as(a2, `select * from ${table}`)).toHaveLength(1)
      expect(await as(b2, `select * from ${table}`)).toHaveLength(0)
      expect(await as({ sub: A, aal: 'aal1' }, `select * from ${table}`)).toHaveLength(0)
      await expect(as({}, `select * from ${table}`)).rejects.toThrow(denied)
      await expect(as({ sub: B, aal: 'aal1' }, SAMPLE[table])).rejects.toThrow(denied)
      expect(await as(b2, `update ${table} set deleted = true returning user_id`)).toHaveLength(0)
      await expect(as(a2, `delete from ${table}`)).rejects.toThrow(denied)
      await expect(as(a2, `update ${table} set user_id = '${B}'`)).rejects.toThrow()
    })
  }

  it('refuses rows written in another person\'s name', async () => {
    await expect(as(b2, `insert into foods (user_id, name, kcal) values ('${A}', 'x', 1)`)).rejects.toThrow(denied)
    await expect(as(b2, SAMPLE.sets)).rejects.toThrow(/foreign key/)
  })
})

describe('fingerprint', () => {
  const amr = (...m: string[]) => m.map((method) => ({ method, timestamp: 1 }))
  it('opens your own data without a code, and nobody else\'s', async () => {
    expect(await as({ sub: A, aal: 'aal1', amr: amr('passkey') }, `select * from foods`)).toHaveLength(1)
    expect(await as({ sub: B, aal: 'aal1', amr: amr('passkey') }, `select * from foods`)).toHaveLength(0)
    expect((await as<{ ok: boolean }>({ sub: B, aal: 'aal1', amr: amr('passkey') }, `select claim_ai_call('coach') ok`))[0].ok).toBe(true)
  })
  it('does not accept a password alone or a claim in another shape', async () => {
    for (const methods of [amr('password'), amr('oauth', 'otp'), [], 'passkey', { method: 'password', note: 'passkey' }, null]) {
      expect(await as({ sub: A, aal: 'aal1', amr: methods }, `select * from foods`)).toHaveLength(0)
      await expect(as({ sub: A, aal: 'aal1', amr: methods }, `select claim_ai_call('food')`)).rejects.toThrow(denied)
    }
  })
})

describe('ai counter', () => {
  it('stops at the daily limit and cannot be edited by the user', async () => {
    const claim = async (who: Who, kind: string) => (await as<{ ok: boolean }>(who, `select claim_ai_call($1) ok`, [kind]))[0].ok
    const all = async (who: Who, kind: string) => { let n = 0; while (n < 200 && await claim(who, kind)) n++; return n }
    expect(await all(a2, 'food')).toBe(60)
    expect(await claim(a2, 'coach')).toBe(false)
    // One person running out leaves something for the others. Food and machine photos share one Gemini key, so they count together.
    expect(await all(b2, 'machine')).toBe(30)
    expect(await claim(b2, 'food')).toBe(false)
    // The Groq jobs are counted on their own.
    expect(await claim(b2, 'coach')).toBe(true)
    await expect(as(a2, `update usage_counters set count = 0`)).rejects.toThrow(denied)
    await expect(as({ sub: A, aal: 'aal1' }, `select claim_ai_call('food')`)).rejects.toThrow(denied)
    await expect(as({}, `select claim_ai_call('food')`)).rejects.toThrow(denied)
    await expect(as(a2, `select app_today()`)).rejects.toThrow(denied)
  })
})

describe('widget', () => {
  it('returns only the token owner\'s snapshot, and nothing once cancelled', async () => {
    const token = 'tokenA'.padEnd(48, 'x')
    const hash = createHash('sha256').update(token).digest('hex')
    // As the owner of the database, because users may not call app_today() themselves
    const { rows: [{ d }] } = await db.query<{ d: string }>(`select to_char(public.app_today(), 'YYYY-MM-DD') d`)
    await as(a2, `update widget_snapshots set days = $1`, [{ [d]: { workout: 'Back' } }])
    await as(b2, `insert into widget_snapshots (days) values ($1)`, [{ [d]: { workout: 'SECRET B' } }])
    await as(a2, `insert into widget_tokens (token_hash) values ($1)`, [hash])
    const read = async (t: string) => (await as<{ r: { workout: string } | null }>({}, `select widget_summary($1) r`, [t]))[0]?.r ?? null
    expect((await read(token))?.workout).toBe('Back')
    expect(await read(hash)).toBeNull()
    expect(await read('')).toBeNull()
    await as(a2, `update widget_tokens set deleted = true where token_hash = $1`, [hash])
    expect(await read(token)).toBeNull()
  })
})

describe('activities from the phone', () => {
  const token = 'tokenH'.padEnd(48, 'y'), hash = createHash('sha256').update(token).digest('hex')
  const send = async (t: string, rows: unknown) => (await as<{ ok: boolean }>({}, `select save_activities($1, $2) ok`, [t, JSON.stringify(rows)]))[0].ok
  const mine = (who: Who) => as<{ id: string; kind: string; minutes: string; deleted: boolean; updated_at: Date }>(who, `select * from activities where source = 'health' order by kind`)
  it('adds rows for the owner of the token only, once for each workout', async () => {
    const [{ d }] = await as<{ d: string }>(a2, `select current_date::text d`)
    const game = { key: 'game1', local_date: d, kind: 'football', minutes: 60, km: 5, steps: null, kcal: 500 }, steps = { key: `steps ${d}`, local_date: d, kind: 'steps', minutes: null, km: null, steps: 10000, kcal: null }
    expect(await send(token, [game])).toBe(false)
    await as(a2, `insert into widget_tokens (token_hash) values ($1)`, [hash])
    expect(await send(token, [game, steps, game])).toBe(true)
    const first = await mine(a2)
    expect(first.map((r) => r.kind)).toEqual(['football', 'steps']); expect(await mine(b2)).toHaveLength(0)
    // The same again changes nothing, so the app has nothing new to sync
    await send(token, [game, steps]); expect(await mine(a2)).toEqual(first)
    await send(token, [{ ...game, minutes: 65 }]); expect(Number((await mine(a2))[0].minutes)).toBe(65)
    await as(a2, `update activities set deleted = true where kind = 'football' and source = 'health'`)
    await send(token, [{ ...game, minutes: 70 }]); expect((await mine(a2))[0].deleted).toBe(true)
  })
  it('refuses wrong rows, old dates and a cancelled token', async () => {
    await expect(send(token, { key: 'x' })).rejects.toThrow(/bad rows/)
    await expect(send(token, [{ key: 'x', local_date: new Date().toISOString().slice(0, 10), kind: 'gym' }])).rejects.toThrow()
    const before = (await mine(a2)).length
    expect(await send(token, [{ key: 'old', local_date: '2020-01-01', kind: 'run', minutes: 10 }])).toBe(true); expect(await mine(a2)).toHaveLength(before)
    await as(a2, `update widget_tokens set deleted = true where token_hash = $1`, [hash]); expect(await send(token, [])).toBe(false)
    await expect(as({}, `select * from activities`)).rejects.toThrow(denied)
  })
})

describe('photos', () => {
  it('keeps each person inside their own folder', async () => {
    await as(a2, `insert into storage.objects (bucket_id, name) values ('photos', '${A}/m/1.jpg')`)
    expect(await as(a2, `select * from storage.objects`)).toHaveLength(1)
    expect(await as(b2, `select * from storage.objects`)).toHaveLength(0)
    expect(await as({}, `select * from storage.objects`)).toHaveLength(0)
    expect(await as({ sub: A, aal: 'aal1' }, `select * from storage.objects`)).toHaveLength(0)
    await expect(as(b2, `insert into storage.objects (bucket_id, name) values ('photos', '${A}/m/2.jpg')`)).rejects.toThrow(denied)
  })
})
