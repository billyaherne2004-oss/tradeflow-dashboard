# Hosted Supabase test runbook — Tradeflow

**Purpose:** verify the actual hosted Auth, Data API and private Storage flows before any customer business is onboarded.

The hosted database/RLS test already passed 13/13 rollback-only checks with simulated identities. The local CI suite is being extended to use two separately signed-in local Auth users through the HTTP APIs. Neither result replaces the following real hosted test.

## Safety rules

- Use only two test accounts controlled by the project owner.
- Use a disposable test business and fictional contact details.
- Do not use a customer's name, phone number, address, quote, invoice or photo.
- Never send passwords, access tokens, refresh tokens, service-role keys or screenshots containing tokens to anyone.
- Do not add a service-role key to the browser, repository, Cloudflare Pages or public CI logs.
- Record pass/fail and a short error message only; redact email addresses from shared test evidence.

## Before starting

1. Confirm the deployed beta URL uses HTTPS, or run against the local server at `http://localhost:4173`.
2. Confirm the exact app origin is present in Supabase Authentication → URL Configuration → Redirect URLs.
3. Ensure the test users can access separate email inboxes for confirmation and password-reset messages.
4. Confirm that the current single hosted test workspace is safe to preserve. Do not overwrite or delete it unless the owner has explicitly identified it as disposable.

## Account A — first test business

1. Open the app and create/sign in to an account controlled by the owner. If the existing hosted test account is the owner's, use it; do not create a duplicate without checking.
2. Complete email confirmation if prompted.
3. Create a business called `Tradeflow Hosted Test A` only if it does not overwrite a business the owner wants to keep.
4. Create one fictional enquiry and convert it to a quote and job.
5. Add a fictional invoice/payment record.
6. Upload a small, non-personal test image to the job.
7. Reload and confirm workspace records and the photo still display.
8. Export a backup. Confirm that the JSON export includes photo image data.

## Account B — independent second identity

1. Open a separate private/incognito browser session.
2. Create a second account using a different email inbox controlled by the owner.
3. Confirm the email and sign in.
4. Create `Tradeflow Hosted Test B` with a separate fictional enquiry and job.
5. Confirm Account B sees its own business and does not see Account A's business or records.
6. Confirm Account B cannot download Account A's private job photo, even if it is given the exact object path.
7. Confirm Account B cannot upload a file into Account A's business folder.
8. Sign out and confirm the session no longer gives access to the workspace.

## Recovery and backup tests

- Request password recovery for Account A and use the email link.
- Confirm the recovery link returns to the exact beta origin and allows a new password.
- Restore Account A's backup into a disposable test workspace, not the original business.
- Confirm job photos are transferred to the destination workspace and do not retain the source business's Storage path.
- Verify the old and restored workspaces remain isolated.

## Concurrency test

1. Sign in to the same test business in two separate browser sessions.
2. Load the same workspace in both.
3. Save a change in Session A.
4. Attempt to save a different stale change from Session B.
5. Confirm Tradeflow detects the version conflict and offers a safe reload/retry path rather than silently overwriting the newer data.

## Evidence sheet

| Test | Result | Date | Notes (no tokens or personal data) |
|---|---|---|---|
| Account A email confirmation | Not run | | |
| Account A sign-in / sign-out | Not run | | |
| Account A workspace save / reload | Not run | | |
| Account A photo upload / view / download | Not run | | |
| Account A photo-inclusive backup / restore | Not run | | |
| Account B email confirmation | Not run | | |
| Account B sign-in / sign-out | Not run | | |
| Business and workspace isolation | Not run | | |
| Private Storage read / write isolation | Not run | | |
| Password recovery | Not run | | |
| Two-session stale-save handling | Not run | | |

## Completion rule

Do not mark this gate complete until two distinct hosted accounts have completed the relevant tests on the actual deployed beta origin and a photo-inclusive restore has been verified. Local CI checks and simulated hosted database claims are supporting evidence, not a substitute.
