# Implementation Plan and Progress

## Baseline and preservation

- The starting point was commit `8536310b9424df99ff4f93ae779349fee0affe84` on `main`.
- The repository supplied the SQL Server schema, documentation, and 18 tables; it had no application source or package manifest.
- Existing local work in `Database/README.md`, `.codex/environments/environment.toml`, and `Database/06_VerifySchema.sql` was preserved. Those paths are intentionally excluded from the implementation branch.
- The pre-existing local read-only verifier passed against the configured database, but it is not part of the pushed change set.
- The local SQL Express service and an existing `YurtYonetimDB` were available. The database was empty of business records before setup; its existing tables were retained.

## Delivered

1. Added SQL indexes in `Database/04_CreateIndexes.sql`, including unique filtered indexes for active room assignments and staff role assignments.
2. Seeded the three application roles and four staff job roles with `Database/05_SeedReferenceData.sql`.
3. Added `Database/07_CreateWorkflowProcedures.sql` for atomic student assignment changes and departures, payment allocation/cancellation, ordered entry/exit events, and audit triggers. User audit JSON intentionally omits password hashes.
4. Added `Database/08_WorkflowSmokeTests.sql`. It checks successful workflows and expected rule violations using uniquely named fixtures inside rolled-back transactions.
5. Added a .NET 10 ASP.NET Core API with EF Core SQL Server mappings, password hashing, first-admin bootstrap, role-based authorization, audit actor context, validation, health endpoints, and OpenAPI.
6. Added a responsive Turkish browser interface served directly by the API. No Node.js build step is needed.
7. Added setup and operations guidance in `Documentation/Application-Setup.md` and updated the root README.

## Verification completed

- `dotnet restore` succeeded and `dotnet build --no-restore` completed with zero warnings and zero errors.
- The pre-existing local read-only schema verifier completed successfully after the indexes, reference roles, procedures, and triggers were installed.
- All nine checks in `Database/08_WorkflowSmokeTests.sql` passed, including same-day bed changes, departure, allocation limits, event ordering, and audit redaction. The test fixtures rolled back. SQL Server identity counters can still advance when a transaction rolls back.
- The database contains 18 tables, six workflow procedures, and 17 enabled audit triggers. Only the three application roles and four staff job roles are seeded; student, user, assignment, finance, and other business tables contain no rows.
- Read-only HTTP checks returned 200 for `/api/health`, `/`, and `/openapi/v1.json`; the database health response was `connected`. `/api/auth/status` reported first-admin setup required, the Admin reference role ready, and bootstrap unavailable because no bootstrap secret was supplied. Unauthenticated student access and an unknown login returned 401.
- No administrator account or business record was created during verification.

## Remaining deployment steps

Use `Documentation/Application-Setup.md` to configure the target SQL Server connection and a one-time `Bootstrap__Secret`, then create the first administrator from the setup screen. Production deployment still needs HTTPS, a production SQL certificate, a stable protected data-protection key location, and deployment-specific secret management.
