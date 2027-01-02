import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";

const outputDirectory = resolve("dist");
const topLevel = (await readdir(outputDirectory)).sort();
assert.deepEqual(
  topLevel,
  ["_headers", "index.html", "js"].sort(),
  "Only the application shell, headers and browser adapter should be published."
);

const indexPath = resolve(outputDirectory, "index.html");
const cloudPath = resolve(outputDirectory, "js/tradeflow-cloud.js");
const headersPath = resolve(outputDirectory, "_headers");
assert.ok((await stat(indexPath)).isFile(), "Published index.html must exist.");
assert.ok((await stat(cloudPath)).isFile(), "Published cloud adapter must exist.");
assert.ok((await stat(headersPath)).isFile(), "Published Cloudflare Pages headers must exist.");

const html = await readFile(indexPath, "utf8");
const cloud = await readFile(cloudPath, "utf8");
const headers = await readFile(headersPath, "utf8");
assert.ok(html.includes('./js/tradeflow-cloud.js'), "The published app must load its cloud adapter.");
assert.ok(cloud.includes("downloadJobPhoto"), "The published cloud adapter must include photo backup support.");
for (const forbidden of ["supabase/", "docs/", ".github/", "scripts/"]) {
  assert.ok(!topLevel.includes(forbidden.replace("/", "")), "Internal project materials must not be published.");
}
for (const header of ["X-Content-Type-Options: nosniff", "X-Frame-Options: DENY", "Referrer-Policy: strict-origin-when-cross-origin", "Permissions-Policy: camera=(), microphone=(), geolocation=()"]) {
  assert.ok(headers.includes(header), "Published headers must include " + header + ".");
}

console.log("Tradeflow static deployment bundle validated.");
console.log("- Application entry point and Supabase adapter are present.");
console.log("- Internal source, migrations, tests and documentation are not in the bundle.");
console.log("- Cloudflare Pages security headers are present.");
