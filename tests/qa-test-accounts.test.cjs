require('../scripts/register-ts.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const Module = require('node:module')
const { PGlite } = require('@electric-sql/pglite')

const OWNER = '00000000-0000-4000-8000-000000000001'
const TESTER = '00000000-0000-4000-8000-000000000002'
const OTHER = '00000000-0000-4000-8000-000000000003'
const GOOGLE_STUDENT = '00000000-0000-4000-8000-000000000004'
const LINKED_STUDENT = '00000000-0000-4000-8000-000000000005'
const UNVERIFIED_STUDENT = '00000000-0000-4000-8000-000000000006'
const ADMIN_USER = '00000000-0000-4000-8000-000000000007'
const INVITED_USER = '00000000-0000-4000-8000-000000000008'
const SSO_USER = '00000000-0000-4000-8000-000000000009'

test('isolated-qa helpers separate synthetic creation from owner account designation', () => {
  const prevIso = process.env.TESTCRAFT_ISOLATED_QA
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const prevEnv = process.env.NODE_ENV
  try {
    process.env.NODE_ENV = 'production'
    delete process.env.TESTCRAFT_ISOLATED_QA
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
    delete require.cache[require.resolve('../src/lib/admin/isolated-qa.ts')]
    const qa = require('../src/lib/admin/isolated-qa.ts')
    assert.equal(qa.isolatedQA(), false)
    assert.equal(qa.canDesignateTestAccount(), true)

    process.env.TESTCRAFT_ISOLATED_QA = 'testcraft-qa52'
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:56321'
    assert.equal(qa.isolatedQA(), true)
    assert.equal(qa.canDesignateTestAccount(), true)
  } finally {
    if (prevIso === undefined) delete process.env.TESTCRAFT_ISOLATED_QA
    else process.env.TESTCRAFT_ISOLATED_QA = prevIso
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl
    if (prevEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevEnv
    delete require.cache[require.resolve('../src/lib/admin/isolated-qa.ts')]
  }
})

test('testDesignationReason returns exact localized reasons instead of generic errors', () => {
  const { testDesignationReason } = require('../src/lib/admin/test-account-reasons.ts')
  for (const reason of [
    'not_found',
    'owner',
    'admin',
    'former_admin',
    'invited',
    'sso',
    'already_designated',
    'unverified',
  ]) {
    const en = testDesignationReason(reason, 'en')
    const ar = testDesignationReason(reason, 'ar')
    assert.ok(en.length > 10 && !en.includes('Unavailable for test designation'), reason)
    assert.ok(ar.length > 10 && !ar.includes('غير متاح للتعيين كحساب اختبار'), reason)
  }
})

test('test-accounts API enforces origin, owner role, TEST confirmation, exact reasons, and create isolation', async () => {
  const load = Module._load
  const prevIso = process.env.TESTCRAFT_ISOLATED_QA
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  let currentUser = null
  let currentRole = 'tester'
  let isOwner = false
  let designated = false
  let deletedAuthId = null
  const rpcCalls = []

  const serviceDb = {
    auth: {
      admin: {
        createUser: async ({ email }) => ({ data: { user: { id: OTHER, email } }, error: null }),
        deleteUser: async (id) => {
          deletedAuthId = id
          return { data: {}, error: null }
        },
      },
    },
    rpc: async (fn, params) => {
      rpcCalls.push({ fn, params })
      if (fn !== 'qa_accounts') return { data: null, error: { message: 'unexpected' } }
      if (!isOwner) return { data: { error: 'forbidden' }, error: null }
      if (params.p_action === 'list') {
        return {
          data: {
            accounts: designated ? [{ id: TESTER, name: 'bench-tester', email: 'student@gmail.com' }] : [],
            history: [],
          },
          error: null,
        }
      }
      if (params.p_action === 'lookup') {
        if (params.p_confirmation === 'student@gmail.com' && !designated) {
          return { data: { id: TESTER, name: 'bench-tester', email: 'student@gmail.com' }, error: null }
        }
        if (params.p_confirmation === 'student@gmail.com' && designated) {
          return { data: { error: 'ineligible', reason: 'already_designated' }, error: null }
        }
        return { data: { error: 'protected', reason: 'admin' }, error: null }
      }
      if (params.p_action === 'designate') {
        if (params.p_target === TESTER && params.p_confirmation === 'TEST') {
          designated = true
          return { data: { ok: true }, error: null }
        }
        return { data: { error: 'protected', reason: 'admin' }, error: null }
      }
      if (params.p_action === 'create') {
        designated = true
        return { data: { ok: true }, error: null }
      }
      if (params.p_action === 'preview') {
        return { data: { ticket: OWNER, counts: { lesson_progress: 1 }, email: 'student@gmail.com' }, error: null }
      }
      if (params.p_action === 'execute' && params.p_operation === 'delete') {
        return { data: { reserved: true }, error: null }
      }
      if (params.p_action === 'verify' && deletedAuthId === TESTER) {
        return { data: { ok: true }, error: null }
      }
      return { data: { error: 'invalid' }, error: null }
    },
  }

  try {
    Module._load = function (name, parent, ...rest) {
      if (name === '@/lib/supabase/server') {
        return {
          createClient: async () => ({
            auth: { getUser: async () => ({ data: { user: currentUser }, error: null }) },
            from: () => ({
              select() { return this },
              eq() { return this },
              single: async () => ({ data: { role: currentRole }, error: null }),
            }),
          }),
        }
      }
      if (name === '@/lib/supabase/service') {
        return { createServiceClient: () => serviceDb }
      }
      return load.call(this, name, parent, ...rest)
    }

    delete require.cache[require.resolve('../src/lib/auth/api-auth.ts')]
    delete require.cache[require.resolve('../src/lib/admin/isolated-qa.ts')]
    delete require.cache[require.resolve('../src/app/api/admin/test-accounts/route.ts')]
    const route = require('../src/app/api/admin/test-accounts/route.ts')

    const post = (body, origin = 'http://localhost:3000') =>
      route.POST(
        new Request('http://localhost:3000/api/admin/test-accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(origin ? { origin } : {}) },
          body: JSON.stringify(body),
        }),
      )

    process.env.TESTCRAFT_ISOLATED_QA = ''
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://gpqebvkpvdrcqvucbjgr.supabase.co'

    // Security gates: missing origin, foreign origin, unauthenticated, tester, non-owner admin
    assert.equal((await post({ action: 'lookup', email: 'student@gmail.com' }, '')).status, 403)
    assert.equal((await post({ action: 'lookup', email: 'student@gmail.com' }, 'https://evil.example')).status, 403)
    assert.equal((await post({ action: 'lookup', email: 'student@gmail.com' })).status, 401)

    currentUser = { id: TESTER }
    assert.equal((await post({ action: 'lookup', email: 'student@gmail.com' })).status, 403)

    currentUser = { id: OTHER }
    currentRole = 'admin'
    isOwner = false
    assert.equal((await post({ action: 'lookup', email: 'student@gmail.com' })).status, 403)

    // Switch to verified Owner outside isolatedQA
    currentUser = { id: OWNER }
    currentRole = 'admin'
    isOwner = true

    // Quick synthetic creation must stay blocked outside isolatedQA
    assert.equal((await post({ action: 'create', password: 'StrongPassword123!' })).status, 403)

    // Lookup and Designate work for Owner outside isolatedQA using simplified TEST confirmation
    const lookupRes = await post({ action: 'lookup', email: 'student@gmail.com' })
    assert.equal(lookupRes.status, 200)
    assert.equal((await lookupRes.json()).id, TESTER)

    // Old UUID-based confirmation or wrong confirmation is rejected
    assert.equal(
      (await post({ action: 'designate', id: TESTER, email: 'student@gmail.com', confirmation: 'WRONG' })).status,
      400,
    )
    assert.equal(
      (await post({ action: 'designate', id: TESTER, email: 'student@gmail.com', confirmation: 'TEST ' + TESTER })).status,
      400,
    )

    // Protected account returns exact reason
    const protectedRes = await post({
      action: 'designate',
      id: OTHER,
      email: 'admin@gmail.com',
      confirmation: 'TEST',
    })
    assert.equal(protectedRes.status, 403)
    assert.equal((await protectedRes.json()).reason, 'admin')

    // Valid designation succeeds with TEST
    const desRes = await post({
      action: 'designate',
      id: TESTER,
      email: 'student@gmail.com',
      confirmation: 'TEST',
    })
    assert.equal(desRes.status, 200)
    assert.equal((await desRes.json()).ok, true)
    assert.equal(designated, true)

    // Already-designated lookup returns exact reason
    const dupRes = await post({ action: 'lookup', email: 'student@gmail.com' })
    assert.equal(dupRes.status, 409)
    assert.equal((await dupRes.json()).reason, 'already_designated')

    // Delete flow still enforces DELETE confirmation and calls auth.admin.deleteUser + verify RPC
    const delRes = await post({
      action: 'execute',
      operation: 'delete',
      id: TESTER,
      ticket: OWNER,
      confirmation: 'DELETE',
    })
    assert.equal(delRes.status, 200)
    assert.equal(deletedAuthId, TESTER)

    // Create succeeds only when isolatedQA is explicitly enabled
    process.env.TESTCRAFT_ISOLATED_QA = 'testcraft-qa52'
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:56321'
    const createRes = await post({ action: 'create', password: 'StrongPassword123!' })
    assert.equal(createRes.status, 200)
    assert.equal((await createRes.json()).ok, true)
    assert.ok(rpcCalls.some((c) => c.params.p_action === 'designate' && c.params.p_confirmation === 'TEST'))
  } finally {
    Module._load = load
    if (prevIso === undefined) delete process.env.TESTCRAFT_ISOLATED_QA
    else process.env.TESTCRAFT_ISOLATED_QA = prevIso
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl
    delete require.cache[require.resolve('../src/lib/auth/api-auth.ts')]
    delete require.cache[require.resolve('../src/lib/admin/isolated-qa.ts')]
    delete require.cache[require.resolve('../src/app/api/admin/test-accounts/route.ts')]
  }
})

test('qa_accounts SQL designates OAuth/email students with progress, protects privileged accounts, and preserves data until reset', async () => {
  const pg = new PGlite()
  const exec = (file) => pg.exec(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  const rpc = async (actor, action, extra = {}) =>
    (
      await pg.query('select public.qa_accounts($1,$2,$3,$4,$5,$6) r', [
        actor,
        action,
        extra.target ?? null,
        extra.operation ?? null,
        extra.ticket ?? null,
        extra.confirmation ?? null,
      ])
    ).rows[0].r

  try {
    const migrations = fs
      .readdirSync('supabase/migrations')
      .filter((n) => Number(n.slice(0, 3)) >= 20 && n < '20261214090000_admin_workspace.sql')
      .sort()
      .map((n) => 'supabase/migrations/' + n)
    for (const file of [
      'tests/fixtures/database.sql',
      'tests/fixtures/curriculum-deletion-progress.sql',
      ...migrations,
      'tests/fixtures/student-perf.sql',
      'tests/fixtures/student-account.sql',
    ]) {
      await exec(file)
    }
    await pg.exec(
      "create type public.user_role as enum ('tester','admin'); alter table profiles alter role type public.user_role using role::public.user_role",
    )
    await exec('supabase/migrations/20261214090000_admin_workspace.sql')
    await exec('tests/fixtures/admin-access.sql')
    const challengeFixture = fs.readFileSync('tests/fixtures/student-challenge-hub.sql', 'utf8')
    await pg.exec(challengeFixture.slice(0, challengeFixture.indexOf('delete from public.challenge_attempts')))
    await pg.exec('alter table public.challenge_progress add column if not exists current_attempt_id uuid;')
    await pg.exec(`
      create schema if not exists storage;
      create table if not exists auth.identities(id uuid primary key default gen_random_uuid(), user_id uuid not null, provider text not null);
      create table if not exists auth.sessions(id uuid primary key default gen_random_uuid(), user_id uuid not null);
      create table if not exists auth.refresh_tokens(id bigserial primary key, user_id text);
      create table if not exists auth.flow_state(id uuid primary key default gen_random_uuid(), user_id uuid, linking_target_id uuid);
      create table if not exists auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid not null);
      create table if not exists auth.mfa_challenges(id uuid primary key default gen_random_uuid(), factor_id uuid not null);
      create table if not exists auth.mfa_amr_claims(id uuid primary key default gen_random_uuid(), session_id uuid not null);
      create table if not exists auth.one_time_tokens(id uuid primary key default gen_random_uuid(), user_id uuid not null);
      alter table auth.users add column if not exists deleted_at timestamptz, add column if not exists is_sso_user boolean default false, add column if not exists created_at timestamptz default now();
      create table if not exists storage.buckets(id text primary key, owner uuid, owner_id text);
      create table if not exists storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text);
      create table if not exists storage.s3_multipart_uploads(id text primary key, owner_id text);
      create table if not exists storage.s3_multipart_uploads_parts(id text primary key, owner_id text);
    `)
    await exec('supabase/migrations/20261214120000_qa_accounts.sql')
    await exec('supabase/migrations/20261214153000_qa_lifecycle.sql')
    await exec('supabase/migrations/20261215143000_qa_oauth_and_reasons.sql')

    // Create diverse synthetic accounts:
    // - GOOGLE_STUDENT: Google OAuth student on @students.hebron.edu with historical progress, assessment, badge
    // - LINKED_STUDENT: Email + Google linked student on @gmail.com with old created_at
    // - UNVERIFIED_STUDENT: Unverified email student
    // - ADMIN_USER: Administrator
    // - INVITED_USER: Invited account
    // - SSO_USER: Enterprise SSO student
    await pg.exec(`
      insert into auth.users(id, email, email_confirmed_at, invited_at, is_sso_user, created_at) values
        ('${GOOGLE_STUDENT}', '22210196@students.hebron.edu', now(), null, false, '2026-07-01T00:00:00Z'),
        ('${LINKED_STUDENT}', 'personal.tester@gmail.com', now(), null, false, '2026-07-03T00:00:00Z'),
        ('${UNVERIFIED_STUDENT}', 'pending@example.com', null, null, false, now()),
        ('${ADMIN_USER}', 'moderator@testcraft.org', now(), null, false, now()),
        ('${INVITED_USER}', 'invited@testcraft.org', now(), now(), false, now()),
        ('${SSO_USER}', 'corp@enterprise.com', now(), null, true, now());
      update public.profiles set role='admin' where id='${ADMIN_USER}';
      insert into auth.identities(user_id, provider) values
        ('${TESTER}', 'email'),
        ('${OTHER}', 'email'),
        ('${GOOGLE_STUDENT}', 'google'),
        ('${LINKED_STUDENT}', 'email'),
        ('${LINKED_STUDENT}', 'google'),
        ('${SSO_USER}', 'sso:okta');

      insert into lesson_progress(user_id, lesson_id, status, completed_at)
        select '${GOOGLE_STUDENT}', id, 'completed', now() from lessons limit 1 on conflict do nothing;
      insert into lesson_progress(user_id, lesson_id, status, completed_at)
        select '${OTHER}', id, 'completed', now() from lessons limit 1 on conflict do nothing;
      insert into assessment_versions(assessment_id, version, context, sheet, coverage)
        select id, 1, '{}', '{"tasks":[]}', 'qa' from module_assessments where module_id = md5('module1-1')::uuid on conflict do nothing;
      insert into assessment_attempts(assessment_id, version, user_id, request_id, total, earned, pending)
        select id, 1, '${GOOGLE_STUDENT}', gen_random_uuid(), 20, 18, 0 from module_assessments where module_id = md5('module1-1')::uuid;
      insert into user_badges(user_id, badge_id, earned_at)
        select '${GOOGLE_STUDENT}', id, now() from badges limit 1 on conflict do nothing;
    `)

    // Non-owner cannot lookup or list
    assert.equal((await rpc(TESTER, 'list')).error, 'forbidden')
    assert.equal((await rpc(ADMIN_USER, 'list')).error, 'forbidden')
    assert.equal((await rpc(ADMIN_USER, 'lookup', { confirmation: 'personal.tester@gmail.com' })).error, 'forbidden')

    // Exact reasons returned for protected / ineligible accounts
    assert.deepEqual(await rpc(OWNER, 'lookup', { confirmation: 'fixture1@example.test' }), {
      error: 'protected',
      reason: 'owner',
    })
    assert.deepEqual(await rpc(OWNER, 'lookup', { confirmation: 'moderator@testcraft.org' }), {
      error: 'protected',
      reason: 'admin',
    })
    assert.deepEqual(await rpc(OWNER, 'lookup', { confirmation: 'pending@example.com' }), {
      error: 'ineligible',
      reason: 'unverified',
    })
    assert.deepEqual(await rpc(OWNER, 'lookup', { confirmation: 'invited@testcraft.org' }), {
      error: 'protected',
      reason: 'invited',
    })
    assert.deepEqual(await rpc(OWNER, 'lookup', { confirmation: 'corp@enterprise.com' }), {
      error: 'protected',
      reason: 'sso',
    })
    assert.deepEqual(await rpc(OWNER, 'lookup', { confirmation: 'nobody@example.com' }), {
      error: 'ineligible',
      reason: 'not_found',
    })

    // Promote and demote OTHER -> OTHER becomes former_admin and permanently protected
    await pg.query("select public.admin_access($1, 'promote', $2)", [OWNER, JSON.stringify({ id: OTHER })])
    await pg.query("select public.admin_access($1, 'revoke', $2)", [OWNER, JSON.stringify({ id: OTHER })])
    assert.deepEqual(await rpc(OWNER, 'lookup', { confirmation: 'fixture3@example.test' }), {
      error: 'protected',
      reason: 'former_admin',
    })
    assert.equal((await rpc(OWNER, 'designate', { target: OTHER, confirmation: 'TEST' })).reason, 'former_admin')

    // 1. New email student (TESTER) is eligible and designates with TEST
    const emailStudent = await rpc(OWNER, 'lookup', { confirmation: '  FIXTURE2@example.test ' })
    assert.equal(emailStudent.id, TESTER)
    assert.equal((await rpc(OWNER, 'designate', { target: TESTER, confirmation: 'wrong' })).reason, 'confirmation_required')
    assert.equal((await rpc(OWNER, 'designate', { target: TESTER, confirmation: 'TEST' })).ok, true)

    // Capture GOOGLE_STUDENT counts before designation
    const countFor = async (table) =>
      (await pg.query('select count(*)::int n from ' + table + ' where user_id=$1', [GOOGLE_STUDENT])).rows[0].n
    const preLessons = await countFor('lesson_progress')
    const preAttempts = await countFor('assessment_attempts')
    const preBadges = await countFor('user_badges')
    assert.ok(preLessons >= 1 && preAttempts >= 1 && preBadges >= 1)

    // 2. Existing Google OAuth student with progress/attempts/badges & non-gmail domain is eligible!
    const googleFound = await rpc(OWNER, 'lookup', { confirmation: '22210196@students.hebron.edu' })
    assert.equal(googleFound.id, GOOGLE_STUDENT)
    assert.equal((await rpc(OWNER, 'designate', { target: GOOGLE_STUDENT, confirmation: 'TEST' })).ok, true)

    // 3. Email + Google linked student on @gmail.com is eligible!
    const linkedFound = await rpc(OWNER, 'lookup', { confirmation: 'personal.tester@gmail.com' })
    assert.equal(linkedFound.id, LINKED_STUDENT)
    assert.equal((await rpc(OWNER, 'designate', { target: LINKED_STUDENT, confirmation: 'TEST' })).ok, true)

    // Already designated returns already_designated
    assert.deepEqual(await rpc(OWNER, 'lookup', { confirmation: '22210196@students.hebron.edu' }), {
      error: 'ineligible',
      reason: 'already_designated',
    })

    // Designation MUST NOT reset or delete GOOGLE_STUDENT's existing progress, attempts, or badges!
    assert.equal(await countFor('lesson_progress'), preLessons)
    assert.equal(await countFor('assessment_attempts'), preAttempts)
    assert.equal(await countFor('user_badges'), preBadges)

    // Listed accounts contain all 3 designated accounts
    const listed = await rpc(OWNER, 'list')
    assert.equal(listed.accounts.length, 3)

    const otherLessonsBefore = (
      await pg.query('select count(*)::int n from lesson_progress where user_id=$1', [OTHER])
    ).rows[0].n
    assert.ok(otherLessonsBefore >= 1)

    // Resetting GOOGLE_STUDENT clears only GOOGLE_STUDENT's progress, preserving OTHER's progress!
    const preview = await rpc(OWNER, 'preview', { target: GOOGLE_STUDENT, operation: 'reset' })
    assert.ok(preview.ticket)
    assert.equal(preview.counts.lesson_progress, preLessons)
    assert.equal(preview.counts.assessment_attempts, preAttempts)
    assert.equal(preview.counts.user_badges, preBadges)
    const reset = await rpc(OWNER, 'execute', {
      target: GOOGLE_STUDENT,
      operation: 'reset',
      ticket: preview.ticket,
      confirmation: 'RESET',
    })
    assert.equal(reset.ok, true)
    assert.equal(
      (await pg.query('select count(*)::int n from lesson_progress where user_id=$1', [GOOGLE_STUDENT])).rows[0].n,
      0,
    )
    assert.equal(
      (await pg.query('select count(*)::int n from lesson_progress where user_id=$1', [OTHER])).rows[0].n,
      otherLessonsBefore,
    )

    // Verify Google OAuth student is also eligible for delete preview (no false 'shared' block from auth.identities)
    const deletePreview = await rpc(OWNER, 'preview', { target: GOOGLE_STUDENT, operation: 'delete' })
    assert.ok(deletePreview.ticket)
    assert.equal(deletePreview.counts.identities, 1)
  } finally {
    await pg.close()
  }
})
