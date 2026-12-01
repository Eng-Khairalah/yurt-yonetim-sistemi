[CmdletBinding()]
param(
    [ValidateRange(1024, 65535)]
    [int]$Port = 5172,

    [ValidateSet('Normal', 'Demo')]
    [string]$Mode = 'Normal',

    [switch]$OpenBrowser
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false) } catch {}
$databaseName = if ($Mode -eq 'Demo') { 'YurtYonetimDB_Test' } else { 'YurtYonetimDB' }
if ($Mode -eq 'Demo' -and -not $PSBoundParameters.ContainsKey('Port')) { $Port = 5175 }
$connectionString = 'Server=np:\\.\pipe\MSSQL$SQLEXPRESS\sql\query;Database={0};Trusted_Connection=True;Encrypt=True;TrustServerCertificate=True;Connect Timeout=5;' -f $databaseName

try {
    $dotnet = Get-Command dotnet -ErrorAction SilentlyContinue
    if (-not $dotnet) {
        throw '.NET 10 SDK bulunamadı. .NET 10 SDK kurup PowerShell penceresini yeniden açın.'
    }

    $sdkOutput = & $dotnet.Source --version 2>$null
    $sdkExitCode = $LASTEXITCODE
    $sdkText = (@($sdkOutput) -join [Environment]::NewLine).Trim()
    if ($sdkExitCode -ne 0 -or -not $sdkText) {
        throw '.NET SDK sürümü okunamadı.'
    }

    $sdkVersion = [version]::Parse($sdkText)
    if ($sdkVersion.Major -lt 10) {
        throw ".NET 10 SDK gerekli. Bulunan sürüm: $sdkText"
    }

    $portInUse = $false
    foreach ($address in @([System.Net.IPAddress]::Loopback, [System.Net.IPAddress]::IPv6Loopback)) {
        $probe = [System.Net.Sockets.TcpListener]::new($address, $Port)
        $probeStarted = $false
        try {
            $probe.Start()
            $probeStarted = $true
        }
        catch [System.Net.Sockets.SocketException] {
            if ($_.Exception.NativeErrorCode -eq 10048) { $portInUse = $true } else { throw }
        }
        finally {
            if ($probeStarted) { $probe.Stop() }
        }
        if ($portInUse) { break }
    }
    if ($portInUse) {
        throw "Port $Port kullanımda. Başka bir port seçin veya önce mevcut uygulamayı durdurun."
    }

    $service = $null
    try { $service = Get-Service -Name 'MSSQL$SQLEXPRESS' -ErrorAction Stop } catch {}
    if ($service -and $service.Status -ne 'Running') {
        throw "SQL Server Express hizmeti çalışmıyor (durum: $($service.Status)). SQL Server hizmetini başlatın."
    }
    if (-not $service) {
        Write-Host 'SQL hizmet durumu okunamadı; SQL bağlantısı doğrulanacak.' -ForegroundColor Yellow
    }

    $project = Join-Path $PSScriptRoot 'Dormitory.Api\Dormitory.Api.csproj'
    if (-not (Test-Path -LiteralPath $project)) {
        throw "API proje dosyası bulunamadı: $project"
    }

    Add-Type -AssemblyName System.Data
    $connection = [System.Data.SqlClient.SqlConnection]::new($connectionString)
    try {
        $connection.Open()
        $command = $connection.CreateCommand()
        $command.CommandText = 'SELECT DB_NAME();'
        $connectedDatabase = [string]$command.ExecuteScalar()
        if ($connectedDatabase -ne $databaseName) {
            throw "Beklenen $databaseName yerine '$connectedDatabase' veritabanına bağlanıldı."
        }
    }
    catch {
        throw "$databaseName veritabanına Windows Authentication ile bağlanılamadı. SQL Server, veritabanı ve izinleri kontrol edin. Ayrıntı: $($_.Exception.Message)"
    }
    finally {
        $connection.Dispose()
    }

    $url = "http://localhost:$Port"
    $oldConnectionString = $env:ConnectionStrings__DormitoryDb
    $oldUrls = $env:ASPNETCORE_URLS
    $oldBootstrapSecret = $env:Bootstrap__Secret
    $oldApplicationMode = $env:Application__Mode

    try {
        $env:ConnectionStrings__DormitoryDb = $connectionString
        $env:ASPNETCORE_URLS = $url
        $env:Application__Mode = $Mode
        Remove-Item Env:Bootstrap__Secret -ErrorAction SilentlyContinue

        Write-Host "Veritabanı bağlantısı doğrulandı: $databaseName" -ForegroundColor Green
        if ($Mode -eq 'Demo') {
            Write-Host 'TEST / DEMO MODU — yalnızca kurgusal test verileri' -ForegroundColor Yellow
        }
        Write-Host "Yurt Yönetim Sistemi başlatılıyor ($Mode): $url" -ForegroundColor Cyan
        Write-Host 'Durdurmak için Ctrl+C kullanın.' -ForegroundColor DarkGray

        if ($OpenBrowser) {
            Start-Process -FilePath $url
        }

        dotnet run --project $project --no-launch-profile
        $runExitCode = $LASTEXITCODE
    }
    finally {
        if ($null -eq $oldConnectionString) { Remove-Item Env:ConnectionStrings__DormitoryDb -ErrorAction SilentlyContinue } else { $env:ConnectionStrings__DormitoryDb = $oldConnectionString }
        if ($null -eq $oldUrls) { Remove-Item Env:ASPNETCORE_URLS -ErrorAction SilentlyContinue } else { $env:ASPNETCORE_URLS = $oldUrls }
        if ($null -eq $oldBootstrapSecret) { Remove-Item Env:Bootstrap__Secret -ErrorAction SilentlyContinue } else { $env:Bootstrap__Secret = $oldBootstrapSecret }
        if ($null -eq $oldApplicationMode) { Remove-Item Env:Application__Mode -ErrorAction SilentlyContinue } else { $env:Application__Mode = $oldApplicationMode }
    }

    if ($runExitCode -ne 0) {
        throw "Uygulama $runExitCode çıkış koduyla durdu."
    }
}
catch {
    [Console]::Error.WriteLine("Başlatma hatası: $($_.Exception.Message)")
    exit 1
}
