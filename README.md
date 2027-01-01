# Tradeflow

Tradeflow is a browser-based business management workspace prototype for independent trades and service businesses.

The current interface is a single-page HTML, CSS and JavaScript application. It can run locally without a frontend build step.

## Run locally

Use a local web server rather than opening `index.html` directly. From the extracted project folder on Windows:

```powershell
py -m http.server 4173
```

Then open `http://localhost:4173` in Chrome. This also gives Supabase Auth a normal localhost redirect origin when you configure it in the Supabase dashboard.

## Implemented prototype work areas

- Overview dashboard, operational KPIs and priorities.
- Enquiry pipeline, statuses, priority, source and follow-up dates.
- Customer directory, customer profiles and contact history.
- Itemised quotations, VAT calculation, quote status and quote-to-job conversion.
- Job scheduling, conflict checks, job costs, profitability, payments and job photos.
- Month, week and list calendar views.
- Linked follow-up reminders.
- Invoice creation from jobs, print/email hand-off and payment recording.
- Operational revenue summaries.
- Local website profile draft.
- Rule-based business assistant preview.
- Settings, demo data, backup and restore.

## Local preview and cloud mode

Without Supabase credentials, Tradeflow continues to use browser storage for its preview data.

The Settings page now includes an optional cloud connection flow. Once a Supabase project is configured and the migration has been applied, the app supports:
- Email/password sign-up and sign-in.
- Creating a business workspace with an owner membership.
- Loading a business workspace from Supabase.
- Debounced, version-checked cloud saves.
- Conflict detection when another session has saved a newer version.
- A local browser snapshot before a cloud workspace is loaded.

The cloud client uses the official Supabase JavaScript v2 browser CDN bundle. See the Supabase installation docs: https://supabase.com/docs/reference/javascript/installing.

### Configure Supabase

1. Create a Supabase project.
2. Apply `supabase/migrations/20270101000100_tradeflow_cloud_foundation.sql` in the Supabase SQL Editor.
3. In Supabase **Project Settings → API**, copy the Project URL and the **publishable** key (or legacy `anon` key).
4. In Supabase **Authentication → URL Configuration**, add `http://localhost:4173` to the allowed redirect URLs and set an appropriate Site URL.
5. In **Authentication → Providers**, enable Email/password sign-in. Choose whether email confirmation is required.
6. Start Tradeflow using the local web server command above.
7. Open **Settings → Cloud account & sync**, enter the Project URL and publishable key, then connect.
8. Create an account and verify the email address if required.
9. Create a business workspace. The import checkbox is enabled by default; review your local records before confirming that they belong in the new cloud workspace.

**Only use a Supabase publishable key in the browser. Never paste a secret key or `service_role` key into Tradeflow or commit it to GitHub.** Publishable keys are designed for public clients and must be paired with Auth and RLS; secret keys bypass RLS and belong only in trusted backend environments. See https://supabase.com/docs/guides/getting-started/api-keys and https://supabase.com/docs/guides/database/secure-data.

## Data and security model

The first cloud migration creates:
- `businesses` and `business_memberships`.
- A versioned `workspace_snapshots` JSON document per business.
- RLS policies restricting reads to authenticated business members.
- Checked RPCs for workspace creation and optimistic-concurrency saves.
- A private `tradeflow-job-photos` Storage bucket with business-folder policies.

The single JSON workspace is a transitional approach to get the existing prototype online with minimal rewrite. It is capped at 5 MB. Before scaling to large teams or high-volume businesses, migrate enquiries, customers, quotes, jobs, follow-ups, events and invoices into separate relational tables with foreign keys and audit fields.

## Important limitations

This is not yet production-ready:
- The SQL migration has not been applied to a live Supabase project in this session.
- Database tests have been added but have not been run against Supabase.
- Tenant isolation needs explicit two-account testing before real data is used.
- In local preview, job photo binaries are stored in browser IndexedDB. In cloud mode, photos upload to the private Supabase Storage bucket and their object paths sync with the job record; the UI uses short-lived signed URLs to display them. This requires the Storage migration to be applied first. The current JSON backup does not download the binary objects stored in Supabase, so cloud-photo backup/export still needs a dedicated implementation.
- Staff invitations, role management, password recovery and account deletion flows are not complete.
- Stripe/subscription billing is not integrated.
- The Website Profile is a local draft and does not publish a website.
- The Business Assistant is rule-based and is not connected to a live AI model.
- Email actions open the user's email application; Tradeflow does not automatically deliver invoices or quotes.
- Revenue summaries are operational figures, not bookkeeping, tax calculations or formal accounts.
- Until a hosted deployment and security review are complete, do not use the local prototype as a live system of record or enter sensitive customer, payment or personal information.

## Next production steps

1. Apply and test the Supabase migration, including adversarial tenant-isolation tests.
2. Finish private cloud photo upload and signed URL display.
3. Add password recovery, member invitations and role-based access.
4. Add automated browser tests for enquiry → quote → job → invoice → payment.
5. Deploy the app over HTTPS and configure Auth redirect URLs.
6. Add subscription billing and server-side webhook handling.
7. Complete privacy, data export/deletion, backup/restore and operational security reviews.
