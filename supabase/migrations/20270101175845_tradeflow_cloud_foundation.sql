-- Tradeflow cloud foundation
-- Apply with the Supabase SQL editor or: supabase db push
-- The browser uses only a Supabase publishable key. Never put a secret/service_role key here.

create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  business_type text not null default 'Other service business',
  currency text not null default 'GBP' check (currency in ('GBP', 'EUR', 'USD')),
  vat_registered boolean not null default false,
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.business_memberships (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create index if not exists business_memberships_user_id_idx
  on public.business_memberships (user_id, business_id);

create table if not exists public.workspace_snapshots (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  data jsonb not null default jsonb_build_object(
    'enquiries', '[]'::jsonb,
    'customers', '[]'::jsonb,
    'quotes', '[]'::jsonb,
    'jobs', '[]'::jsonb,
    'followups', '[]'::jsonb,
    'events', '[]'::jsonb,
    'invoices', '[]'::jsonb
  ),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  constraint workspace_snapshot_is_object check (jsonb_typeof(data) = 'object'),
  constraint workspace_snapshot_size check (octet_length(data::text) <= 5242880)
);

create or replace function private.is_business_member(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_memberships as membership
    where membership.business_id = p_business_id
      and membership.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_business_owner(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_memberships as membership
    where membership.business_id = p_business_id
      and membership.user_id = (select auth.uid())
      and membership.role = 'owner'
  );
$$;

revoke all on function private.is_business_member(uuid) from public, anon;
revoke all on function private.is_business_owner(uuid) from public, anon;
grant execute on function private.is_business_member(uuid) to authenticated;
grant execute on function private.is_business_owner(uuid) to authenticated;

alter table public.businesses enable row level security;
alter table public.business_memberships enable row level security;
alter table public.workspace_snapshots enable row level security;

revoke all on table public.businesses from anon, authenticated;
revoke all on table public.business_memberships from anon, authenticated;
revoke all on table public.workspace_snapshots from anon, authenticated;

grant select, insert on table public.businesses to authenticated;
grant update (name, business_type, currency, vat_registered, updated_at) on table public.businesses to authenticated;
grant select, insert on table public.business_memberships to authenticated;
grant select, insert, update on table public.workspace_snapshots to authenticated;

drop policy if exists "Owners can read their created businesses" on public.businesses;
create policy "Owners can read their created businesses"
  on public.businesses for select to authenticated
  using (owner_user_id = (select auth.uid()));

drop policy if exists "Owners can create their businesses" on public.businesses;
create policy "Owners can create their businesses"
  on public.businesses for insert to authenticated
  with check (owner_user_id = (select auth.uid()));

drop policy if exists "Members can read their businesses" on public.businesses;
create policy "Members can read their businesses"
  on public.businesses for select to authenticated
  using ((select private.is_business_member(id)));

drop policy if exists "Owners can update business details" on public.businesses;
create policy "Owners can update business details"
  on public.businesses for update to authenticated
  using ((select private.is_business_owner(id)))
  with check ((select private.is_business_owner(id)));

drop policy if exists "Owners can add their own owner membership" on public.business_memberships;
create policy "Owners can add their own owner membership"
  on public.business_memberships for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'owner'
    and exists (
      select 1 from public.businesses as business
      where business.id = business_id
        and business.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Members can read their memberships" on public.business_memberships;
create policy "Members can read their memberships"
  on public.business_memberships for select to authenticated
  using ((select private.is_business_member(business_id)));

drop policy if exists "Owners can initialise their workspace" on public.workspace_snapshots;
create policy "Owners can initialise their workspace"
  on public.workspace_snapshots for insert to authenticated
  with check ((select private.is_business_owner(business_id)));

drop policy if exists "Members can update their workspace" on public.workspace_snapshots;
create policy "Members can update their workspace"
  on public.workspace_snapshots for update to authenticated
  using ((select private.is_business_member(business_id)))
  with check ((select private.is_business_member(business_id)));

drop policy if exists "Members can read their workspace" on public.workspace_snapshots;
create policy "Members can read their workspace"
  on public.workspace_snapshots for select to authenticated
  using ((select private.is_business_member(business_id)));

create or replace function public.create_business_with_owner(
  p_name text,
  p_business_type text default 'Other service business',
  p_currency text default 'GBP',
  p_vat_registered boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_business_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication is required to create a business.'
      using errcode = '42501';
  end if;

  if nullif(btrim(p_name), '') is null or char_length(btrim(p_name)) > 120 then
    raise exception 'Business name must contain between 1 and 120 characters.'
      using errcode = '22023';
  end if;

  if p_currency not in ('GBP', 'EUR', 'USD') then
    raise exception 'Unsupported currency.'
      using errcode = '22023';
  end if;

  insert into public.businesses (name, business_type, currency, vat_registered, owner_user_id)
  values (
    btrim(p_name),
    coalesce(nullif(btrim(p_business_type), ''), 'Other service business'),
    p_currency,
    coalesce(p_vat_registered, false),
    v_user_id
  )
  returning id into v_business_id;

  insert into public.business_memberships (business_id, user_id, role)
  values (v_business_id, v_user_id, 'owner');

  insert into public.workspace_snapshots (business_id, updated_by)
  values (v_business_id, v_user_id);

  return v_business_id;
end;
$$;

revoke all on function public.create_business_with_owner(text, text, text, boolean) from public, anon;
grant execute on function public.create_business_with_owner(text, text, text, boolean) to authenticated;

create or replace function public.save_workspace(
  p_business_id uuid,
  p_data jsonb,
  p_expected_version bigint
)
returns table (version bigint, updated_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_version bigint;
  v_updated_at timestamptz;
  v_key text;
  v_allowed_keys text[] := array[
    'enquiries', 'customers', 'quotes', 'jobs',
    'followups', 'events', 'invoices'
  ];
begin
  if v_user_id is null then
    raise exception 'Authentication is required to save a workspace.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.business_memberships as membership
    where membership.business_id = p_business_id
      and membership.user_id = v_user_id
  ) then
    raise exception 'You do not have access to this business workspace.'
      using errcode = '42501';
  end if;

  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'Workspace data must be a JSON object.'
      using errcode = '22023';
  end if;

  if octet_length(p_data::text) > 5242880 then
    raise exception 'Workspace data exceeds the 5 MB limit. Store large files in private object storage.'
      using errcode = '22023';
  end if;

  foreach v_key in array v_allowed_keys loop
    if p_data ? v_key and jsonb_typeof(p_data -> v_key) <> 'array' then
      raise exception 'Workspace field % must be an array.', v_key
        using errcode = '22023';
    end if;
  end loop;

  update public.workspace_snapshots as workspace
  set data = p_data,
      version = workspace.version + 1,
      updated_at = now(),
      updated_by = v_user_id
  where workspace.business_id = p_business_id
    and workspace.version = p_expected_version
  returning workspace.version, workspace.updated_at
    into v_version, v_updated_at;

  if not found then
    if exists (
      select 1 from public.workspace_snapshots as workspace
      where workspace.business_id = p_business_id
    ) then
      raise exception 'WORKSPACE_VERSION_CONFLICT'
        using errcode = '40001',
          detail = 'Another session saved this workspace first. Reload before making further changes.';
    end if;

    raise exception 'Workspace not found or access denied.'
      using errcode = '42501';
  end if;

  return query select v_version, v_updated_at;
end;
$$;

revoke all on function public.save_workspace(uuid, jsonb, bigint) from public, anon;
grant execute on function public.save_workspace(uuid, jsonb, bigint) to authenticated;

-- Store job photos as private objects, not base64 data inside the workspace JSON.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'tradeflow-job-photos',
  'tradeflow-job-photos',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function private.is_business_member_from_storage_path(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_business_folder text;
  v_business_id uuid;
begin
  v_business_folder := (storage.foldername(p_name))[1];

  if v_business_folder is null
     or v_business_folder !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_business_id := v_business_folder::uuid;

  return exists (
    select 1 from public.business_memberships as membership
    where membership.business_id = v_business_id
      and membership.user_id = (select auth.uid())
  );
end;
$$;

revoke all on function private.is_business_member_from_storage_path(text) from public, anon;
grant execute on function private.is_business_member_from_storage_path(text) to authenticated;

drop policy if exists "Business members can read job photos" on storage.objects;
create policy "Business members can read job photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'tradeflow-job-photos'
    and (select private.is_business_member_from_storage_path(name))
  );

drop policy if exists "Business members can upload job photos" on storage.objects;
create policy "Business members can upload job photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'tradeflow-job-photos'
    and (select private.is_business_member_from_storage_path(name))
  );

drop policy if exists "Business members can update job photos" on storage.objects;
create policy "Business members can update job photos"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'tradeflow-job-photos'
    and (select private.is_business_member_from_storage_path(name))
  )
  with check (
    bucket_id = 'tradeflow-job-photos'
    and (select private.is_business_member_from_storage_path(name))
  );

drop policy if exists "Business members can delete job photos" on storage.objects;
create policy "Business members can delete job photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'tradeflow-job-photos'
    and (select private.is_business_member_from_storage_path(name))
  );

comment on table public.businesses is
  'Tradeflow business workspaces. All business data must be scoped by business_id.';
comment on table public.business_memberships is
  'Authoritative membership and role assignments for a Tradeflow business.';
comment on table public.workspace_snapshots is
  'Versioned JSON workspace for the current single-page Tradeflow prototype. Move high-volume entities into relational tables before scaling large workspaces.';
