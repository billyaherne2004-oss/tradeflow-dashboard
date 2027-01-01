import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startTradeflowServer } from "./serve-tradeflow.mjs";

const server = await startTradeflowServer(4173);
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const pageErrors = [];

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("Failed to load resource") && !message.text().includes("supabase-js")) {
      pageErrors.push(message.text());
    }
  });
  // The local-preview smoke test does not need to call the live Supabase CDN.
  await page.route("https://cdn.jsdelivr.net/**", (route) => route.fulfill({ status: 200, contentType: "application/javascript", body: "window.supabase = undefined;" }));
  await page.goto("http://127.0.0.1:4173", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#overview.page.active");

  const desktopPages = [
    "overview", "enquiries", "customers", "quotes", "jobs",
    "calendar", "followups", "invoices", "revenue", "website",
    "assistant", "settings"
  ];
  for (const name of desktopPages) {
    await page.locator('.nav[data-page="' + name + '"]').click();
    const active = await page.locator("#" + name).evaluate((node) => node.classList.contains("active"));
    assert.equal(active, true, "Desktop navigation should open " + name);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    assert.equal(overflow, false, "Desktop page should not overflow horizontally: " + name);
  }

  await page.locator("#themeToggle").click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark", "Dark mode should toggle on.");
  await page.locator("#themeToggle").click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "light", "Light mode should toggle back on.");

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("tradeflowData") || "null"));
  assert.ok(stored && Array.isArray(stored.enquiries) && Array.isArray(stored.customers), "Local preview data should persist.");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#overview.page.active");

  const mobileDirectPages = ["overview", "enquiries", "jobs", "calendar"];
  for (const name of mobileDirectPages) {
    await page.locator('.mobile-nav-item[data-page="' + name + '"]').click();
    const active = await page.locator("#" + name).evaluate((node) => node.classList.contains("active"));
    assert.equal(active, true, "Mobile navigation should open " + name);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    assert.equal(overflow, false, "Mobile page should not overflow horizontally: " + name);
  }

  await page.locator("#mobileMoreTrigger").click();
  await page.locator('.mobile-more-item[data-page="customers"]').click();
  assert.equal(
    await page.locator("#customers").evaluate((node) => node.classList.contains("active")),
    true,
    "Mobile More menu should open Customers"
  );
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  assert.equal(mobileOverflow, false, "Mobile Customers page should not overflow horizontally.");

  assert.deepEqual(pageErrors, [], "Browser should not emit JavaScript errors.");
  console.log("Tradeflow browser smoke test passed.");
  console.log("- Desktop navigation across 12 main work areas");
  console.log("- Dark/light theme toggle");
  console.log("- Local preview persistence");
  console.log("- Mobile navigation and horizontal overflow checks");
} finally {
  await browser.close();
  await new Promise((resolvePromise) => server.close(resolvePromise));
}
