begin;

select plan(14);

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
  (select prosecdef from pg_proc where oid = 'public.create_business_with_owner(text,text,text,boolean)'::regprocedure),
  'business creation uses a controlled SECURITY DEFINER function'
);
select ok(
  (select prosecdef from pg_proc where oid = 'public.save_workspace(uuid,jsonb,bigint)'::regprocedure),
  'workspace writes use the checked SECURITY DEFINER RPC'
);

select * from finish();
rollback;
