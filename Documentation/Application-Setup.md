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
8. **Database/08_WorkflowSmokeTests.sql** runs rollback-only workflow checks after setup. Run it only against a disposable test database: identity values may advance even though test rows roll back.

Scripts 01–05 are for a fresh database and are not safe to rerun after a successful setup. They do not migrate an existing schema. The workflow script uses `CREATE OR ALTER` for its procedures and triggers and can be rerun after the tables, constraints, indexes, and reference roles exist. No setup script deletes a database or table.

The application does not run schema scripts or migrations automatically. Run them manually against the approved development database first.

## Local application

### Normal startup with an existing administrator

From the repository root, run **.\Start-Application.ps1**. It checks for the .NET 10 SDK, the local SQL Server Express service, a free port, and a Windows-authenticated connection to YurtYonetimDB before starting the API. The default URL is http://localhost:5172. Use **.\Start-Application.ps1 -Port 5175** to select another port, or add **-OpenBrowser** to open the default browser. **Start-Application.cmd** is a double-click launcher.

The regular startup script does not set Bootstrap__Secret and does not create, migrate, or seed the database. It preserves the existing administrator account. Stop the foreground API with Ctrl+C.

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

For regular authenticated use, prefer Start-Application.ps1. If you need to run the API manually in a temporary PowerShell window, the following command uses the same Windows-authenticated connection:

```powershell
$env:ConnectionStrings__DormitoryDb = 'Server=np:\\.\pipe\MSSQL$SQLEXPRESS\sql\query;Database=YurtYonetimDB;Trusted_Connection=True;Encrypt=True;TrustServerCertificate=True;'
dotnet run --project .\Dormitory.Api\Dormitory.Api.csproj
```

The data-protection key ring persists under `Dormitory.Api/.keys`, so the setup sign-in cookie remains valid across this local restart. Keep the second API window running at `http://localhost:5172` for verification.

Regular startup uses ConnectionStrings__DormitoryDb; Bootstrap__Secret is needed only for the first administrator on a fresh empty database. Optional DataProtection__KeysDirectory selects another stable key-ring directory; by default keys live under Dormitory.Api/.keys and Windows DPAPI protects them. The default named pipe targets the local SQL Server Express instance and does not depend on SQL Server Browser. If the instance name differs, update the connection string in Start-Application.ps1.

The local OpenAPI document is at `http://localhost:5172/openapi/v1.json`. `/health` reports that the web process is running. `/api/health` reports database readiness and returns 503 if the database is not configured or reachable.

## Roles

| Role | Access |
|---|---|
| Admin | User and role administration, staff, students, inventory, operations, and finance |
| Dormitory Manager | Student records, inventory, assignments, departures, leave, movement logs, and staff |
| Accounting Staff | Student and room read access, fees, payments, payment allocations, and reports |

The API enforces permissions on the server. Role changes are checked against the database on requests so removed privileges are not kept in a stale cookie. Login and first-admin setup are rate limited. Authentication uses secure, HTTP-only, same-site cookies; password hashes are created with ASP.NET Core's password hasher.

## Testing

Build the API with dotnet build .\Dormitory.Api\Dormitory.Api.csproj. Run Database/08_WorkflowSmokeTests.sql only on an isolated test database. For API integration testing, point the process connection string at a separate database populated with fictional data; never use the operational database for write tests.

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
