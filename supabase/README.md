# Supabase setup for Tradeflow

This folder contains the cloud data foundation for Tradeflow.

## Hosted project

The connected TradeFlow organisation contains an active Supabase project:
- Project ref: `hvozrdejbiautknkledl`
- Region: `eu-west-1` (Ireland)

Two migrations have been applied and verified in the hosted project:
- `20270101175845_tradeflow_cloud_foundation`
- `20270101180203_tradeflow_policy_and_indexes`

## What the migrations create

- `businesses`, `business_memberships` and `workspace_snapshots`.
- RLS on all three public tables.
- `create_business_with_owner(...)` and `save_workspace(...)` public RPCs using SECURITY INVOKER.
- Private, non-exposed SECURITY DEFINER helper functions for membership checks inside RLS.
- A private `tradeflow-job-photos` Storage bucket with business-folder policies.
- A consolidated business read policy and indexes for owner / updated-by foreign keys.

## Browser connection

The current development branch includes the connected project's Project URL and **publishable** key as public browser configuration. Supabase publishable keys are designed for client applications. Do not embed a `service_role` or `sb_secret_...` key.

The application automatically initialises this project on startup. You do not need to copy the URL or publishable key manually. You can still change the details under Tradeflow Settings → Cloud account & sync.

## One-time Auth redirect setting

The Supabase connector can manage the database but does not expose the hosted Auth URL allowlist setting. Add this URL once in **Authentication → URL Configuration → Redirect URLs**:

```
http://localhost:4173/**
```

Direct link: https://supabase.com/dashboard/project/hvozrdejbiautknkledl/auth/url-configuration

Supabase hosted projects enable email authentication by default. Check **Authentication → Sign In / Providers → Email** if it has been disabled. Confirmation emails may need to be verified before a new user can sign in.

## Start Tradeflow and create your own account

1. Download the `refinement/product-foundations` branch.
2. Run `py -m http.server 4173` in the project folder.
3. Open `http://localhost:4173`.
4. Go to Settings → Cloud account & sync; the project should connect automatically.
5. Enter your own email address and choose your own password.
6. Confirm your email if prompted, then sign in.
7. Create your business workspace.

## Workspace save model

The current UI stores enquiries, customers, quotes, jobs, follow-ups, calendar events and invoices as one versioned JSON workspace per business. This reduces changes to the current prototype while adding tenant isolation and conflict detection. It is a transitional model, not the final high-scale schema. As usage grows, convert each collection to its own relational table with foreign keys, audit fields and granular RLS policies.

The `save_workspace` function accepts only JSON objects, validates known collection fields as arrays, caps a workspace at 5 MB and requires the caller's expected version. A version conflict must be handled by reloading the workspace and reconciling changes; do not retry the same overwrite automatically.

## Photo storage

The private bucket `tradeflow-job-photos` expects object paths in this form:

```
{business_id}/{job_id}/{photo_id}.jpg
```

The first folder must be a valid business UUID. Storage policies check that the authenticated user is a member of that business. Only JPEG, PNG and WebP files up to 10 MB are allowed. Tradeflow backup format version 3 downloads private cloud photo objects into the JSON export as image data. Restore can upload these images into the currently active cloud workspace; without an active cloud workspace, restored images remain local to the browser until uploaded. This path has browser E2E coverage, but still needs a real hosted photo upload/download and restore run before customer data is used.

## Security notes

- Browser code may contain only the Project URL and publishable key. Never use `service_role` or `sb_secret_...` in a browser or public repository.
- RLS is enabled for all public workspace tables.
- Public RPCs use SECURITY INVOKER so RLS and table grants govern their writes.
- SECURITY DEFINER helpers live in the non-exposed `private` schema and validate membership using `auth.uid()`.
- Membership creation is restricted to adding the caller as owner of a business they created. Staff invitations and role changes are not yet available.
- The frontend must never trust a business ID supplied by the browser; database policies check membership on every read/write.
- Supabase's database security checks report no RLS policy findings. The Auth checks report that leaked-password protection is disabled; review this before onboarding external users. Performance informational notices about unused indexes on a new, lightly used database are not security vulnerabilities.

## Validation still required

The hosted schema, migration history, function security modes, RLS policies and private bucket were inspected after deployment. A rollback-only hosted database test with two temporary Auth identities passed 13/13 database-level RLS checks. This did not exercise real browser sign-in or bearer-token calls through the hosted Data API.

Before real data use, sign up two separate accounts in the app and test business/workspace Data API reads and writes, private photo upload/download, password recovery, and concurrent saves using both real sessions.
