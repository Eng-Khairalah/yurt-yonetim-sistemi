# Application Setup

## Requirements

- .NET 10 SDK.
- SQL Server 2017 or later for the ordered `STRING_AGG` used by schema verification.
- A SQL Server development database named `YurtYonetimDB`.

## Database setup

In SSMS, connect to the intended development SQL Server instance and run:

1. `Database/01_CreateDatabase.sql`
2. `Database/02_CreateTables.sql`
3. `Database/03_CreateForeignKeysAndChecks.sql`
4. `Database/04_CreateIndexes.sql`
5. `Database/05_SeedReferenceData.sql`
6. Optional: run the read-only `Database/06_VerifySchema.sql` verifier if it is present in your workspace. The verifier in the original local workspace was pre-existing and is not included in this implementation branch.
7. `Database/07_CreateWorkflowProcedures.sql` — adds assignment, departure, payment allocation, payment/charge cancellation, entry/exit, and audit workflows.
8. `Database/08_WorkflowSmokeTests.sql` — runs rollback-only workflow checks after setup. Identity values may advance even though test rows roll back.

Scripts 01–05 are for a fresh database and are not safe to rerun after a successful setup. They do not migrate an existing schema. The workflow script uses `CREATE OR ALTER` for its procedures and triggers and can be rerun after the tables, constraints, indexes, and reference roles exist. No setup script deletes a database or table.

The application does not run schema scripts or migrations automatically. Run them manually against the approved development database first.

## Local application

From the repository root, set a SQL Server connection string and a one-time first-admin secret in the PowerShell session. The example below uses Windows authentication for a local SQL Server Express instance:

```powershell
$env:ConnectionStrings__DormitoryDb = 'Server=np:\\.\pipe\MSSQL$SQLEXPRESS\sql\query;Database=YurtYonetimDB;Trusted_Connection=True;Encrypt=True;TrustServerCertificate=True;'
$env:Bootstrap__Secret = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
Write-Host "Enter this one-time setup secret in the browser: $env:Bootstrap__Secret"
dotnet restore .\Dormitory.Api\Dormitory.Api.csproj
dotnet run --project .\Dormitory.Api\Dormitory.Api.csproj
```

Open `http://localhost:5172`. On an empty database, create the first administrator using the one-time secret, a username, and a password of at least 12 characters. The bootstrap endpoint closes after the first account is created. Do not place the secret in source control, application settings, or logs.

The app reads the connection string from `ConnectionStrings__DormitoryDb` and the setup secret from `Bootstrap__Secret`. `Dormitory.Api/appsettings.example.json` shows the connection string shape; it contains no real password. The named pipe example targets the default local SQL Server Express instance and does not depend on SQL Server Browser. Change the pipe name if the instance uses a different name.

The local OpenAPI document is at `http://localhost:5172/openapi/v1.json`. `/health` reports that the web process is running. `/api/health` reports database readiness and returns 503 if the database is not configured or reachable.

## Roles

| Role | Access |
|---|---|
| Admin | User and role administration, staff, students, inventory, operations, and finance |
| Dormitory Manager | Student records, inventory, assignments, departures, leave, movement logs, and staff |
| Accounting Staff | Student and room read access, fees, payments, payment allocations, and reports |

The API enforces permissions on the server. Role changes are checked against the database on requests so removed privileges are not kept in a stale cookie. Login and first-admin setup are rate limited. Authentication uses secure, HTTP-only, same-site cookies; password hashes are created with ASP.NET Core's password hasher.

## Data protection and production

The app stores its cookie encryption keys in `Dormitory.Api/.keys` by default, protects them with Windows DPAPI on Windows, and excludes the directory from Git. Use `DataProtection__KeysDirectory` to select a stable, access-controlled location for a hosted deployment. Back up the key ring consistently; deleting it signs out existing users. On non-Windows hosts, configure an appropriate key-at-rest protector and protect the key directory with operating-system permissions.

Host production traffic over HTTPS. Use a production SQL Server certificate and avoid `TrustServerCertificate=True`; supply secrets through the deployment secret store or environment. Set `AllowedHosts` for the deployed hostname and keep the data-protection key directory available under the same stable application identity across restarts.

## Business workflow details

- Assignment periods use `[StartDate, EndDate)`. A same-day close and new assignment is supported.
- An assignment closes the student's current bed and creates the replacement in one transaction after validating the student, building, room, bed, and interval.
- Departure creates the departure row, closes any active assignment, and marks the student departed in one transaction.
- Payment allocation locks the payment and charge and prevents either remaining balance from going below zero. An allocated charge or payment cannot be cancelled.
- Entry/exit events begin with an entry and alternate in strictly increasing time order.
- Audit triggers capture row changes and the authenticated actor when present. User audit JSON deliberately excludes `PasswordHash`.
- Capacity is derived from beds. Records with assignment history are not deleted or moved by the interface.
