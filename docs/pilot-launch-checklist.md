# Tradeflow pilot and launch readiness checklist

## Current product boundary

Tradeflow is a browser-based business-management workspace for enquiries, customers, quotes, jobs, scheduling, follow-ups, invoices and operational revenue summaries.

Be explicit with every pilot user:
- Website Profile is a local draft, not a published or hosted website.
- Business Assistant is a rule-based preview, not a live AI service.
- Invoice and quote email actions open the user's email application; Tradeflow does not send the messages itself.
- There is no integrated online payment gateway or Stripe subscription billing.
- The current cloud data model stores each business's collections in a single versioned JSON workspace capped at 5 MB. It is a transitional model, not the final scale architecture.
- Staff invitations and role-management UI are not implemented.

## Gate 1 — engineering verification before any real customer records

- [x] Desktop and mobile local browser tests cover navigation and the enquiry → accepted quote → job → invoice → payment workflow.
- [x] Database pgTAP suite passes locally in GitHub Actions (52 assertions across the two test files).
- [x] Hosted database/RLS adversarial test passed 13/13 rollback-only checks with two simulated identities.
- [x] Full local Auth, Data API and Storage integration test passes in CI: 15 live API assertions using two temporary, separately signed-in test accounts.
- [x] Hosted public tables have RLS enabled and private photo storage policies are deployed.
- [x] Browser end-to-end test covers photo-complete backup and restore using local/cloud photo fixtures.
- [x] CSV export covers all seven record groups, quoted values, line breaks, nested metadata and spreadsheet formula-injection protection in browser tests.
- [x] Public welcome screen provides sign-in, sign-up and password-recovery entry points; the business app is gated until a cloud business workspace is loaded.
- [x] Signed-in users can return from account/workspace management to their active workspace; local-record import is opt-in rather than preselected.
- [x] One real hosted account successfully signed in and out; its existing cloud workspace and a test enquiry remained available after browser refresh and a new sign-in.
- [ ] Verify hosted email confirmation and password-recovery delivery end to end.
- [ ] Verify sign-up from the new public welcome screen using a fresh, owner-controlled email address.
- [ ] Test two genuinely separate authenticated users through the hosted Data API; prove neither can access the other's business, records or photos.
- [ ] Upload, view, download, back up, restore and delete real private cloud photos using a test account.
- [ ] Exercise two-session concurrent editing and confirm version-conflict handling is understandable and safe.
- [ ] Verify a complete recovery from a downloaded backup, including photo binaries.

Do not mark a checkbox complete based only on code inspection. Record the date, environment and result of each real hosted test.

## Gate 2 — pilot infrastructure

- [x] Create the Cloudflare Workers Builds project and authorise the GitHub connection for `billyaherne2004-oss/tradeflow-dashboard`.
- [x] Configure the production branch as `refinement/product-foundations`, build command `node scripts/build-static-site.mjs`, deploy command `npx wrangler deploy`, and repository root `/`.
- [x] Deploy the static app over HTTPS from the development branch. The successful Cloudflare build log confirms the `dist/` bundle was built and deployed; static-bundle validation excludes internal docs, migrations and test files.
- [x] Set the Supabase Site URL and add the exact `workers.dev` origin to the Auth redirect allowlist while retaining `http://localhost:4173/**`.
- [ ] Verify real confirmation and password-recovery emails return to Tradeflow and complete the hosted sign-up/sign-in/reset/sign-out test.
- [ ] Configure a reliable custom SMTP sender and verify confirmation and recovery email delivery. The Supabase Free plan supports custom SMTP, but a sender provider/account and credentials still need to be selected and configured.
- [ ] Review the hosted Auth security warning. Leaked-password protection is available on Supabase Pro and above.
- [ ] Decide whether to upgrade Supabase before the pilot. The current Free project may pause after a week of low activity and does not include automatic database backups. Supabase Pro currently starts at $25 USD/month and includes daily database backups retained for 7 days; additional usage/tax may apply. Do not enter live customer data on Free without a tested independent backup and recovery plan.
- [ ] Configure recurring database and photo-storage backup/export procedures and test restoration. Database backups do not, by themselves, prove that private Storage object files are backed up.
- [ ] Verify account deletion and data export, including a process for deleting a departing business's stored photos.
- [ ] Add basic monitoring, a support contact route and an incident-response procedure.
- [ ] Publish an accurate privacy notice and terms after the legal/business details have been reviewed.
- [ ] Document the limits of the pilot and the data types the product does and does not need.

## Gate 3 — controlled pilot

Start with 3–5 businesses that have agreed to a defined test period and a named point of contact.

For each business:
- Confirm who owns the workspace and who is authorised to access it.
- Explain the current limitations and support channel.
- Complete an onboarding call using fictional/sample data first.
- Ensure they understand the backup and recovery process.
- Agree the pilot duration, success measures, feedback cadence and exit/data-deletion process.
- Obtain any required data-processing arrangements before they enter personal customer data.
- Check in at least weekly and record real product issues, not just feature requests.

Suggested measures:
- Time from first login to a completed first enquiry.
- Whether an enquiry is converted through quote, job and invoice.
- Weekly active use and repeat use of the same workflow.
- Number of missed follow-ups the user says the system prevented.
- User-reported time saved or admin reduced.
- Critical errors, data loss, sync conflicts and support requests.
- Whether users ask to continue using the product after the pilot.

Do not count logins alone as product-market fit.

## Gate 4 — paid self-serve launch

- [ ] Move high-volume collections out of the monolithic JSON workspace into relational tables with explicit tenant-level RLS.
- [ ] Add staff invitations, membership management and role-based permissions.
- [ ] Integrate Stripe Checkout or equivalent subscription purchase flow.
- [ ] Add secure server-side subscription webhook handling, cancellation and entitlement checks.
- [ ] Define subscription plans, limits, trial terms, billing support and refund/cancellation process.
- [ ] Complete a security review, restore drill and operational runbook.
- [ ] Complete privacy, terms, retention, deletion, processor and support review.
- [ ] Test onboarding, payment, cancellation and account deletion from a clean customer account.

## Launch decision

A small pilot can begin only after Gates 1 and 2 are sufficiently complete and the pilot's privacy/data-handling arrangements are in place. Public self-serve launch should wait until Gate 4 is complete.

Keep the pilot manual and small. Do not add Stripe or complex staff features just to get the first few businesses testing the core workflow.
