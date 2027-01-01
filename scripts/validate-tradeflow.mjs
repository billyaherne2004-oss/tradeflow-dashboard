import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const html = read("../index.html");
const cloud = read("../js/tradeflow-cloud.js");
const migration = read("../supabase/migrations/20270101175845_tradeflow_cloud_foundation.sql");
const policyMigration = read("../supabase/migrations/20270101180203_tradeflow_policy_and_indexes.sql");
const tenantTests = read("../supabase/tests/tradeflow_tenant_isolation.test.sql");
const hostingHeaders = read("../_headers");

const inlineScripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  .map((match) => match[1])
  .filter((source) => source.trim().length > 0);

assert.equal(inlineScripts.length, 1, "Expected one inline application script.");
for (const [index, source] of inlineScripts.entries()) {
  assert.doesNotThrow(() => new Function(source), "Inline script " + (index + 1) + " must parse.");
}
assert.doesNotThrow(() => new Function(cloud), "Cloud adapter must parse.");
for (const header of ["X-Content-Type-Options: nosniff", "X-Frame-Options: DENY", "Referrer-Policy: strict-origin-when-cross-origin", "Permissions-Policy: camera=(), microphone=(), geolocation=()"]) {
  assert.ok(hostingHeaders.includes(header), "Cloudflare deployment must set " + header + ".");
}

assert.match(html, /https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2/, "Supabase v2 browser bundle must be loaded.");
assert.match(html, /src="\.\/js\/tradeflow-cloud\.js"/, "Cloud adapter must be loaded.");
assert.match(html, /window\.TradeflowApp\s*=/, "App bridge must be present.");
assert.match(html, /id="welcomeScreen"/, "Public Tradeflow welcome screen must be present.");
assert.match(html, /id="appShell" hidden/, "Business app shell must be hidden until a cloud workspace is authenticated.");
assert.match(html, /id="cloudAuthPanel"/, "Welcome screen must contain the existing sign-in and create-account form.");
assert.match(html, /onclick="TradeflowCloud\.signIn\(\)"/, "Welcome screen must offer sign-in.");
assert.match(html, /onclick="TradeflowCloud\.signUp\(\)"/, "Welcome screen must offer account creation.");
assert.match(html, /id="cloudContinueButton"/, "Signed-in users must be able to return from account management to their workspace.");
assert.match(html, /function showTradeflowWelcome\(/, "The unauthenticated welcome route must be available.");
assert.match(html, /function showTradeflowApp\(/, "Authenticated workspace routing must be available.");
assert.match(cloud, /window\.TradeflowUI\.showApp\(\)/, "A cloud workspace must open the app only after it is selected.");
assert.match(cloud, /window\.TradeflowUI\.showWelcome\(\)/, "Sign-out and unauthenticated states must return to the welcome screen.");
assert.match(cloud, /create_business_with_owner/, "Cloud onboarding RPC must be used.");
assert.match(cloud, /save_workspace/, "Versioned workspace save RPC must be used.");
assert.match(html, /id="cloudMigrationNotice"/, "Cloud setup notice must have a stable element ID.");
assert.match(cloud, /function updateCloudMigrationNotice\(/, "Cloud migration notice must reflect the live connection state.");
assert.match(html, /id="prototypeDataNotice"/, "Prototype safety notice must have a stable element ID.");
assert.match(cloud, /Cloud workspace active: records are stored in your Supabase workspace/, "Safety notice must describe cloud mode accurately.");
assert.match(cloud, /WORKSPACE_VERSION_CONFLICT|40001/, "Stale workspace saves must be detected.");
assert.match(cloud, /tradeflowLocalBeforeCloud:/, "Local data must be backed up before cloud load.");

assert.match(cloud, /async function downloadJobPhoto\(/, "Cloud photo backups must download their private Storage objects.");
assert.ok(cloud.includes("client.storage.from(PHOTO_BUCKET).download(path)"), "Cloud photo downloads must use the private photo bucket.");
assert.match(html, /formatVersion:3/, "New backups must use the photo-complete version 3 format.");
assert.ok(html.includes("window.TradeflowCloud.downloadJobPhoto(photo.storagePath)"), "Backup export must include private cloud photo bytes.");
assert.ok(html.includes("window.TradeflowCloud.uploadJobPhoto(photo.jobId,photo.id,blob)"), "Cloud restore must upload photo bytes into the active workspace.");
assert.match(html, /function exportCsv\(/, "Business data CSV export must be available.");
assert.match(html, /id="csvExportType"/, "CSV export must let users choose a record group.");
assert.match(html, /text\/csv;charset=utf-8/, "CSV export must use a UTF-8 CSV Blob.");
assert.match(html, /record_type:entry\[0\]/, "Combined CSV exports must retain each row's record type.");
assert.match(html, /function csvEscape\(/, "CSV values must be escaped before download.");
assert.ok(html.includes('if(typeof value==="string"&&/^\\s*[=+@-]/.test(text)'), "CSV export must guard against spreadsheet formula injection.");
assert.ok(html.includes('new Blob(["\\uFEFF",csv]'), "CSV exports must include a UTF-8 BOM.");



const markup = html
  .replace(/<script[\s\S]*?<\/script>/gi, "")
  .replace(/<style[\s\S]*?<\/style>/gi, "");
const ids = [...markup.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
assert.deepEqual(duplicates, [], "Duplicate static element IDs found: " + duplicates.join(", "));

const pages = [...html.matchAll(/<section class="page(?: active)?" id="([^"]+)"/g)].map((match) => match[1]);
assert.equal(pages.length, 15, "Expected all 15 Tradeflow work areas and detail workspaces.");

for (const table of ["businesses", "business_memberships", "workspace_snapshots"]) {
  assert.match(migration, new RegExp("alter table public\\." + table + " enable row level security", "i"), "RLS must be enabled on " + table + ".");
}
assert.match(migration, /create policy[\s\S]+authenticated/i, "Authenticated access policies must exist.");
assert.match(migration, /create or replace function public\.create_business_with_owner[\s\S]*?security invoker/i, "Business creation RPC must use invoker rights.");
assert.match(migration, /create or replace function public\.save_workspace[\s\S]*?security invoker/i, "Workspace save RPC must use invoker rights.");
assert.match(migration, /set search_path = ''/i, "Private helper functions must pin the search path.");
assert.match(policyMigration, /create policy "Members can read their businesses"/i, "Consolidated business read policy must be present.");
assert.match(policyMigration, /create index if not exists businesses_owner_user_id_idx/i, "Business owner FK must be indexed.");
assert.match(policyMigration, /create index if not exists workspace_snapshots_updated_by_idx/i, "Workspace updated-by FK must be indexed.");

assert.match(tenantTests, /select plan\(15\)/, "Two-user tenant isolation test must declare its expected checks.");
assert.match(tenantTests, /User A cannot save User B workspace/, "Tenant isolation test must block cross-business saves.");
assert.match(tenantTests, /User B cannot save User A workspace/, "Tenant isolation test must cover both directions.");
assert.match(tenantTests, /rollback;/i, "Tenant isolation test fixtures must roll back.");

console.log("Tradeflow validation passed.");
console.log("- " + inlineScripts.length + " inline application script parsed");
console.log("- Cloud adapter parsed");
console.log("- Static IDs are unique");
console.log("- " + pages.length + " work areas present");
console.log("- Cloud onboarding, version checks and RLS migration markers present");
