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


  // Exercise the complete local-preview trading journey. The cloud connector is
  // deliberately unavailable in this smoke test; hosted sync is tested separately.
  await page.locator('.nav[data-page="overview"]').click();
  await page.locator("#overview .dashboard-actions button.primary").click();
  const enquiryName = "E2E Workflow Customer";
  await page.locator('#formFields [name="name"]').fill(enquiryName);
  await page.locator('#formFields [name="phone"]').fill("07123456789");
  await page.locator('#formFields [name="email"]').fill("e2e@example.test");
  await page.locator('#formFields [name="service"]').fill("Kitchen tap replacement");
  await page.locator('#formFields [name="value"]').fill("375");
  await page.locator('#formFields [name="source"]').selectOption("Website");
  await page.locator('#formFields [name="notes"]').fill("Created by automated end-to-end workflow test.");
  await page.locator("#recordForm button[type=submit]").click();

  let journeyData = await page.evaluate(() => JSON.parse(localStorage.getItem("tradeflowData") || "null"));
  const enquiry = journeyData.enquiries.find((item) => item.name === enquiryName);
  assert.ok(enquiry, "A new enquiry should be created and saved.");

  await page.evaluate((id) => openEnquiry(id), enquiry.id);
  await page.locator("#enquiryDetail button", { hasText: "Create quote from enquiry" }).click();
  await page.locator("#qService").fill("Kitchen tap replacement");
  await page.locator("#qStatus").selectOption("Accepted");
  await page.locator("#qVatOn").uncheck();
  await page.locator('#qItems .qrow input[placeholder="Description"]').fill("Supply and fit kitchen tap");
  await page.locator("#qItems .qrow input[type=number]").nth(0).fill("1");
  await page.locator("#qItems .qrow input[type=number]").nth(1).fill("375");
  await page.locator("#quoteModal button.primary", { hasText: "Save quote" }).click();
  await page.waitForFunction(() => {
    const modal = document.querySelector("#jobSchedulingModal");
    return modal && modal.style.display === "flex";
  });

  journeyData = await page.evaluate(() => JSON.parse(localStorage.getItem("tradeflowData") || "null"));
  const quote = journeyData.quotes.find((item) => item.sourceEnquiryId === enquiry.id);
  assert.ok(quote, "The enquiry should convert into a quote.");
  assert.equal(quote.status, "Accepted", "The test quote should be accepted.");
  assert.equal(quote.value, 375, "The quote total should match the entered item value.");

  const job = journeyData.jobs.find((item) => item.sourceQuoteId === quote.id);
  assert.ok(job, "An accepted quote should create a linked job.");
  assert.equal(job.value, 375, "The job should carry the accepted quote value.");
  await page.locator("#jobSchedulingModal button", { hasText: "Close" }).click();
  await page.locator("#enquiryDetail button.enquiry-back-button").click();

  await page.locator('.nav[data-page="invoices"]').click();
  await page.locator('#invoices button[onclick="openInvoice()"]').click();
  await page.locator("#iJob").selectOption(job.id);
  await page.locator("#iService").fill("Kitchen tap replacement");
  await page.locator("#invoiceSaveButton").click();

  journeyData = await page.evaluate(() => JSON.parse(localStorage.getItem("tradeflowData") || "null"));
  const invoice = journeyData.invoices.find((item) => item.jobId === job.id);
  assert.ok(invoice, "A job should produce a linked invoice.");
  assert.equal(invoice.value, 375, "The invoice should retain the accepted quote value.");

  const e2eInvoiceRow = () => page.locator("#invoices article.invoice-row").filter({ hasText: invoice.number });
  await page.waitForFunction((number) => Array.from(document.querySelectorAll("#invoices article.invoice-row")).some((row) => row.innerText.includes(number)), invoice.number);
  await e2eInvoiceRow().locator("button", { hasText: "Record payment" }).click();
  await page.locator("#invoicePaymentMethod").fill("Bank transfer");
  await page.locator("#invoicePaymentModal button.primary", { hasText: "Record payment" }).click();

  journeyData = await page.evaluate(() => JSON.parse(localStorage.getItem("tradeflowData") || "null"));
  const paidInvoice = journeyData.invoices.find((item) => item.id === invoice.id);
  const paidJob = journeyData.jobs.find((item) => item.id === job.id);
  assert.equal(Number(paidInvoice.amountPaid), 375, "Recording the payment should update the invoice paid amount.");
  assert.equal(Number(paidJob.paid), 375, "Recording the invoice payment should update the linked job ledger.");
  assert.equal(paidJob.payment, "Paid", "The linked job should be marked paid.");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#overview.page.active");
  const reloadedData = await page.evaluate(() => JSON.parse(localStorage.getItem("tradeflowData") || "null"));
  assert.ok(reloadedData.enquiries.some((item) => item.id === enquiry.id), "The enquiry should survive a browser reload.");
  assert.ok(reloadedData.quotes.some((item) => item.id === quote.id), "The quote should survive a browser reload.");
  assert.ok(reloadedData.jobs.some((item) => item.id === job.id), "The job should survive a browser reload.");
  assert.ok(reloadedData.invoices.some((item) => item.id === invoice.id && Number(item.amountPaid) === 375), "The paid invoice should survive a browser reload.");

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
  console.log("- Enquiry → accepted quote → job → invoice → payment journey");
  console.log("- Workflow records survive a browser reload");
  console.log("- Mobile navigation and horizontal overflow checks");
} finally {
  await browser.close();
  await new Promise((resolvePromise) => server.close(resolvePromise));
}
