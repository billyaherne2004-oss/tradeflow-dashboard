-- Match the live policy and index hardening applied to the Tradeflow project.
-- Consolidate business read access into a single permissive SELECT policy.
drop policy if exists "Owners can read their created businesses" on public.businesses;
drop policy if exists "Members can read their businesses" on public.businesses;
create policy "Members can read their businesses"
  on public.businesses for select to authenticated
  using (
    owner_user_id = (select auth.uid())
    or (select private.is_business_member(id))
  );

create index if not exists businesses_owner_user_id_idx
  on public.businesses (owner_user_id);

create index if not exists workspace_snapshots_updated_by_idx
  on public.workspace_snapshots (updated_by);
