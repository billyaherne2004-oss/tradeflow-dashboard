begin;

select plan(15);

create temporary table tradeflow_rls_test_ids (
  user_a uuid not null,
  user_b uuid not null,
  business_a uuid not null,
  business_b uuid not null
) on commit drop;

insert into tradeflow_rls_test_ids
select gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid();

grant select on tradeflow_rls_test_ids to authenticated;

create or replace function pg_temp.try_save_workspace(
  p_business_id uuid,
  p_expected_version bigint
)
returns text
language plpgsql
security invoker
set search_path = ''
as $test$
begin
  perform *
  from public.save_workspace(
    p_business_id,
    jsonb_build_object('enquiries', '[]'::jsonb),
    p_expected_version
  );
  return '00000';
exception when others then
  return sqlstate;
end;
$test$;

grant execute on function pg_temp.try_save_workspace(uuid,bigint) to authenticated;

create or replace function pg_temp.try_rename_business(p_business_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $test$
declare
  v_rows integer;
begin
  update public.businesses
  set name = 'Unauthorized rename attempt'
  where id = p_business_id;
  get diagnostics v_rows = row_count;
  return v_rows;
end;
$test$;

grant execute on function pg_temp.try_rename_business(uuid) to authenticated;


insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  is_super_admin, is_sso_user, is_anonymous
)
select user_a, 'authenticated', 'authenticated',
       'tradeflow-rls-a-' || user_a::text || '@example.invalid',
       'test-only-no-login', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
       now(), now(), false, false, false
from tradeflow_rls_test_ids
union all
select user_b, 'authenticated', 'authenticated',
       'tradeflow-rls-b-' || user_b::text || '@example.invalid',
       'test-only-no-login', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
       now(), now(), false, false, false
from tradeflow_rls_test_ids;

insert into public.businesses (id, name, business_type, currency, vat_registered, owner_user_id)
select business_a, 'RLS Test Business A', 'Other service business', 'GBP', false, user_a
from tradeflow_rls_test_ids
union all
select business_b, 'RLS Test Business B', 'Other service business', 'GBP', false, user_b
from tradeflow_rls_test_ids;

insert into public.business_memberships (business_id, user_id, role)
select business_a, user_a, 'owner' from tradeflow_rls_test_ids
union all
select business_b, user_b, 'owner' from tradeflow_rls_test_ids;

insert into public.workspace_snapshots (business_id, updated_by)
select business_a, user_a from tradeflow_rls_test_ids
union all
select business_b, user_b from tradeflow_rls_test_ids;

insert into storage.objects (bucket_id, name, owner_id)
select 'tradeflow-job-photos', business_a::text || '/job-a/test.jpg', user_a::text
from tradeflow_rls_test_ids
union all
select 'tradeflow-job-photos', business_b::text || '/job-b/test.jpg', user_b::text
from tradeflow_rls_test_ids;

-- Authenticate as the first test user. These claims are local to the test transaction.
select set_config('request.jwt.claim.sub', (select user_a::text from tradeflow_rls_test_ids), true);
select set_config(
  'request.jwt.claims',
  (select jsonb_build_object('sub', user_a::text, 'role', 'authenticated', 'aud', 'authenticated')::text from tradeflow_rls_test_ids),
  true
);
set local role authenticated;

select is(
  (select count(*)::integer from public.businesses),
  1,
  'User A can only see their own business'
);
select is(
  (select count(*)::integer from public.workspace_snapshots),
  1,
  'User A can only see their own workspace'
);
select is(
  (select count(*)::integer from public.business_memberships),
  1,
  'User A can only see their own membership'
);
select is(
  (select count(*)::integer from storage.objects where bucket_id = 'tradeflow-job-photos'),
  1,
  'User A can only see their own job photos'
);
select is(
  pg_temp.try_save_workspace((select business_a from tradeflow_rls_test_ids), 1),
  '00000',
  'User A can save their own workspace'
);
select is(
  pg_temp.try_save_workspace((select business_a from tradeflow_rls_test_ids), 1),
  '40001',
  'User A stale workspace save is rejected with SQLSTATE 40001'
);
select is(
  pg_temp.try_save_workspace((select business_b from tradeflow_rls_test_ids), 1),
  '42501',
  'User A cannot save User B workspace'
);
select is(
  pg_temp.try_rename_business((select business_b from tradeflow_rls_test_ids)),
  0,
  'User A cannot rename User B business'
);

reset role;

-- Switch the JWT subject to the second test user within the same transaction.
select set_config('request.jwt.claim.sub', (select user_b::text from tradeflow_rls_test_ids), true);
select set_config(
  'request.jwt.claims',
  (select jsonb_build_object('sub', user_b::text, 'role', 'authenticated', 'aud', 'authenticated')::text from tradeflow_rls_test_ids),
  true
);
set local role authenticated;

select is(
  (select count(*)::integer from public.businesses),
  1,
  'User B can only see their own business'
);
select is(
  (select count(*)::integer from public.workspace_snapshots),
  1,
  'User B can only see their own workspace'
);
select is(
  (select count(*)::integer from public.business_memberships),
  1,
  'User B can only see their own membership'
);
select is(
  (select count(*)::integer from storage.objects where bucket_id = 'tradeflow-job-photos'),
  1,
  'User B can only see their own job photos'
);
select is(
  pg_temp.try_save_workspace((select business_a from tradeflow_rls_test_ids), 2),
  '42501',
  'User B cannot save User A workspace'
);
select is(
  pg_temp.try_save_workspace((select business_b from tradeflow_rls_test_ids), 1),
  '00000',
  'User B can save their own workspace'
);
select is(
  pg_temp.try_rename_business((select business_a from tradeflow_rls_test_ids)),
  0,
  'User B cannot rename User A business'
);

select * from finish();
rollback;
