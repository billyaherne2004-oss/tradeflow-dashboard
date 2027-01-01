# Supabase database tests

Run the schema and security-configuration checks after applying both Tradeflow migrations:

```sh
supabase test db
```

The pgTAP suite contains 37 structural and permission assertions. It checks:
- Core tables, columns, workspace RPCs and RLS enablement.
- Public RPCs are SECURITY INVOKER, executable by authenticated users, and not executable by anonymous users.
- SECURITY DEFINER membership helpers remain in the non-exposed `private` schema.
- Anonymous users cannot use the private helper schema or select business/workspace tables.
- Authenticated table grants are present, while ownership reassignment through column updates is not granted.
- The job-photo bucket is private and has member-scoped read, upload, update and delete policies.
- Required owner, membership and workspace-write policies exist.

These checks verify the schema and grants; they are not a substitute for two-user tenant-isolation tests or a hosted end-to-end Auth test.

## Hosted tenant-isolation test still required

Before using real customer data, create two independent Auth users and two business workspaces. Verify all of the following with the publishable key and each user's JWT:

1. User A can select only the business, membership and workspace snapshot where A is a member.
2. User B cannot read User A's business or workspace snapshot.
3. User B cannot call `save_workspace` with User A's business ID.
4. A member can save their own workspace using the current version.
5. A second save using the stale version fails with SQLSTATE `40001`.
6. Signed-out requests cannot read workspace tables or upload/download job photos.
7. A member can access a file only when the first folder in its object path is a business they belong to.

Do not disable RLS to make a failing test pass. Fix the policy or the query.
