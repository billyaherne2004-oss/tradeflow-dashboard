# Tradeflow data processing addendum — working draft, not for signature

**Status:** Draft for completion and legal review  
**Proposed processor:** [TRADEFLOW LEGAL ENTITY / SOLE TRADER NAME]  
**Controller/customer:** Each business using Tradeflow to manage information about its own customers, workers and contacts.

This is a drafting aid only. It is not a signed agreement, does not establish that Tradeflow is ready to process live personal data and must be completed with the final contracting entity, security measures, sub-processors, retention commitments and incident procedures.

## 1. Parties and scope

This addendum is intended to apply where a customer business ("Controller") uses Tradeflow and Tradeflow processes personal data on the Controller's behalf ("Processor").

The Controller decides the purposes and lawful basis for its processing of its customer and contact information. The Processor may process that information only on the Controller's documented instructions and for providing the Tradeflow service, unless applicable law requires otherwise.

Tradeflow may separately act as a controller for its own account administration, billing, service security and business communications. Those activities should be described in a separate privacy notice.

## 2. Processing details

| Item | Proposed description — confirm |
|---|---|
| Subject matter | Provision of the Tradeflow business-management service |
| Duration | The term of the customer's service agreement plus the agreed export, return and deletion period |
| Nature of processing | Collection, recording, organisation, structuring, storage, retrieval, viewing, updating, exporting and deletion |
| Purposes | Manage enquiries, customer details, quotes, jobs, schedules, follow-ups, invoices, payment records and job photos |
| Data subjects | The Controller's customers, prospective customers, employees, contractors and other business contacts |
| Personal data types | Names, business/personal contact details, addresses, enquiry and job details, communications/notes, quote/invoice information, payment amounts/status and job photos where they contain personal data |
| Special-category or criminal-offence data | Not intended or required. The Controller must not upload such data without a written agreement and additional safeguards. |

## 3. Controller obligations

The Controller is responsible for:
- Having a valid lawful basis and providing privacy information to its data subjects.
- Ensuring its instructions are lawful and do not require the Processor to breach applicable law.
- Choosing which records and photos to upload and ensuring they are necessary and accurate.
- Managing its own users and keeping account credentials secure.
- Responding to data-subject requests, with Processor assistance as agreed.
- Deciding retention periods and requesting export or deletion when appropriate.

## 4. Processor obligations

The final signed agreement must require the Processor to:
- Process personal data only on documented instructions, including for transfers, unless UK law requires otherwise.
- Ensure authorised personnel are bound by confidentiality.
- Implement appropriate technical and organisational security measures.
- Obtain prior specific or general written authorisation for sub-processors and impose equivalent data-protection obligations on them.
- Assist the Controller, taking account of the nature of processing, with data-subject requests.
- Assist with security, breach notifications, DPIAs and prior consultation where required.
- Provide information needed to demonstrate compliance and support proportionate audits and inspections.
- At the Controller's choice, return or delete personal data at the end of the service, and delete existing copies unless law requires retention.

These requirements must be converted into a complete binding contract before a pilot processes customer personal data.

## 5. Current technical and organisational measures — not yet a production assurance

The current development implementation includes:
- Supabase email/password authentication and password-recovery UI.
- Row-level security on businesses, business_memberships and workspace_snapshots.
- Membership checks tied to the authenticated Supabase user.
- Public workspace RPCs using SECURITY INVOKER.
- Private helper functions in a non-exposed schema.
- A private tradeflow-job-photos Storage bucket with business-folder membership policies.
- Version-checked workspace saves and stale-write conflict handling.
- A browser backup export that now includes local and private-cloud job-photo image data, with restore support.
- GitHub Actions static, desktop/mobile browser and local database test coverage.

Known limitations to disclose and address:
- The workspace is stored as a single versioned JSON snapshot per business, capped at 5 MB.
- A hosted two-identity database/RLS test passed, but end-to-end requests using two real authenticated user sessions have not yet been verified.
- Real cloud photo upload/download/backup/restore testing is still required.
- Account deletion and automatic tenant data deletion have not yet been implemented and verified.
- Supabase Free does not include automatic database backups and may pause a low-activity project; the current project is on the Free plan.
- The hosted Supabase Auth security finding reports leaked-password protection disabled. Supabase documents this feature as Pro-plan and above.
- There is no production-hosted app or tested service-level availability commitment yet.

Do not sign this addendum or accept live personal data until these gaps have been assessed and the technical measures actually in use are confirmed.

## 6. Sub-processors

Complete this table with the exact contracting entity, service, processing location, DPA and transfer safeguards before the service is offered to customers.

| Provider | Role | Processing | Location / transfer | Status |
|---|---|---|---|---|
| Supabase | Authentication, database and private job-photo storage | Account access and customer workspace data | Current project region: Ireland (eu-west-1); verify all sub-processors and support access | In use; obtain and retain current DPA/sub-processor documents |
| Cloudflare Pages | Intended static frontend hosting | Website delivery and possible request/security metadata; not intended to store workspace records | Verify region, logs, terms and DPA | Not yet deployed or authorised |
| [SMTP provider] | Authentication and service email | Email address and confirmation/recovery message metadata | To be completed | Not yet selected or configured |

No payment processor or Stripe subscription service is active in the current application.

## 7. Personal data breach procedure

The Processor must notify the Controller without undue delay after becoming aware of a personal data breach affecting the Controller's data, provide available facts and cooperate with investigation and mitigation. The final agreement should specify a practical notification channel, minimum notice period, information to be supplied and ongoing update cadence.

The Controller remains responsible for deciding whether a report to the ICO or communication to affected individuals is required. The ICO says a notifiable UK GDPR breach must be reported without undue delay and, where feasible, within 72 hours of awareness.

## 8. Data return and deletion

The final agreement must define:
- How the Controller exports the workspace and job photos.
- How account and business metadata are returned or deleted.
- How private Storage objects are deleted.
- The deletion timetable for live data, backups and residual copies.
- Any data that must be retained by law and why.
- How deletion is evidenced and confirmed.

The current application backup is a business-workspace export, not a complete backup of Supabase Auth users, business membership records or all platform metadata. A separate operational deletion and recovery process must be built and tested.

## 9. Audit and information

The Processor will provide reasonable information needed to demonstrate compliance and support proportionate audits, subject to confidentiality, security and protection of other customers' data. Details of audit scope, notice, frequency and costs must be agreed in the signed version.

## 10. Governing law and completion

[INSERT AGREED GOVERNING LAW, JURISDICTION, CONTRACT START DATE, ORDER OF PRECEDENCE AND SIGNATURE BLOCKS.]

## Completion checklist

- [ ] Insert legal entity details and identify the customer contracting party.
- [ ] Verify and contract with each sub-processor.
- [ ] Complete a data-flow map, retention schedule and security schedule.
- [ ] Implement account closure, data export and deletion, including private photo objects.
- [ ] Verify real-account tenant isolation and photo backup/restore.
- [ ] Define and exercise a breach-notification process.
- [ ] Define a practical audit/information process.
- [ ] Obtain legal review and signatures before the pilot.

## Guidance used

- ICO, [Contracts between controllers and processors](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/contracts?q=%2F)
- ICO, [What needs to be included in the contract?](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/contracts-and-liabilities-between-controllers-and-processors-multi/what-needs-to-be-included-in-the-contract/)
- ICO, [Personal data breaches: a guide](https://ico.org.uk/for-organisations/report-a-breach/personal-data-breach/personal-data-breaches-a-guide/)
