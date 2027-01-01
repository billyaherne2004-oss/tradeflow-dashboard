# Supabase setup for Tradeflow

This folder contains the first hosted-data foundation for Tradeflow.

## What this migration creates

- A business workspace and owner membership.
- Row Level Security (RLS) on businesses, memberships and workspace snapshots.
- A private job-photo bucket scoped by business ID in the storage path.
- `create_business_with_owner(...)` for the first authenticated user to create a workspace.
- `save_workspace(...)` with optimistic version checks so one browser session cannot silently overwrite a newer save.

The existing app is still a local browser prototype until the frontend integration is configured and verified.

## Setup

1. Create a Supabase project.
2. Open **SQL Editor** in that project.
3. Run the migration in `migrations/20270101000100_tradeflow_cloud_foundation.sql`.
4. In **Project Settings → API**, copy the Project URL and the **publishable** key (the newer `sb_publishable_...` key, or the legacy `anon` key).
5. Do not put a `service_role` or `sb_secret_...` key in a browser app, GitHub repository, or chat.
6. Enable email/password authentication and configure the email confirmation / redirect URLs for the domain where Tradeflow will be hosted.

## Workspace save model

The current UI stores enquiries, customers, quotes, jobs, follow-ups, calendar events and invoices as one versioned JSON workspace per business. This minimises disruption to the current prototype while adding tenant isolation and conflict detection. It is a transitional model, not the final high-scale schema. As usage grows, convert each collection to its own relational table with foreign keys, audit fields and granular RLS policies.

The `save_workspace` function accepts only JSON objects, validates known collection fields as arrays, caps a workspace at 5 MB and requires the caller's expected version. A version conflict must be handled by reloading the workspace and reconciling changes; do not retry the same overwrite automatically.

## Photo storage

The private bucket `tradeflow-job-photos` expects object paths in this form:

```
{business_id}/{job_id}/{photo_id}.jpg
```

The first folder must be a valid business UUID. Storage policies check that the authenticated user is a member of that business. Only JPEG, PNG and WebP files up to 10 MB are allowed. The current JSON backup does not export the binary objects stored in Supabase Storage.

## Security notes

- Frontend code may contain only the Project URL and publishable key.
- RLS is enabled for all public workspace tables.
- Membership creation is restricted to the onboarding function; direct browser writes to memberships are not granted.
- The initial schema supports creating an owner workspace. Staff invitation, role management and account recovery flows still need product implementation.
- The frontend must never trust a business ID supplied by the browser; the database checks membership on every read/write.
- The current local-storage prototype should not be used for sensitive or real customer data.

## Validation still required

The migration has been reviewed against the current Supabase documentation but has not been applied to a live project or run against a local Supabase instance yet. Before using real data, run the RLS tests, verify that user A cannot read or modify user B's business, and test concurrent saves from two sessions.
