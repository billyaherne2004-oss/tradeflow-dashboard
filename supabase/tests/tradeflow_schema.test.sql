begin;

select plan(37);

select has_table('public', 'businesses', 'business workspaces table exists');
select has_table('public', 'business_memberships', 'business membership table exists');
select has_table('public', 'workspace_snapshots', 'versioned workspace table exists');
select has_column('public', 'businesses', 'owner_user_id', 'business records have an owner');
select has_column('public', 'workspace_snapshots', 'version', 'workspace records carry a version');

select has_function(
  'public',
  'create_business_with_owner',
  array['text', 'text', 'text', 'boolean'],
  'authenticated onboarding function exists'
);
select has_function(
  'public',
  'save_workspace',
  array['uuid', 'jsonb', 'bigint'],
  'version-checked save function exists'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.businesses'::regclass),
  'RLS is enabled on businesses'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.business_memberships'::regclass),
  'RLS is enabled on business memberships'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.workspace_snapshots'::regclass),
  'RLS is enabled on workspace snapshots'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'businesses'
      and policyname = 'Members can read their businesses'
      and 'authenticated' = any(roles::text[])
  ),
  'business reads are restricted to authenticated members'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'workspace_snapshots'
      and policyname = 'Members can read their workspace'
      and 'authenticated' = any(roles::text[])
  ),
  'workspace reads are restricted to authenticated members'
);

select ok(
  not (select prosecdef from pg_proc where oid = 'public.create_business_with_owner(text,text,text,boolean)'::regprocedure),
  'business creation RPC runs with invoker rights and RLS'
);
select ok(
  not (select prosecdef from pg_proc where oid = 'public.save_workspace(uuid,jsonb,bigint)'::regprocedure),
  'workspace save RPC runs with invoker rights and RLS'
);


select ok(
  not has_function_privilege('anon', 'public.create_business_with_owner(text,text,text,boolean)', 'EXECUTE'),
  'anonymous clients cannot execute the business creation RPC'
);
select ok(
  not has_function_privilege('anon', 'public.save_workspace(uuid,jsonb,bigint)', 'EXECUTE'),
  'anonymous clients cannot execute the workspace save RPC'
);
select ok(
  has_function_privilege('authenticated', 'public.create_business_with_owner(text,text,text,boolean)', 'EXECUTE'),
  'authenticated users can execute the business creation RPC'
);
select ok(
  has_function_privilege('authenticated', 'public.save_workspace(uuid,jsonb,bigint)', 'EXECUTE'),
  'authenticated users can execute the workspace save RPC'
);

select ok(
  (select prosecdef from pg_proc where oid = 'private.is_business_member(uuid)'::regprocedure),
  'membership helper is a private SECURITY DEFINER function'
);
select ok(
  (select prosecdef from pg_proc where oid = 'private.is_business_owner(uuid)'::regprocedure),
  'owner helper is a private SECURITY DEFINER function'
);
select ok(
  (select prosecdef from pg_proc where oid = 'private.is_business_member_from_storage_path(text)'::regprocedure),
  'storage path helper is a private SECURITY DEFINER function'
);
select ok(
  not has_schema_privilege('anon', 'private', 'USAGE'),
  'anonymous clients cannot use the private helper schema'
);
select ok(
  has_schema_privilege('authenticated', 'private', 'USAGE'),
  'authenticated RLS evaluations can use the private helper schema'
);
select ok(
  not has_function_privilege('anon', 'private.is_business_member(uuid)', 'EXECUTE'),
  'anonymous clients cannot execute the private membership helper'
);
select ok(
  has_function_privilege('authenticated', 'private.is_business_member(uuid)', 'EXECUTE'),
  'authenticated RLS policies can execute the private membership helper'
);

select ok(
  coalesce((select not public from storage.buckets where id = 'tradeflow-job-photos'), false),
  'job photos are stored in a private bucket'
);
select ok(
  (select count(*) = 4 from pg_policies
   where schemaname = 'storage' and tablename = 'objects'
     and policyname in (
       'Business members can read job photos',
       'Business members can upload job photos',
       'Business members can update job photos',
       'Business members can delete job photos'
     )),
  'job photo storage has member-scoped read, upload, update and delete policies'
);

select ok(
  exists (select 1 from pg_policies
    where schemaname = 'public' and tablename = 'businesses'
      and policyname = 'Owners can create their businesses'
      and cmd = 'INSERT' and 'authenticated' = any(roles::text[])),
  'business creation has an authenticated owner-only insert policy'
);
select ok(
  exists (select 1 from pg_policies
    where schemaname = 'public' and tablename = 'business_memberships'
      and policyname = 'Owners can add their own owner membership'
      and cmd = 'INSERT' and 'authenticated' = any(roles::text[])),
  'membership onboarding only allows the caller to add their own owner membership'
);
select ok(
  exists (select 1 from pg_policies
    where schemaname = 'public' and tablename = 'workspace_snapshots'
      and policyname = 'Members can update their workspace'
      and cmd = 'UPDATE' and 'authenticated' = any(roles::text[])),
  'workspace updates are restricted to authenticated business members'
);

select ok(
  not has_table_privilege('anon', 'public.businesses', 'SELECT'),
  'anonymous clients cannot select business records'
);
select ok(
  not has_table_privilege('anon', 'public.business_memberships', 'SELECT'),
  'anonymous clients cannot select business memberships'
);
select ok(
  not has_table_privilege('anon', 'public.workspace_snapshots', 'SELECT'),
  'anonymous clients cannot select workspace snapshots'
);
select ok(
  has_table_privilege('authenticated', 'public.businesses', 'SELECT'),
  'authenticated clients can select businesses subject to RLS'
);
select ok(
  has_table_privilege('authenticated', 'public.workspace_snapshots', 'SELECT'),
  'authenticated clients can select workspace snapshots subject to RLS'
);

select ok(
  not has_column_privilege('authenticated', 'public.businesses', 'owner_user_id', 'UPDATE'),
  'authenticated clients cannot reassign business ownership through column updates'
);
select ok(
  has_column_privilege('authenticated', 'public.businesses', 'name', 'UPDATE'),
  'authenticated business owners can update permitted business profile fields'
);

select * from finish();
rollback;
