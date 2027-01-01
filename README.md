# Tradeflow

Tradeflow is a browser-based business management workspace for independent trades and service businesses. The public entry screen introduces the product and provides log-in, account creation and password recovery. The business workspace remains hidden until a signed-in user opens a cloud business workspace. The current interface is a single-page HTML, CSS and JavaScript application.

## Run locally

Use a local web server rather than opening `index.html` directly. From the project folder on Windows:

```powershell
py -m http.server 4173
```

Then open `http://localhost:4173` in Chrome. This provides a local Auth redirect origin.

## Implemented work areas

- Public welcome/landing screen with log-in, account creation and password recovery; authenticated workspace access gate.
- Overview dashboard and operational KPIs.
- Enquiry pipeline and follow-up dates.
- Customer directory, profiles and contact history.
- Itemised quotes, VAT calculation and quote-to-job conversion.
- Job scheduling, conflict checks, costs, profitability, payments and job photos.
- Calendar views and linked follow-up reminders.
- Invoice creation from jobs, print/email hand-off and payment recording.
- Operational revenue summaries.
- Local website profile draft and rule-based business assistant preview.
- Settings, demo data, photo-complete JSON backup and restore, and spreadsheet-friendly CSV exports for customers, enquiries, quotes, jobs, invoices, follow-ups and calendar events.

## Cloud mode

The current Tradeflow development branch is preconfigured for the connected TradeFlow Supabase project. On first launch, the app automatically connects using the Project URL and the project's public publishable key. These are client-side values designed for public browser apps; they are not secret credentials.

The Settings page also supports changing the project. After sign-in, the app loads the user's business workspaces. A signed-in account without a workspace is prompted to create one. The workspace is not shown to logged-out visitors. Cloud features include:
- Email/password sign-up and sign-in.
- Password recovery.
- Creating a business workspace and owner membership.
- Loading a workspace from Supabase.
- Debounced, version-checked cloud saves and explicit conflict/retry handling.
- A local browser snapshot before switching to cloud data.
- Private job-photo uploads and short-lived signed URLs.
- Version 3 JSON backups that include local and private cloud photo image data; restore can re-upload photos into the active cloud workspace.
- CSV exports can download any record group separately or create one combined export. Nested history, quote items, payments and photo metadata are preserved as JSON values; spreadsheet formula-like text is neutralised. CSV does not include image binaries, so use the JSON backup for full photo recovery.

## Connected Supabase project

The connected project is in the TradeFlow organisation:

- Project ref: `hvozrdejbiautknkledl`
- Region: `eu-west-1` (Ireland)
- Applied migrations: `tradeflow_cloud_foundation` and `tradeflow_policy_and_indexes`
- Public application tables: `businesses`, `business_memberships`, `workspace_snapshots`
- RLS is enabled on all three tables.
- Private Storage bucket: `tradeflow-job-photos`.

### One-time Auth redirect setting

The Supabase connector does not expose the hosted Auth URL allowlist setting. Keep both of these URLs in **Authentication → URL Configuration → Redirect URLs**:

```
http://localhost:4173/**
https://tradeflow-dashboard.billyaherne2004.workers.dev/**
```

Set the Supabase **Site URL** to:

```
https://tradeflow-dashboard.billyaherne2004.workers.dev/
```

Use the direct page: https://supabase.com/dashboard/project/hvozrdejbiautknkledl/auth/url-configuration

Email authentication is enabled by default on Supabase hosted projects, but check **Authentication → Sign In / Providers → Email** if sign-up does not work. Email confirmation may be required; follow the confirmation email before signing in.

### Start Tradeflow and sign up

1. Download the `refinement/product-foundations` branch from GitHub.
2. Run `py -m http.server 4173` in the project folder.
3. Open `http://localhost:4173`.
4. Use the public Tradeflow welcome screen to log in or create an account.
5. Confirm the email if Supabase asks you to.
6. Sign in. If the account has no business yet, create its first business workspace.
7. The business application opens after a cloud workspace has loaded.

The option to import browser-local records into a new cloud workspace is off by default. Only enable it after checking that the records belong to that business and should be uploaded.

**Never put a Supabase secret key or `service_role` key in Tradeflow, a public repository or the browser.** Only the publishable key belongs in a browser client.

## Data and security model

The initial cloud version uses a versioned JSON workspace per business, capped at 5 MB. Public RPCs use SECURITY INVOKER so table grants and RLS enforce access. Small SECURITY DEFINER helper functions live in a non-exposed `private` schema and are used by RLS policies. The business read policy is consolidated, and owner / updated-by foreign-key indexes have been added.

The JSON workspace is a transitional approach. Before scaling to high-volume businesses, move enquiries, customers, quotes, jobs, follow-ups, events and invoices into separate relational tables with foreign keys, audit fields and granular RLS.

## Validation and limitations

- The schema, migration history, public RPCs, RLS policies and private bucket have been applied and inspected in the hosted Supabase project.
- A rollback-only hosted database test using two temporary Auth identities passed 13/13 checks for business, workspace, membership and photo isolation, cross-business write denial and stale-save conflicts. This is a database/RLS test, not a substitute for testing requests through the hosted Auth and Data APIs with two real sign-in sessions.
- Supabase reports no database RLS policy findings. It does report that leaked-password protection is disabled; this Auth setting should be reviewed before onboarding customers.
- Backup version 3 includes private cloud photo binaries in the downloaded JSON export and can re-upload them on restore. This new flow is covered by the browser end-to-end test; a real hosted account/photo upload/download test is still required.
- Staff invitations and role management are not complete.
- Stripe/subscription billing is not integrated.
- Website Profile remains a local draft and does not publish a website.
- Business Assistant is rule-based and is not connected to a live AI model.
- Email actions open the user's email application; Tradeflow does not automatically send invoices or quotes.
- Revenue summaries are operational figures, not bookkeeping, tax calculations or formal accounts.

### Static deployment bundle

The repository now has a Cloudflare Workers static-asset deployment path:
- Build command: `node scripts/build-static-site.mjs`
- Deploy command: `npx wrangler deploy`
- Wrangler publishes the `dist/` directory configured in `wrangler.jsonc`.
- The bundle includes only `index.html`, `js/tradeflow-cloud.js` and the `_headers` security-header file. It deliberately excludes migrations, tests and internal documentation.

The controlled beta Worker is connected to GitHub. Its production branch must be `refinement/product-foundations`, not `main`. After confirming the actual deployed `workers.dev` origin, add that origin plus `/**` to Supabase Authentication → URL Configuration → Redirect URLs. No custom domain or SMTP sender has been configured. The initial manual deployment was made from `main` with default settings; use the runbook to correct the branch and static build configuration before relying on the deployment.

The static bundle and response headers are validated in GitHub Actions. This is a technical beta deployment, not a customer-ready production service.

Do not use this prototype as a live system of record for sensitive or real customer data until actual hosted Auth/API flows, backup/restore, deployment and operational security have been verified.

## Customer discovery and launch documents

- [Customer discovery playbook](docs/customer-discovery-playbook.md) — target group, interview flow, outreach and evidence to collect.
- [UK competitor landscape](docs/competitor-landscape.md) — public pricing and feature snapshot checked 1 January 2027; use as a starting point, not a substitute for interviews.
- [Pilot and launch readiness checklist](docs/pilot-launch-checklist.md) — engineering, infrastructure, pilot and public-launch gates.
- [Cloudflare Workers deployment runbook](docs/cloudflare-workers-deployment.md) — branch, static asset build settings and Supabase redirect steps.
- [Hosted Supabase test runbook](docs/hosted-supabase-test-runbook.md) — two-account, photo, recovery and concurrency checks.
- [Privacy notice draft](docs/privacy-notice-draft.md), [data processing addendum draft](docs/data-processing-addendum-draft.md) and [terms draft](docs/terms-of-service-draft.md) — working documents with placeholders; **not ready to publish or sign** and need real operator details and legal review.

## Production roadmap

1. Test tenant isolation and concurrent saves using two authenticated accounts.
2. Exercise cloud photo export/backup and recovery against real hosted Storage objects.
3. Add staff invitations and role-based permissions.
4. Test the full enquiry → quote → job → invoice → payment workflow.
5. Deploy over HTTPS, configure production Auth redirect URLs and set up reliable email delivery.
6. Verify hosted sign-up, sign-in, password recovery, Data API access, photo upload/download and concurrent saves using two real authenticated sessions.
7. Add Stripe subscriptions and server-side webhook handling (before self-serve paid launch).
8. Complete privacy, data export/deletion, support, backup/restore and operational security review.
