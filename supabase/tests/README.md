# Supabase database tests

Run the schema checks after applying the Tradeflow migration:

```sh
supabase test db
```

The pgTAP test file checks that the core tables, version field, RPCs and RLS policies exist. It is a structural test, not a substitute for tenant-isolation testing.

Before using real customer data, create two independent Auth users and two business workspaces. Verify all of the following with the publishable key and each user's JWT:

1. User A can select only the business, membership and workspace snapshot where A is a member.
2. User B cannot read User A's business or workspace snapshot.
3. User B cannot call `save_workspace` with User A's business ID.
4. A member can save their own workspace using the current version.
5. A second save using the stale version fails with SQLSTATE `40001`.
6. Signed-out requests cannot read workspace tables or upload/download job photos.
7. A member can access a file only when the first folder in its object path is a business they belong to.

Do not disable RLS to make a failing test pass. Fix the policy or the query.
