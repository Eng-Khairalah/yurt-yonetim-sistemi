# Yurt Yönetim Sistemi

Student dormitory management application for student records, buildings, rooms, beds, assignments, departures, fees, payments, leave requests, entry and exit events, staff, user roles, and audit history.

## Technology

- Database: Microsoft SQL Server
- Backend: ASP.NET Core Web API on .NET 10
- Data access: Entity Framework Core 10 with the SQL Server provider
- Frontend: responsive Turkish HTML, CSS, and JavaScript served by the API
- API specification: OpenAPI at `/openapi/v1.json`

The frontend has no Node.js build step. The SQL scripts remain the source of truth for the database schema and transactional dormitory workflows.

## Features

- Secure sign-in, one-time protected administrator setup, password hashing, and database-backed role checks.
- Student and staff records; building, room, and bed inventory.
- Searchable student lists, room occupancy, assignment history, and same-day bed changes.
- Atomic student departure, concurrency-safe payment allocation, and ordered entry/exit logging.
- Fees, payment records, leave reviews, reports, audit history, and user role management.
- Turkish interface, responsive layout, form validation, and in-app status notifications.

## Getting started

Use **.\Start-Application.cmd** for Normal Mode (`YurtYonetimDB`, http://localhost:5172) or **.\Start-Demo.cmd** for Demo Mode (`YurtYonetimDB_Test`, http://localhost:5175). Demo Mode displays a Turkish test banner. See [Application setup](Documentation/Application-Setup.md) for database setup, demo account access, and security details.

Database scripts:

1. `Database/01_CreateDatabase.sql` through `Database/05_SeedReferenceData.sql` — one-time setup for a fresh development database.
2. `Database/06_VerifySchema.sql` — read-only verifier hard-wired to `YurtYonetimDB`.
3. `Database/07_CreateWorkflowProcedures.sql` — transactional workflows and audit triggers; rerunnable after scripts 01–05.
4. `Database/08_WorkflowSmokeTests.sql` — rollback-only workflow checks; SQL identity values may advance.

Do not rerun scripts 01–05 against a database where they have already succeeded. They are not migrations and can fail when their objects already exist.

## Project status

The implementation and verification record is in [Implementation plan and progress](Documentation/Implementation-Plan.md). The API builds with no warnings and has been exercised against a separate local test database. The read-only schema check and all nine rollback-only SQL workflow checks passed. The application does not create or migrate a schema at startup; the protected first-administrator flow is only for an intentionally empty database.

## Testing

Build the API with **dotnet build .\Dormitory.Api\Dormitory.Api.csproj**. Run **Database/08_WorkflowSmokeTests.sql** only against a disposable test database. Use a separate database populated with fictional data for API write tests; never point write tests at operational records.
