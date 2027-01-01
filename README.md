# Tradeflow

Tradeflow is a browser-based prototype of a business management workspace for independent trades and service businesses.

It is currently a single-page HTML, CSS and JavaScript application. No build step or third-party JavaScript package is required to preview the prototype.

## Run the prototype

1. Download or clone this repository.
2. Open `index.html` in a modern desktop browser.
3. Use **Settings → Download backup** to export the records stored in that browser.

The application is designed to run locally. A local preview is not the same as a hosted, multi-user SaaS product.

## Implemented prototype areas

- **Overview:** operational KPIs, priorities, schedule and recent enquiries.
- **Enquiries:** lead pipeline, statuses, priorities, sources, follow-up dates and contact history.
- **Customers:** customer directory, customer profiles, related work and account balances.
- **Quotes:** itemised quote builder, VAT calculation, quote statuses, print/email hand-off and conversion to jobs.
- **Jobs:** job records, scheduling, status tracking, costs, profitability, payments and job photos.
- **Calendar:** month, week and list views for jobs and events.
- **Follow-ups:** due, overdue, upcoming and completed reminders, including linked records.
- **Invoices:** invoice creation from jobs, printing, email-client hand-off and payment recording.
- **Revenue:** operational payment summaries, payment history and outstanding job balances.
- **Website profile:** locally saved business details intended as a draft for a future public website.
- **Business assistant:** a rule-based demonstration using preset responses; it is not connected to a live AI service.
- **Settings:** business preferences, demo data, and backup/restore.

## Important prototype limitations

The current version stores operational records in the browser's `localStorage` and job photos in browser IndexedDB.

That means:

- Data stays in the current browser profile and is not automatically shared across devices.
- There is no user authentication, staff access control or secure multi-business data separation.
- Local browser storage is not encrypted by Tradeflow.
- The Website Profile is a local draft; it does not publish or host a website.
- The assistant uses preset, rule-based responses and does not call an AI model.
- Email actions hand off to the user's email application; invoices and quotes are not automatically dispatched.
- Tradeflow does not collect online payments or manage subscriptions in this prototype.
- Revenue figures are operational summaries based on entered job values and payment records, not formal accounts, tax calculations or bookkeeping.

**Do not use this prototype as a live system of record or enter sensitive customer, payment or personal information.** Export backups before replacing or restoring demo records.

## Suggested production roadmap

1. Add automated tests for the core enquiry-to-payment workflows.
2. Introduce a secure hosted database and authentication.
3. Enforce tenant isolation so each business can only access its own records.
4. Add server-side authorisation, validation, audit logging and secure file storage.
5. Deploy the public website/profile feature.
6. Integrate live AI with explicit customer-data controls.
7. Add subscription billing, onboarding and support workflows.

Production deployment should follow security, privacy, backup and recovery testing rather than treating the local prototype as production-ready.
