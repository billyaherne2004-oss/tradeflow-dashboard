# Supabase setup for Tradeflow

This folder contains the cloud data foundation for Tradeflow.

## Hosted project

The connected TradeFlow organisation contains an active Supabase project:
- Project ref: `hvozrdejbiautknkledl`
- Region: `eu-west-1` (Ireland)

Two migrations have been applied and verified in the hosted project:
- `20270101175845_tradeflow_cloud_foundation`
- `20270101180203_tradeflow_policy_and_indexes`

The migration filenames in this repository use those exact versions so Supabase migration history can be reconciled.

## What the migrations create

- `businesses`, `business_memberships` and `workspace_snapshots`.
- RLS on all three public tables.
- `create_business_with_owner(...)` and `save_workspace(...)` public RPCs using SECURITY INVOKER.
- Private, non-exposed SECURITY DEFINER helper functions for membership checks inside RLS.
- A private `tradeflow-job-photos` Storage bucket with business-folder policies.
- A consolidated business read policy and indexes for owner / updated-by foreign keys.

## Connect the browser app

1. Run Tradeflow locally with `py -m http.server 4173` and open `http://localhost:4173`.
2. In Supabase Project Settings → API, copy the Project URL and the publishable key (`sb_publishable_...`; never use a secret or service_role key).
3. In Authentication → URL Configuration, add `http://localhost:4173` to allowed redirect URLs and set an appropriate Site URL.
4. In Authentication → Providers, enable Email/password sign-in. Choose whether email confirmation is required.
5. In Tradeflow, open Settings → Cloud account & sync, enter the Project URL and publishable key, then connect.
6. Create an account and verify the email address if required.
7. Create a business workspace. The local import option is enabled by default; review browser data before importing it into the cloud workspace.

## Workspace save model

The current UI stores enquiries, customers, quotes, jobs, follow-ups, calendar events and invoices as one versioned JSON workspace per business. This reduces changes to the current prototype while adding tenant isolation and conflict detection. It is a transitional model, not the final high-scale schema. As usage grows, convert each collection to its own relational table with foreign keys, audit fields and granular RLS policies.

The `save_workspace` function accepts only JSON objects, validates known collection fields as arrays, caps a workspace at 5 MB and requires the caller's expected version. A version conflict must be handled by reloading the workspace and reconciling changes; do not retry the same overwrite automatically.

## Photo storage

The private bucket `tradeflow-job-photos` expects object paths in this form:

```
{business_id}/{job_id}/{photo_id}.jpg
```

The first folder must be a valid business UUID. Storage policies check that the authenticated user is a member of that business. Only JPEG, PNG and WebP files up to 10 MB are allowed. The current JSON backup does not export the binary objects stored in Supabase Storage.

## Security notes

- Browser code may contain only the Project URL and publishable key. Never use `service_role` or `sb_secret_...` in a browser or public repository.
- RLS is enabled for all public workspace tables.
- Public RPCs use SECURITY INVOKER so RLS and the table grants govern their writes.
- SECURITY DEFINER helpers live in the non-exposed `private` schema and validate membership using `auth.uid()`.
- Membership creation is restricted to adding the caller as owner of a business they created. Staff invitations and role changes are not yet available.
- The frontend must never trust a business ID supplied by the browser; database policies check membership on every read/write.
- Supabase's current security issue checks report no findings. Performance informational notices (including unused-index warnings on a new, empty database) are not security vulnerabilities.

## Validation still required

The hosted schema, migration history, function security modes, RLS policies and bucket were inspected after deployment. The migration set also passed the local Supabase / pgTAP workflow previously. Before real data use, run hosted, adversarial tenant-isolation tests with two authenticated accounts and test concurrent saves from two sessions.
