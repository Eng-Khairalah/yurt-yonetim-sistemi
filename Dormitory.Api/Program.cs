using System.Threading.RateLimiting;
using System.Data;
using Dormitory.Api.Api;
using Dormitory.Api.Data;
using Dormitory.Api.Models;
using Dormitory.Api.Security;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("DormitoryDb") ?? "";
var configuredMode = builder.Configuration["Application:Mode"] ?? "Normal";
if (!string.Equals(configuredMode, "Normal", StringComparison.OrdinalIgnoreCase)
    && !string.Equals(configuredMode, "Demo", StringComparison.OrdinalIgnoreCase))
    throw new InvalidOperationException("Application:Mode must be Normal or Demo.");
var isDemoMode = string.Equals(configuredMode, "Demo", StringComparison.OrdinalIgnoreCase);
if (!string.IsNullOrWhiteSpace(connectionString))
{
    var configuredDatabase = new SqlConnectionStringBuilder(connectionString).InitialCatalog;
    var expectedDatabase = isDemoMode ? "YurtYonetimDB_Test" : "YurtYonetimDB";
    if (!string.Equals(configuredDatabase, expectedDatabase, StringComparison.OrdinalIgnoreCase))
        throw new InvalidOperationException($"{configuredMode} mode must use the {expectedDatabase} database.");
}
else if (isDemoMode)
{
    throw new InvalidOperationException("Demo mode requires the YurtYonetimDB_Test database.");
}

builder.Services.AddDbContext<DormitoryDbContext>(options => options
    .UseSqlServer(connectionString));
builder.Services.AddSingleton<IPasswordHasher<AppUser>, PasswordHasher<AppUser>>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddProblemDetails();
var defaultKeyDirectory = isDemoMode
    ? Path.Combine(builder.Environment.ContentRootPath, ".keys", "demo")
    : Path.Combine(builder.Environment.ContentRootPath, ".keys");
var keyDirectory = builder.Configuration["DataProtection:KeysDirectory"] ?? defaultKeyDirectory;
Directory.CreateDirectory(keyDirectory);
var dataProtection = builder.Services.AddDataProtection()
    .SetApplicationName(isDemoMode ? "YurtYonetimSistemi.Demo" : "YurtYonetimSistemi")
    .PersistKeysToFileSystem(new DirectoryInfo(keyDirectory));
if (OperatingSystem.IsWindows())
    dataProtection.ProtectKeysWithDpapi();
builder.Services.AddOpenApi();

builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        options.Cookie.Name = isDemoMode ? "YurtYonetim.Auth.Demo" : "YurtYonetim.Auth";
        options.Cookie.HttpOnly = true;
        options.Cookie.IsEssential = true;
        options.Cookie.SameSite = SameSiteMode.Strict;
        options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
        options.ExpireTimeSpan = TimeSpan.FromHours(8);
        options.SlidingExpiration = true;
        options.Events.OnRedirectToLogin = context =>
        {
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        };
        options.Events.OnRedirectToAccessDenied = context =>
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return Task.CompletedTask;
        };
        options.Events.OnValidatePrincipal = async context =>
        {
            var id = context.Principal?.UserId() ?? 0;
            var db = context.HttpContext.RequestServices.GetRequiredService<DormitoryDbContext>();
            var account = id <= 0 ? null : await db.Users.AsNoTracking()
                .Where(x => x.UserID == id)
                .Select(x => new
                {
                    x.UserID, x.UserName, x.IsActive,
                    Roles = x.UserRoles.Where(r => r.EndedAt == null).Select(r => r.Role!.RoleName).ToList()
                }).SingleOrDefaultAsync(context.HttpContext.RequestAborted);
            if (account is null || !account.IsActive || account.Roles.Count == 0)
            {
                context.RejectPrincipal();
                await context.HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
                return;
            }

            var ticketRoles = context.Principal!.FindAll(System.Security.Claims.ClaimTypes.Role)
                .Select(x => x.Value).OrderBy(x => x).ToArray();
            var currentRoles = account.Roles.OrderBy(x => x).ToArray();
            if (!ticketRoles.SequenceEqual(currentRoles, StringComparer.Ordinal))
            {
                context.ReplacePrincipal(AuthClaims.PrincipalFor(new AppUser { UserID = account.UserID, UserName = account.UserName }, currentRoles));
                context.ShouldRenew = true;
            }
        };
    });

builder.Services.AddAuthorizationBuilder()
    .AddPolicy(Policies.AdminOrManager, policy => policy.RequireRole("Admin", "Dormitory Manager"))
    .AddPolicy(Policies.Finance, policy => policy.RequireRole("Admin", "Accounting Staff"))
    .AddPolicy(Policies.Admin, policy => policy.RequireRole("Admin"));

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("login", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 8,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
            AutoReplenishment = true
        }));
});

builder.Services.Configure<JsonOptions>(options => options.SerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase);

var app = builder.Build();

app.UseExceptionHandler(error => error.Run(async context =>
{
    var exception = context.Features.Get<Microsoft.AspNetCore.Diagnostics.IExceptionHandlerFeature>()?.Error;
    var logger = context.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("ApiErrors");
    if (exception is not null)
        logger.LogError(exception, "Unhandled request error for {Path}", context.Request.Path);

    var sqlException = exception?.GetBaseException() as SqlException;
    var workflowFailure = sqlException is { Number: >= 51000 and <= 51099 };
    var status = exception switch
    {
        Microsoft.EntityFrameworkCore.DbUpdateException => StatusCodes.Status409Conflict,
        SqlException { Number: 2601 or 2627 } => StatusCodes.Status409Conflict,
        _ when workflowFailure => StatusCodes.Status409Conflict,
        _ => StatusCodes.Status500InternalServerError
    };
    context.Response.StatusCode = status;
    context.Response.ContentType = "application/problem+json";
    await context.Response.WriteAsJsonAsync(new
    {
        type = "about:blank",
        title = workflowFailure ? "İşlem kuralı uygulanamadı" : status == StatusCodes.Status409Conflict ? "Veri kaydı çakışması" : "Beklenmeyen sunucu hatası",
        status,
        detail = workflowFailure
            ? exception?.GetBaseException().Message
            : status == StatusCodes.Status409Conflict
                ? "İşlem mevcut bir kayıtla çakışıyor. Bilgileri kontrol edip yeniden deneyin."
                : "İşlem tamamlanamadı. Lütfen daha sonra yeniden deneyin.",
        traceId = context.TraceIdentifier
    });
}));

if (!app.Environment.IsDevelopment())
    app.UseHsts();

app.Use(async (context, next) =>
{
    context.Response.OnStarting(() =>
    {
        context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        context.Response.Headers["X-Frame-Options"] = "DENY";
        context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
        context.Response.Headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
        return Task.CompletedTask;
    });
    await next();
});
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseRateLimiter();
app.UseAuthentication();
app.Use(async (context, next) =>
{
    var userId = context.User.UserId();
    if (userId <= 0)
    {
        await next();
        return;
    }

    var db = context.RequestServices.GetRequiredService<DormitoryDbContext>();
    await db.Database.OpenConnectionAsync(context.RequestAborted);
    try
    {
        var connection = db.Database.GetDbConnection();
        await using var command = connection.CreateCommand();
        command.CommandText = "EXEC sys.sp_set_session_context @key=N'UserID', @value=@UserID;";
        var parameter = command.CreateParameter();
        parameter.ParameterName = "@UserID";
        parameter.DbType = DbType.Int32;
        parameter.Value = userId;
        command.Parameters.Add(parameter);
        await command.ExecuteNonQueryAsync(context.RequestAborted);
        await next();
    }
    finally
    {
        try
        {
            var connection = db.Database.GetDbConnection();
            await using var command = connection.CreateCommand();
            command.CommandText = "EXEC sys.sp_set_session_context @key=N'UserID', @value=NULL;";
            await command.ExecuteNonQueryAsync(CancellationToken.None);
        }
        catch (Exception ex)
        {
            context.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("AuditContext")
                .LogWarning(ex, "Could not clear SQL audit actor context.");
        }
        await db.Database.CloseConnectionAsync();
    }
});
app.UseAuthorization();

app.MapGet("/api/app-mode", (HttpContext context) =>
{
    context.Response.Headers.CacheControl = "no-store";
    return Results.Ok(new { mode = isDemoMode ? "demo" : "normal" });
});
app.MapGet("/health", () => Results.Ok(new { status = "ok", service = "Yurt Yönetim Sistemi" }));
app.MapGet("/api/health", async Task<IResult> (DormitoryDbContext db, IConfiguration configuration, CancellationToken cancellationToken) =>
{
    if (string.IsNullOrWhiteSpace(configuration.GetConnectionString("DormitoryDb")))
        return Results.Json(new { status = "degraded", database = "not-configured" }, statusCode: StatusCodes.Status503ServiceUnavailable);
    try
    {
        var connected = await db.Database.CanConnectAsync(cancellationToken);
        return connected
            ? Results.Ok(new { status = "ok", database = "connected" })
            : Results.Json(new { status = "degraded", database = "unavailable" }, statusCode: StatusCodes.Status503ServiceUnavailable);
    }
    catch (Exception ex) when (ex is not OperationCanceledException)
    {
        return Results.Json(new { status = "degraded", database = "unavailable" }, statusCode: StatusCodes.Status503ServiceUnavailable);
    }
});

app.MapOpenApi();
app.MapAuthEndpoints();
app.MapDormitoryEndpoints();
app.MapOperationsEndpoints();
app.MapFinanceEndpoints();
app.MapAdministrationEndpoints();

app.Run();

public partial class Program;
