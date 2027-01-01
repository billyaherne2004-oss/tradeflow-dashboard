import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const html = read("../index.html");
const cloud = read("../js/tradeflow-cloud.js");
const migration = read("../supabase/migrations/20270101175845_tradeflow_cloud_foundation.sql");
const policyMigration = read("../supabase/migrations/20270101180203_tradeflow_policy_and_indexes.sql");

const inlineScripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  .map((match) => match[1])
  .filter((source) => source.trim().length > 0);

assert.equal(inlineScripts.length, 1, "Expected one inline application script.");
for (const [index, source] of inlineScripts.entries()) {
  assert.doesNotThrow(() => new Function(source), "Inline script " + (index + 1) + " must parse.");
}
assert.doesNotThrow(() => new Function(cloud), "Cloud adapter must parse.");

assert.match(html, /https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2/, "Supabase v2 browser bundle must be loaded.");
assert.match(html, /src="\.\/js\/tradeflow-cloud\.js"/, "Cloud adapter must be loaded.");
assert.match(html, /window\.TradeflowApp\s*=/, "App bridge must be present.");
assert.match(cloud, /create_business_with_owner/, "Cloud onboarding RPC must be used.");
assert.match(cloud, /save_workspace/, "Versioned workspace save RPC must be used.");
assert.match(cloud, /WORKSPACE_VERSION_CONFLICT|40001/, "Stale workspace saves must be detected.");
assert.match(cloud, /tradeflowLocalBeforeCloud:/, "Local data must be backed up before cloud load.");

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
assert.match(migration, /set search_path = ''/i, "SECURITY DEFINER functions must pin the search path.");

console.log("Tradeflow validation passed.");
console.log("- " + inlineScripts.length + " inline application script parsed");
console.log("- Cloud adapter parsed");
console.log("- Static IDs are unique");
console.log("- " + pages.length + " work areas present");
console.log("- Cloud onboarding, version checks and RLS migration markers present");
