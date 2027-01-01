# Tradeflow

Tradeflow is a browser-based business management workspace for independent trades and service businesses. The current interface is a single-page HTML, CSS and JavaScript application.

## Run locally

Use a local web server rather than opening `index.html` directly. From the project folder on Windows:

```powershell
py -m http.server 4173
```

Then open `http://localhost:4173` in Chrome. This provides a local Auth redirect origin.

## Implemented work areas

- Overview dashboard and operational KPIs.
- Enquiry pipeline and follow-up dates.
- Customer directory, profiles and contact history.
- Itemised quotes, VAT calculation and quote-to-job conversion.
- Job scheduling, conflict checks, costs, profitability, payments and job photos.
- Calendar views and linked follow-up reminders.
- Invoice creation from jobs, print/email hand-off and payment recording.
- Operational revenue summaries.
- Local website profile draft and rule-based business assistant preview.
- Settings, demo data, backup and restore.

## Cloud mode

Without Supabase credentials, Tradeflow continues to use browser storage for preview data.

The Settings page supports:
- Email/password sign-up and sign-in.
- Password recovery.
- Creating a business workspace and owner membership.
- Loading a workspace from Supabase.
- Debounced, version-checked cloud saves and explicit conflict/retry handling.
- A local browser snapshot before switching to cloud data.
- Private job-photo uploads and short-lived signed URLs.

The cloud client uses the Supabase JavaScript v2 browser bundle.

## Connected Supabase project

The Supabase connector has applied the hosted migrations to the TradeFlow organisation's active project:

- Project ref: `hvozrdejbiautknkledl`
- Region: `eu-west-1` (Ireland)
- Migration history: `tradeflow_cloud_foundation` and `tradeflow_policy_and_indexes`
- Public application tables: `businesses`, `business_memberships`, `workspace_snapshots`
- RLS is enabled on all three public tables.
- Private Storage bucket: `tradeflow-job-photos`.

To use the app, run it locally, open **Settings → Cloud account & sync**, enter the Project URL and publishable key from Supabase Project Settings → API, then connect. Configure `http://localhost:4173` as an allowed Auth redirect URL and enable Email/password under Authentication → Providers. Verify email if confirmation is enabled.

**Only use the Supabase publishable key in browser code. Never put a `service_role` or `sb_secret_...` key in Tradeflow, a public repository or the browser.**

See `supabase/README.md` for the database details. The migration filenames are aligned with the migration versions recorded in the hosted project.

## Data and security model

The initial cloud version uses a versioned JSON workspace per business, capped at 5 MB. Public RPCs use SECURITY INVOKER so table grants and RLS enforce access. Small SECURITY DEFINER helper functions live in a non-exposed `private` schema and are used by the RLS policies. The business read policy has been consolidated, and owner/updated-by foreign-key indexes have been added.

The JSON workspace is a transitional approach. Before scaling to high-volume businesses, move enquiries, customers, quotes, jobs, follow-ups, events and invoices into separate relational tables with foreign keys, audit fields and granular RLS.

## Validation and limitations

- The schema and migrations have been applied to the live Supabase project and the resulting tables, RLS policies, functions, private bucket and migration history have been inspected.
- Supabase security checks currently report no security findings.
- Hosted tenant isolation still needs adversarial testing with two real accounts before entering real customer information.
- Cloud photo binaries are not included in the current JSON backup/export.
- Staff invitations and role management are not complete.
- Stripe/subscription billing is not integrated.
- Website Profile remains a local draft and does not publish a website.
- Business Assistant is rule-based and is not connected to a live AI model.
- Email actions open the user's email application; Tradeflow does not automatically send invoices or quotes.
- Revenue summaries are operational figures, not bookkeeping, tax calculations or formal accounts.

Do not use this prototype as a live system of record for sensitive or real customer data until tenant isolation, account recovery, backups, deployment and operational security have been verified.

## Production roadmap

1. Test tenant isolation and concurrent saves using two authenticated accounts.
2. Complete cloud photo export/backup and recovery.
3. Add staff invitations and role-based permissions.
4. Test the full enquiry → quote → job → invoice → payment workflow.
5. Deploy over HTTPS and configure production Auth redirect URLs.
6. Add Stripe subscriptions and server-side webhook handling.
7. Complete privacy, data export/deletion and operational security review.
