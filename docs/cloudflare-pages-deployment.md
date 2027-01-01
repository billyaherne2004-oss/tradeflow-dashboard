# Cloudflare Pages deployment — Tradeflow beta

**Target:** controlled beta deployment from `refinement/product-foundations`  
**Status:** repository build configuration is ready; Cloudflare account authorisation and project creation are still manual.

## Why Cloudflare Pages

Tradeflow is currently a static HTML/CSS/JavaScript application with a Supabase backend. Cloudflare Pages can deploy a GitHub-linked static site and provides HTTPS on its `pages.dev` hostname. A custom domain is optional for the first controlled beta.

Do not use Vercel Hobby for this commercial SaaS pilot: its Hobby plan is restricted to personal, non-commercial use. Cloudflare Pages is the selected host for this setup.

## Create the Pages project

1. Sign in to the Cloudflare account that will own Tradeflow's hosting.
2. Open **Workers & Pages** and choose **Create application → Pages → Connect to Git**.
3. Authorise Cloudflare's GitHub app to access the `billyaherne2004-oss/tradeflow-dashboard` repository. Grant access only to the Tradeflow repository where the GitHub setup offers that choice.
4. Select `billyaherne2004-oss/tradeflow-dashboard`.
5. Configure the build:
   - Project name: `tradeflow-beta` (or another available name).
   - Production branch: `refinement/product-foundations`.
   - Framework preset: `None` / static HTML.
   - Build command: `node scripts/build-static-site.mjs`.
   - Build output directory: `dist`.
   - Root directory: repository root.
6. Start the first deployment.

The build requires no Cloudflare API token or Supabase secret. The browser app contains only the Supabase project URL and public publishable key. Do not add a Supabase secret/service-role key as a Cloudflare environment variable.

The build script deliberately publishes only:
- `dist/index.html`
- `dist/js/tradeflow-cloud.js`
- `dist/_headers`

It excludes migrations, SQL tests, internal scripts and documentation.

## Configure Supabase Auth after the first deployment

Once Cloudflare displays the final Pages URL, for example `https://tradeflow-beta.pages.dev`:

1. Open Supabase Dashboard → Authentication → URL Configuration.
2. Set the **Site URL** to the deployed Pages origin.
3. Add the exact Pages origin and path wildcard to **Redirect URLs**:
   `https://tradeflow-beta.pages.dev/**`
4. Keep the local development redirect during testing:
   `http://localhost:4173/**`
5. Save the changes.

Do not copy the example hostname literally; use the exact hostname Cloudflare assigns.

## Smoke test the beta deployment

Use a test account and fictional business records only:
- Open the Pages URL over HTTPS.
- Confirm the cloud workspace connection status.
- Sign up and confirm the authentication email.
- Sign out and sign back in.
- Request a password reset and confirm the link returns to the deployed app.
- Create a test enquiry, quote and job; reload and confirm they persist.
- Upload, view and download a job photo.
- Export a backup and verify it contains the image data.
- Restore into a separate test business/workspace and verify the image is uploaded there.
- Confirm an unrelated user cannot view the test business or its private photo.
- Open browser developer tools and confirm there are no failed scripts, API errors or mixed-content warnings.

Do not invite customer businesses or use real customer personal data until the hosted two-account test, backup/restore, support, privacy and incident gates are complete.

## Branch and release safety

- Keep the Pages **production branch** set to `refinement/product-foundations` for the beta.
- Do not switch it to `main` automatically.
- Do not merge PR #1 until the owner has reviewed and approved it.
- Treat this as a controlled beta deployment, not a public paid launch.

## What still requires the account owner

Cloudflare's GitHub connection and Pages project creation must be authorised by the account owner. No Cloudflare account has been connected or modified from this repository yet. A custom domain, SMTP sender and any paid plan choice are separate decisions.
