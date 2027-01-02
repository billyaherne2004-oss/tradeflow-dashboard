# Supabase database tests

Run the schema and security-configuration checks after applying both Tradeflow migrations:

```sh
supabase test db
```

The pgTAP suite is split across two files:

- `tradeflow_schema.test.sql` checks core tables, columns, RLS enablement, public RPC security modes, grants, private helper functions and private photo storage policies.
- `tradeflow_tenant_isolation.test.sql` creates two temporary Auth users, two businesses, separate memberships, workspaces and photo paths. It checks cross-tenant read/write isolation, allowed owner/member saves, stale-version conflicts and job-photo access.

The tenant-isolation test runs inside a transaction and rolls back all fixture users, records and storage metadata. It does not require live customer data or credentials.

## Hosted tenant-isolation verification

The same adversarial scenario was also run against the connected hosted TradeFlow project using a rollback-only transaction:
- 13 of 13 checks passed.
- User A and User B could read only their own business, membership, workspace and photos.
- Cross-business workspace saves and business-profile updates were denied.
- Own-workspace saves succeeded and stale saves returned SQLSTATE `40001`.
- Temporary Auth users and test fixtures were rolled back.

Do not disable RLS to make a failing test pass. Fix the policy or the query.
