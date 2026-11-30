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

Follow [Application setup](Documentation/Application-Setup.md) for the SQL Server setup order, local configuration, and first administrator account.

Database scripts:

1. `Database/01_CreateDatabase.sql` through `Database/05_SeedReferenceData.sql` — one-time setup for a fresh development database.
2. `Database/07_CreateWorkflowProcedures.sql` — transactional workflows and audit triggers; rerunnable after scripts 01–05.
3. `Database/08_WorkflowSmokeTests.sql` — rollback-only workflow checks; SQL identity values may advance.

Do not rerun scripts 01–05 against a database where they have already succeeded. They are not migrations and can fail when their objects already exist.

## Project status

The implementation and verification record is in [Implementation plan and progress](Documentation/Implementation-Plan.md). The API builds with no warnings, connects to the configured SQL Server Express database, and serves the Turkish interface and OpenAPI document. The read-only schema check and all nine rollback-only SQL workflow checks passed. The first administrator has not been created; follow the protected one-time setup in the application setup guide.
