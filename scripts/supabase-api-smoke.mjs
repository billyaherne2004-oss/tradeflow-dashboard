import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

function parseEnv(source) {
  const values = {};
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      try { value = JSON.parse(value); } catch {}
    }
    values[match[1]] = value;
  }
  return values;
}

const statusOutput = execFileSync("supabase", ["status", "--env", "--output-format", "text"], { encoding: "utf8" });
const local = parseEnv(statusOutput);
const apiUrl = local.API_URL || local.SUPABASE_URL;
const anonKey = local.ANON_KEY || local.SUPABASE_ANON_KEY;
const serviceKey = local.SERVICE_ROLE_KEY || local.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(apiUrl && anonKey && serviceKey, "Supabase local status must expose API_URL, ANON_KEY and SERVICE_ROLE_KEY.");

const bucket = "tradeflow-job-photos";
const password = "Tradeflow-Local-E2E-987!";
const tag = randomUUID().replaceAll("-", "").slice(0, 16);
const createdUsers = [];
const businessIds = [];
let photoPath = "";
let photoUploaded = false;

function headers(apiKey, token, extra = {}) {
  return {
    apikey: apiKey,
    Authorization: "Bearer " + token,
    ...extra
  };
}

async function request(path, options = {}) {
  const response = await fetch(apiUrl + path, options);
  const text = await response.text();
  let body = text;
  try { body = text ? JSON.parse(text) : null; } catch {}
  return { ok: response.ok, status: response.status, body, text };
}

function requireOk(result, label) {
  assert.ok(result.ok, label + " failed (HTTP " + result.status + "): " + String(result.text).slice(0, 500));
}

async function createUser(label) {
  const email = "tradeflow-" + label + "-" + tag + "@example.com";
  const result = await request("/auth/v1/admin/users", {
    method: "POST",
    headers: headers(serviceKey, serviceKey, { "content-type": "application/json" }),
    body: JSON.stringify({ email, password, email_confirm: true })
  });
  requireOk(result, "Create temporary Auth user " + label);
  const user = result.body && (result.body.user || result.body);
  assert.ok(user && user.id, "Auth Admin API should return a user ID.");
  createdUsers.push(user.id);
  const signIn = await request("/auth/v1/token?grant_type=password", {
    method: "POST",
    headers: headers(anonKey, anonKey, { "content-type": "application/json" }),
    body: JSON.stringify({ email, password })
  });
  requireOk(signIn, "Sign in temporary Auth user " + label);
  assert.ok(signIn.body && signIn.body.access_token, "Password sign-in should return a bearer access token.");
  return { id: user.id, email, token: signIn.body.access_token };
}

async function createBusiness(user, name) {
  const result = await request("/rest/v1/rpc/create_business_with_owner", {
    method: "POST",
    headers: headers(anonKey, user.token, { "content-type": "application/json" }),
    body: JSON.stringify({
      p_name: name,
      p_business_type: "Local API test",
      p_currency: "GBP",
      p_vat_registered: false
    })
  });
  requireOk(result, "Create business for " + name);
  const id = typeof result.body === "string" ? result.body : result.body && result.body.id;
  assert.ok(id, "Business creation RPC should return the new business UUID.");
  businessIds.push(id);
  return id;
}

async function saveWorkspace(user, businessId, data, expectedVersion) {
  return request("/rest/v1/rpc/save_workspace", {
    method: "POST",
    headers: headers(anonKey, user.token, { "content-type": "application/json" }),
    body: JSON.stringify({
      p_business_id: businessId,
      p_data: data,
      p_expected_version: expectedVersion
    })
  });
}

async function readIds(table, user) {
  const result = await request("/rest/v1/" + table + "?select=id", {
    headers: headers(anonKey, user.token)
  });
  requireOk(result, "Read own " + table);
  return Array.isArray(result.body) ? result.body.map((row) => row.id) : [];
}

async function deleteTestData() {
  const cleanupFailures = [];
  if (photoUploaded) {
    const removed = await request("/storage/v1/object/" + bucket, {
      method: "DELETE",
      headers: headers(serviceKey, serviceKey, { "content-type": "application/json" }),
      body: JSON.stringify({ prefixes: [photoPath] })
    });
    if (!removed.ok) cleanupFailures.push("photo object: HTTP " + removed.status);
  }
  for (const businessId of businessIds.reverse()) {
    const removed = await request("/rest/v1/businesses?id=eq." + businessId, {
      method: "DELETE",
      headers: headers(serviceKey, serviceKey, { Prefer: "return=minimal" })
    });
    if (!removed.ok) cleanupFailures.push("business " + businessId + ": HTTP " + removed.status);
  }
  for (const userId of createdUsers.reverse()) {
    const removed = await request("/auth/v1/admin/users/" + userId, {
      method: "DELETE",
      headers: headers(serviceKey, serviceKey)
    });
    if (!removed.ok) cleanupFailures.push("Auth user " + userId + ": HTTP " + removed.status);
  }
  if (cleanupFailures.length) {
    throw new Error("Local API smoke-test cleanup failed: " + cleanupFailures.join("; "));
  }
}

let checks = 0;
try {
  const userA = await createUser("a");
  const userB = await createUser("b");
  checks += 2;

  const businessA = await createBusiness(userA, "Tradeflow API Test A");
  const businessB = await createBusiness(userB, "Tradeflow API Test B");
  checks += 2;

  const ownA = await readIds("businesses", userA);
  const ownB = await readIds("businesses", userB);
  assert.deepEqual(ownA, [businessA], "User A must see only their own business.");
  assert.deepEqual(ownB, [businessB], "User B must see only their own business.");
  checks += 2;

  const memberA = await request("/rest/v1/business_memberships?select=business_id,user_id", {
    headers: headers(anonKey, userA.token)
  });
  requireOk(memberA, "Read User A memberships");
  assert.deepEqual(memberA.body.map((row) => row.business_id), [businessA], "User A must see only their own membership.");
  checks += 1;

  const saveA = await saveWorkspace(userA, businessA, {
    enquiries: [{ id: "api-test-enquiry", name: "API Integration Test" }],
    customers: [],
    quotes: [],
    jobs: [],
    followups: [],
    events: [],
    invoices: []
  }, 1);
  requireOk(saveA, "Save User A workspace");
  assert.equal(Array.isArray(saveA.body) ? saveA.body[0].version : null, 2, "The first save should increment the workspace version.");
  checks += 1;

  const staleSave = await saveWorkspace(userA, businessA, { enquiries: [], customers: [], quotes: [], jobs: [], followups: [], events: [], invoices: [] }, 1);
  assert.equal(staleSave.ok, false, "A stale save must be rejected.");
  assert.ok(String(staleSave.text).includes("WORKSPACE_VERSION_CONFLICT"), "A stale save must return the explicit version conflict.");
  checks += 1;

  const crossRead = await request("/rest/v1/workspace_snapshots?select=business_id&business_id=eq." + businessB, {
    headers: headers(anonKey, userA.token)
  });
  requireOk(crossRead, "Attempt cross-business workspace read");
  assert.deepEqual(crossRead.body, [], "User A must not see User B's workspace.");
  checks += 1;

  const crossSave = await saveWorkspace(userA, businessB, {
    enquiries: [], customers: [], quotes: [], jobs: [], followups: [], events: [], invoices: []
  }, 1);
  assert.equal(crossSave.ok, false, "Cross-business workspace saves must be rejected.");
  assert.ok([400, 403].includes(crossSave.status), "Cross-business save should be denied by Auth/RLS.");
  checks += 1;

  const jobId = randomUUID();
  const photoId = randomUUID();
  photoPath = businessA + "/" + jobId + "/" + photoId + ".jpg";
  const photoBytes = new TextEncoder().encode("tradeflow-private-photo-test");
  const uploadA = await request("/storage/v1/object/" + bucket + "/" + photoPath, {
    method: "POST",
    headers: headers(anonKey, userA.token, {
      "content-type": "image/jpeg",
      "x-upsert": "false"
    }),
    body: photoBytes
  });
  requireOk(uploadA, "User A upload private job photo");
  photoUploaded = true;
  checks += 1;

  const downloadA = await request("/storage/v1/object/authenticated/" + bucket + "/" + photoPath, {
    headers: headers(anonKey, userA.token)
  });
  requireOk(downloadA, "User A download own private job photo");
  assert.equal(downloadA.text, "tradeflow-private-photo-test", "User A should receive the uploaded photo bytes.");
  checks += 1;

  const downloadB = await request("/storage/v1/object/authenticated/" + bucket + "/" + photoPath, {
    headers: headers(anonKey, userB.token)
  });
  assert.equal(downloadB.ok, false, "User B must not download User A's private job photo.");
  checks += 1;

  const uploadB = await request("/storage/v1/object/" + bucket + "/" + photoPath, {
    method: "POST",
    headers: headers(anonKey, userB.token, {
      "content-type": "image/jpeg",
      "x-upsert": "false"
    }),
    body: new TextEncoder().encode("unauthorised-photo")
  });
  assert.equal(uploadB.ok, false, "User B must not upload into User A's private folder.");
  checks += 1;

  console.log("Tradeflow local Auth/Data/Storage API integration passed.");
  console.log("- " + checks + " live API assertions passed using two independently signed-in local users.");
} finally {
  await deleteTestData();
}
