import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('designs enforce four private slots, allow updates at capacity and release deleted slots', async () => {
  const db = new PGlite();
  const alice = crypto.randomUUID(), bob = crypto.randomUUID();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema public,auth to anon,authenticated; insert into auth.users values('${alice}'),('${bob}');`);
    await db.exec(await readFile('supabase/migrations/202611020001_accounts.sql', 'utf8'));
    await db.exec(await readFile('supabase/migrations/202612030002_saved_designs.sql', 'utf8'));
    const asUser = async owner => {
      await db.exec('reset role');
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner]);
      await db.exec('set role authenticated');
    };
    const make = () => ({ schemaVersion: 1, id: crypto.randomUUID(), name: 'Design', template: 'landing', color: { schemaVersion: 1 }, typeface: { fontId: 'inter' }, forms: [{}] });
    const insert = (owner, doc) => db.query('insert into public.designs(owner_id,id,document) values($1,$2,$3)', [owner, doc.id, JSON.stringify(doc)]);
    await asUser(alice);
    const designs = Array.from({ length: 4 }, make);
    for (const doc of designs) await insert(alice, doc);
    await assert.rejects(insert(alice, make()), /up to four/);
    const updated = { ...designs[0], name: 'Renamed', template: 'dashboard', colorSettings: { spectrumVersion: 'oklch-anchored-tones-v2', roles: { text: { fixed: '#000000' } } }, headingTypeface: { fontId: 'arvo' }, typography: { body: { sizeToken: 'size-3', lineHeight: 1.6 }, headings: { weight: 700, letterSpacing: -0.025 } } };
    await db.query('update public.designs set document=$1 where id=$2', [updated, updated.id]);
    assert.deepEqual((await db.query('select document from public.designs where id=$1', [updated.id])).rows[0].document, updated);
    assert.equal((await db.query('select * from public.designs')).rows.length, 4);
    await assert.rejects(db.query('update public.designs set owner_id=$1', [bob]), /permission denied/);
    await assert.rejects(db.query('update public.designs set id=$1', [crypto.randomUUID()]), /permission denied/);
    await assert.rejects(db.query('update public.designs set document=$1 where id=$2', [{ ...updated, id: crypto.randomUUID() }, updated.id]), /check constraint/);
    await assert.rejects(db.query('select * from public.design_quotas'), /permission denied/);
    await assert.rejects(db.query('update public.design_quotas set saved_count=0'), /permission denied/);
    await assert.rejects(db.query('select public.nuance_design_quota()'), /permission denied/);
    await db.query('delete from public.designs where id=$1', [designs[3].id]);
    for (const patch of [{ name: '' }, { forms: [] }, { template: 'other' }, { color: null }, { typeface: {} }]) {
      await assert.rejects(insert(alice, { ...make(), ...patch }), /check constraint/);
    }
    await insert(alice, make());
    await assert.rejects(insert(alice, make()), /up to four/);
    await asUser(bob);
    assert.equal((await db.query('select * from public.designs')).rows.length, 0);
    await assert.rejects(insert(alice, make()), /row-level security/);
    assert.equal((await db.query('delete from public.designs returning id')).rows.length, 0);
    assert.equal((await db.query('update public.designs set document=$1 where id=$2 returning id', [updated, updated.id])).rows.length, 0);
    for (let i = 0; i < 4; i++) await insert(bob, make());
    await assert.rejects(insert(bob, make()), /up to four/);
    await db.exec('reset role');
    assert.equal((await db.query('select saved_count from public.design_quotas where owner_id=$1', [alice])).rows[0].saved_count, 4);
    await db.query('delete from auth.users where id=$1', [bob]);
    assert.equal((await db.query('select * from public.designs where owner_id=$1', [bob])).rows.length, 0);
    await db.exec('set role anon');
    await assert.rejects(db.query('select * from public.designs'), /permission denied/);
  } finally { await db.close(); }
});
