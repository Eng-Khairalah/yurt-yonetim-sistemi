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
6. Optional: run the read-only `Database/06_VerifySchema.sql` verifier. It contains `USE [YurtYonetimDB]`; it inspects the operational database only and does not change schema or data. Do not use it to verify the demo database.
7. `Database/07_CreateWorkflowProcedures.sql` — adds assignment, departure, payment allocation, payment/charge cancellation, entry/exit, and audit workflows.
8. **Database/08_WorkflowSmokeTests.sql** runs rollback-only workflow checks after setup. Run it only against a disposable test database: identity values may advance even though test rows roll back.

Scripts 01–05 are for a fresh database and are not safe to rerun after a successful setup. They do not migrate an existing schema. The workflow script uses `CREATE OR ALTER` for its procedures and triggers and can be rerun after the tables, constraints, indexes, and reference roles exist. No setup script deletes a database or table.

The application does not run schema scripts or migrations automatically. Run them manually against the approved development database first.

## Local application

### Normal Mode

From the repository root, run **.\Start-Application.cmd** or **.\Start-Application.ps1**. Normal Mode uses **YurtYonetimDB** and **http://localhost:5172**, with the existing administrator and operational records. The launcher checks the .NET 10 SDK, port availability, and Windows-authenticated database connection before it starts. Use **-OpenBrowser** to open the default browser.

Normal Mode does not set `Bootstrap__Secret` or create, migrate, or seed the database. It preserves the administrator and operational records. Stop the foreground API with Ctrl+C.

### Demo Mode

Run **.\Start-Demo.cmd** to use **YurtYonetimDB_Test** at **http://localhost:5175**. The launcher verifies the database name before startup and will fail if that test database is unavailable; it never creates or seeds a database. The API also rejects a Normal/Demo mode and database mismatch. A persistent Turkish **TEST / DEMO MODU** banner appears before sign-in and identifies the test database and fictional data.

Normal Mode and Demo Mode use separate processes and fixed database targets. Demo Mode also uses a distinct cookie name, data-protection application name, and `.keys/demo` key ring so browser sessions cannot cross between the two local ports. Never change the test data connection string to `YurtYonetimDB`. Stop each foreground launcher with Ctrl+C.

#### Demo accounts

The demo database contains active fictional accounts for the Admin, Dormitory Manager, and Accounting Staff roles. To list their usernames and roles and securely set a new password for one account, run **dotnet run --project .\Tools\DemoAccountAccess\DemoAccountAccess.csproj** in an interactive PowerShell window. The tool uses Windows Authentication and hard-codes the `YurtYonetimDB_Test` target, checks `DB_NAME()` before it can update anything, accepts passwords as masked input, and uses the same ASP.NET Core password hasher as the application. It does not read or display password hashes, save the password, change roles, or connect to the operational database. Choose a unique password of at least 12 characters and keep it in your password manager.

### First administrator setup on a fresh database

Use this procedure only after confirming that the selected database is intentionally empty and has no administrator or user accounts. It reads the one-time bootstrap secret without echoing it, keeps it only in that PowerShell process environment while the API runs, and removes it when you stop the API. Choose the secret yourself using your password manager; do not paste it into chat, source files, or command text. This uses Windows authentication for the local SQL Server Express instance:

```powershell
$secretPointer = [IntPtr]::Zero
$secureBootstrapSecret = $null
try {
    $env:ConnectionStrings__DormitoryDb = 'Server=np:\\.\pipe\MSSQL$SQLEXPRESS\sql\query;Database=YurtYonetimDB;Trusted_Connection=True;Encrypt=True;TrustServerCertificate=True;'
    dotnet restore .\Dormitory.Api\Dormitory.Api.csproj
    if ($LASTEXITCODE -ne 0) { throw 'Dependency restore failed.' }
    $secureBootstrapSecret = Read-Host 'Enter your one-time bootstrap secret (input is hidden)' -AsSecureString
    if ($secureBootstrapSecret.Length -eq 0) { throw 'A bootstrap secret is required.' }
    $secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureBootstrapSecret)
    $env:Bootstrap__Secret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer)
    dotnet run --project .\Dormitory.Api\Dormitory.Api.csproj
} finally {
    if ($secretPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer) }
    Remove-Item Env:Bootstrap__Secret -ErrorAction SilentlyContinue
    Remove-Item Env:ConnectionStrings__DormitoryDb -ErrorAction SilentlyContinue
    if ($null -ne $secureBootstrapSecret) { $secureBootstrapSecret.Dispose() }
}
```

Open `http://localhost:5172`. On an empty database, enter the same one-time secret in the masked setup field, use the administrator username you chose, and enter an administrator password of at least 12 characters. The bootstrap endpoint creates the user and Admin role in one serializable transaction and signs in that account. It closes after the first user is created. Never print or save either secret. Immediately stop the API with Ctrl+C; the `finally` block clears the bootstrap secret.

If you need to run Normal Mode manually in a temporary PowerShell window, the following command uses the same Windows-authenticated connection:

```powershell
$env:ConnectionStrings__DormitoryDb = 'Server=np:\\.\pipe\MSSQL$SQLEXPRESS\sql\query;Database=YurtYonetimDB;Trusted_Connection=True;Encrypt=True;TrustServerCertificate=True;'
dotnet run --project .\Dormitory.Api\Dormitory.Api.csproj
```

The data-protection key ring persists under `Dormitory.Api/.keys`, so the setup sign-in cookie remains valid across this local restart. Keep the second API window running at `http://localhost:5172` for verification.

Normal and Demo startup set `ConnectionStrings__DormitoryDb` and `Application__Mode` only in the child process, then restore the prior shell values on exit. `Bootstrap__Secret` is needed only for the first administrator on an intentionally empty database. Optional `DataProtection__KeysDirectory` selects another stable key-ring directory; by default Normal keys live under `Dormitory.Api/.keys` and Demo keys under `Dormitory.Api/.keys/demo`, both protected with Windows DPAPI. The default named pipe targets the local SQL Server Express instance and does not depend on SQL Server Browser. If the instance name differs, update the connection string in `Start-Application.ps1` and the demo account tool.

The OpenAPI document is at `/openapi/v1.json` on either local URL. `/health` reports that the web process is running, `/api/health` reports database readiness, and `/api/app-mode` reports only `normal` or `demo` for the frontend safety banner.

## Roles

| Role | Access |
|---|---|
| Admin | User and role administration, staff, students, inventory, operations, and finance |
| Dormitory Manager | Student records, inventory, assignments, departures, leave, movement logs, and staff |
| Accounting Staff | Student and room read access, fees, payments, payment allocations, and reports |

The API enforces permissions on the server. Role changes are checked against the database on requests so removed privileges are not kept in a stale cookie. Login and first-admin setup are rate limited. Authentication uses secure, HTTP-only, same-site cookies; password hashes are created with ASP.NET Core's password hasher.

## Testing

Build the API with `dotnet build .\Dormitory.Api\Dormitory.Api.csproj`. Run `Database/08_WorkflowSmokeTests.sql` only on an isolated test database. For API integration testing, use Demo Mode and fictional data; never run write tests against operational records.

## Security notes

Authorization policies are enforced by the API, active roles are refreshed against the database on authenticated requests, and login/bootstrap are rate limited. Authentication uses HTTP-only, SameSite cookies and ASP.NET Core password hashing. Audit data for users deliberately excludes password hashes. Dynamic text inserted into HTML is escaped in the frontend. For production, use HTTPS with a trusted SQL Server certificate and a protected, persistent data-protection key directory.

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
