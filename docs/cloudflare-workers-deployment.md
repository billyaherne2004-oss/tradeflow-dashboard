# Cloudflare Workers deployment — Tradeflow beta

**Target:** controlled beta deployment from `refinement/product-foundations` using Cloudflare Workers Builds and static assets.

## Current deployment configuration

Tradeflow is a static HTML/CSS/JavaScript application with a Supabase backend. The repository includes a Wrangler configuration that publishes only the reviewed static bundle from `dist/`.

Cloudflare project:
- Worker name: `tradeflow-dashboard`
- Production branch: `refinement/product-foundations`
- Root directory: repository root (`/`)
- Build command: `node scripts/build-static-site.mjs`
- Deploy command: `npx wrangler deploy`

The repository's `wrangler.jsonc` sets the static asset directory to `./dist` and SPA fallback handling. The build script deliberately copies only:
- `dist/index.html`
- `dist/js/tradeflow-cloud.js`
- `dist/_headers`

The `_headers` file applies security response headers to the static assets. Migrations, SQL tests, internal scripts and documentation are not published.

## Configure Cloudflare Workers Builds

1. Open **Workers & Pages → tradeflow-dashboard → Settings → Builds → Production**.
2. Set **Production branch** to `refinement/product-foundations`.
3. Set **Build command** to `node scripts/build-static-site.mjs`.
4. Keep **Deploy command** as `npx wrangler deploy`.
5. Keep **Root directory** as `/`.
6. Do not add build variables or secrets for this static build.
7. Save the settings. Saving configuration does not necessarily start a new build; a new commit pushed to the configured production branch will trigger one.
8. Inspect the new build log. Confirm that the Wrangler configuration uses `./dist` as the static asset directory and that only the three expected output files are uploaded.

The Workers Builds Git integration needs access only to this repository. Do not grant unrelated repository permissions where GitHub offers a selected-repositories option.

## Secrets and Supabase

The browser app uses the Supabase Project URL and public publishable key. These are intended for public browser clients. Do not add a Supabase secret key or `service_role` key as a Cloudflare variable, commit it to GitHub, or place it in browser code.

After confirming the exact deployed origin (for example, `https://tradeflow-dashboard.<account>.workers.dev`):

1. Open Supabase Dashboard → Authentication → URL Configuration.
2. Set **Site URL** to the deployed origin.
3. Add the deployed origin with `/**` to **Redirect URLs**.
4. Keep `http://localhost:4173/**` during local testing.
5. Save.

Do not copy an example hostname literally; use the actual Cloudflare hostname.

## Controlled beta smoke test

Use a test account and fictional business records only:
- Open the deployed URL over HTTPS.
- Confirm the cloud workspace connection status.
- Sign up and confirm the authentication email.
- Sign out and sign back in.
- Request a password reset and confirm the link returns to the deployed app.
- Create a test enquiry, quote and job; reload and confirm they persist.
- Upload, view and download a job photo.
- Export a backup and verify it contains the image data.
- Restore into a separate test business/workspace and verify the image is uploaded there.
- Confirm an unrelated user cannot view the test business or its private photo.
- Check browser developer tools for failed scripts, API errors or mixed-content warnings.

Do not invite customer businesses or use real customer personal data until hosted two-account, backup/restore, support, privacy and incident gates are complete.

## Release safety

- Keep the beta production branch set to `refinement/product-foundations`.
- Do not switch the Worker to `main` automatically.
- Do not merge PR #1 until the owner has reviewed and approved it.
- Treat this as a controlled technical beta, not a public paid launch.

## Remaining account-owner tasks

The account owner must authorise the GitHub app and Cloudflare project. A custom domain, reliable SMTP sender and any paid plan choice are separate decisions. No custom domain or SMTP sender has been configured.
