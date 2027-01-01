import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
  await page.waitForSelector("#welcomeScreen:not([hidden])");
  assert.equal(await page.locator("#appShell").evaluate((node) => node.hidden), true, "The business app must stay hidden before authentication.");
  await page.waitForFunction(() => {
    const panel = document.getElementById("cloudAuthPanel");
    return panel && !panel.hidden;
  });
  assert.equal(await page.locator("#welcomeAuthHeading").textContent(), "Welcome to Tradeflow", "The public welcome screen should introduce Tradeflow.");
  assert.equal(await page.getByRole("button", { name: "Log in" }).isVisible(), true, "The welcome screen should offer log in.");
  assert.equal(await page.getByRole("button", { name: "Create account" }).isVisible(), true, "The welcome screen should offer account creation.");
  assert.equal(await page.locator("#cloudPassword").getAttribute("type"), "password", "The welcome password field must be masked.");

  // Continue into the local preview only for this automated UI test.
  await page.evaluate(() => window.TradeflowUI.showApp());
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
  await page.waitForSelector("#welcomeScreen:not([hidden])");
  await page.evaluate(() => window.TradeflowUI.showApp());
  await page.waitForSelector("#overview.page.active");
  const reloadedData = await page.evaluate(() => JSON.parse(localStorage.getItem("tradeflowData") || "null"));
  assert.ok(reloadedData.enquiries.some((item) => item.id === enquiry.id), "The enquiry should survive a browser reload.");
  assert.ok(reloadedData.quotes.some((item) => item.id === quote.id), "The quote should survive a browser reload.");
  assert.ok(reloadedData.jobs.some((item) => item.id === job.id), "The job should survive a browser reload.");
  assert.ok(reloadedData.invoices.some((item) => item.id === invoice.id && Number(item.amountPaid) === 375), "The paid invoice should survive a browser reload.");

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("tradeflowData") || "null"));
  assert.ok(stored && Array.isArray(stored.enquiries) && Array.isArray(stored.customers), "Local preview data should persist.");

  // CSV exports must preserve spreadsheet data safely, including quoted fields,
  // line breaks, nested history and formula-injection protection.
  await page.locator('.nav[data-page="settings"]').click();
  await page.evaluate(() => {
    data.customers = [{
      id: "csv-customer-test",
      name: 'Customer, "One"\nLtd',
      email: "csv@example.test",
      notes: '=HYPERLINK("https://example.test","open")',
      history: [{ date: "2027-01-01", note: "First line, second line" }]
    }];
    save();
    document.getElementById("csvExportType").value = "customers";
  });
  const [csvDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#csvExportButton").click()
  ]);
  const csvText = await readFile(await csvDownload.path(), "utf8");
  assert.ok(csvText.startsWith("\uFEFF"), "CSV exports should include a UTF-8 BOM for spreadsheet compatibility.");
  assert.ok(csvText.includes('"Customer, ""One""\nLtd"'), "CSV exports should quote commas, quotes and line breaks.");
  assert.ok(csvText.includes('"' + "'=HYPERLINK"), "CSV exports should neutralise formula-like customer text.");
  assert.ok(csvText.includes("history"), "CSV exports should preserve nested record fields.");
  assert.match(await page.locator("#csvExportStatus").textContent(), /Downloaded 1 row from Customers/, "CSV export should announce the number of exported rows.");

  await page.locator("#csvExportType").selectOption("all");
  const [allCsvDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#csvExportButton").click()
  ]);
  const allCsvText = await readFile(await allCsvDownload.path(), "utf8");
  assert.ok(allCsvText.includes("record_type"), "Combined CSV exports should identify the record type for each row.");
  assert.ok(allCsvText.includes("Customers"), "Combined CSV exports should include customer records.");

  // Backups must contain image bytes for both local and private cloud photos,
  // and restore must upload backed-up photos into the currently active cloud workspace.
  const localPhotoId = "backup-local-photo";
  const cloudPhotoId = "backup-cloud-photo";
  await page.evaluate(async ({ jobId, localPhotoId, cloudPhotoId }) => {
    const job = data.jobs.find((item) => item.id === jobId);
    const db = await jobPhotoDB();
    const localPhoto = {
      id: localPhotoId, jobId, stage: "before", name: "local-test.jpg",
      dataUrl: "data:image/jpeg;base64,dGVzdA==", storagePath: "", createdAt: new Date().toISOString()
    };
    const cloudPhoto = {
      id: cloudPhotoId, jobId, stage: "during", name: "cloud-test.jpg",
      dataUrl: "", storagePath: "business-test/" + jobId + "/" + cloudPhotoId + ".jpg",
      createdAt: new Date().toISOString()
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction("photos", "readwrite");
      tx.objectStore("photos").put(localPhoto);
      tx.objectStore("photos").put(cloudPhoto);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    job.photos = Array.isArray(job.photos) ? job.photos : [];
    job.photos.push(
      { id: localPhotoId, stage: "before", name: "local-test.jpg", storagePath: "", localOnly: true },
      { id: cloudPhotoId, stage: "during", name: "cloud-test.jpg", storagePath: cloudPhoto.storagePath, localOnly: false }
    );
    save();
    window.TradeflowCloud = {
      isConnected: () => true,
      downloadJobPhoto: async () => new Blob(["cloud-photo-bytes"], { type: "image/jpeg" })
    };
  }, { jobId: job.id, localPhotoId, cloudPhotoId });

  const [backupDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.evaluate(() => exportBackup())
  ]);
  const backupText = await readFile(await backupDownload.path(), "utf8");
  const backup = JSON.parse(backupText);
  assert.equal(backup.formatVersion, 3, "Photo-complete backups should use format version 3.");
  const backedUpLocalPhoto = backup.jobPhotos.find((photo) => photo.id === localPhotoId);
  const backedUpCloudPhoto = backup.jobPhotos.find((photo) => photo.id === cloudPhotoId);
  assert.ok(backedUpLocalPhoto && backedUpLocalPhoto.dataUrl.startsWith("data:image/"), "Local job photo data should be in the backup.");
  assert.ok(backedUpCloudPhoto && backedUpCloudPhoto.dataUrl.startsWith("data:image/"), "Private cloud job photo bytes should be downloaded into the backup.");
  assert.equal(backedUpCloudPhoto.storagePath, "", "A backup must not retain a path tied to the original business workspace.");
  const backupJob = backup.data.jobs.find((item) => item.id === job.id);
  assert.ok(backupJob.photos.every((photo) => !photo.storagePath), "Backup job metadata should not retain private cloud object paths.");

  await page.evaluate((serializedBackup) => {
    window.__backupPhotoUploads = [];
    window.tradeflowConfirm = async () => true;
    window.TradeflowCloud = {
      isConnected: () => true,
      isApplyingRemote: () => false,
      queueSave: () => {},
      uploadJobPhoto: async (jobId, photoId, blob) => {
        window.__backupPhotoUploads.push({ jobId, photoId, size: blob.size });
        return "restored-business/" + jobId + "/" + photoId + ".jpg";
      },
      deleteJobPhoto: async () => {}
    };
    const file = new File([serializedBackup], "tradeflow-backup.json", { type: "application/json" });
    const target = { files: [file], value: "" };
    restoreBackup({ target });
  }, backupText);
  await page.waitForFunction(() => document.getElementById("backupStatus").textContent.includes("Backup restored successfully."));
  const restoredPhotoState = await page.evaluate(async () => {
    const db = await jobPhotoDB();
    const photos = await new Promise((resolve, reject) => {
      const tx = db.transaction("photos", "readonly");
      const req = tx.objectStore("photos").getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    const job = data.jobs.find((item) => item.photos && item.photos.some((photo) => photo.id === "backup-cloud-photo"));
    return { photos, job, uploads: window.__backupPhotoUploads, status: document.getElementById("backupStatus").textContent };
  });
  assert.equal(restoredPhotoState.uploads.length, 2, "Restoring in cloud mode should upload each backed-up photo.");
  assert.ok(restoredPhotoState.photos.some((photo) => photo.id === cloudPhotoId && photo.storagePath.startsWith("restored-business/")), "Restored cloud photos should have new workspace storage paths.");
  assert.ok(restoredPhotoState.job.photos.some((photo) => photo.id === cloudPhotoId && photo.storagePath.startsWith("restored-business/")), "Restored job metadata should reference the newly uploaded cloud photo.");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#welcomeScreen:not([hidden])");
  await page.evaluate(() => window.TradeflowUI.showApp());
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
