using System.Data;
using System.Security.Cryptography;
using System.Text;
using Dormitory.Api.Contracts;
using Dormitory.Api.Data;
using Dormitory.Api.Models;
using Dormitory.Api.Security;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Dormitory.Api.Api;

public static class AuthEndpoints
{
    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth");

        group.MapGet("/status", async (DormitoryDbContext db, IConfiguration configuration, CancellationToken ct) =>
        {
            var configured = !string.IsNullOrWhiteSpace(configuration.GetConnectionString("DormitoryDb"));
            var connected = false;
            var hasUsers = true;
            var adminRoleExists = false;

            if (configured)
            {
                try
                {
                    connected = await db.Database.CanConnectAsync(ct);
                    if (connected)
                    {
                        hasUsers = await db.Users.AnyAsync(ct);
                        adminRoleExists = await db.AppRoles.AnyAsync(x => x.RoleName == "Admin", ct);
                    }
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    connected = false;
                }
            }

            var secretConfigured = !string.IsNullOrWhiteSpace(configuration["Bootstrap:Secret"]);
            return Results.Ok(new
            {
                databaseConfigured = configured,
                databaseConnected = connected,
                setupRequired = connected && !hasUsers,
                bootstrapAvailable = connected && !hasUsers && adminRoleExists && secretConfigured,
                referenceRolesReady = adminRoleExists
            });
        });

        group.MapPost("/bootstrap", async (BootstrapRequest request, DormitoryDbContext db,
            IConfiguration configuration, IPasswordHasher<AppUser> hasher, HttpContext http, CancellationToken ct) =>
        {
            var expectedSecret = configuration["Bootstrap:Secret"];
            if (string.IsNullOrWhiteSpace(expectedSecret))
                return Results.Problem(statusCode: 503, title: "İlk kurulum anahtarı ayarlanmamış",
                    detail: "BOOTSTRAP__SECRET ortam değişkenini ayarlayıp uygulamayı yeniden başlatın.");
            if (!SecretMatches(expectedSecret, request.BootstrapSecret))
                return Results.Problem(statusCode: 403, title: "Kurulum anahtarı geçersiz");

            var userName = request.UserName?.Trim();
            if (string.IsNullOrWhiteSpace(userName) || userName.Length is < 3 or > 100)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["userName"] = ["Kullanıcı adı 3–100 karakter olmalıdır."] });
            if (string.IsNullOrWhiteSpace(request.Password) || request.Password.Length < 12)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["password"] = ["Parola en az 12 karakter olmalıdır."] });

            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            if (await db.Users.AnyAsync(ct))
                return Results.Conflict(new { title = "İlk yönetici zaten oluşturulmuş." });

            var adminRole = await db.AppRoles.SingleOrDefaultAsync(x => x.RoleName == "Admin", ct);
            if (adminRole is null)
                return Results.Problem(statusCode: 409, title: "Başvuru rolleri bulunamadı",
                    detail: "Önce Database/05_SeedReferenceData.sql dosyasını çalıştırın.");

            var user = new AppUser { UserName = userName, IsActive = true, CreatedAt = DateTime.UtcNow };
            user.PasswordHash = hasher.HashPassword(user, request.Password);
            db.Users.Add(user);
            db.UserRoles.Add(new UserRole { User = user, Role = adminRole, AssignedAt = DateTime.UtcNow });
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);

            await SignInAsync(http, user, [adminRole.RoleName]);
            return Results.Created("/api/auth/me", new { userId = user.UserID, userName = user.UserName, roles = new[] { adminRole.RoleName } });
        }).RequireRateLimiting("login");

        group.MapPost("/login", async (LoginRequest request, DormitoryDbContext db,
            IPasswordHasher<AppUser> hasher, HttpContext http, CancellationToken ct) =>
        {
            var userName = request.UserName?.Trim();
            if (string.IsNullOrWhiteSpace(userName) || string.IsNullOrEmpty(request.Password))
                return Results.Problem(statusCode: 400, title: "Kullanıcı adı ve parola gereklidir.");

            var user = await db.Users.SingleOrDefaultAsync(x => x.UserName == userName, ct);
            if (user is null || !user.IsActive)
                return Results.Problem(statusCode: 401, title: "Kullanıcı adı veya parola hatalı.");

            var verification = hasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
            if (verification == PasswordVerificationResult.Failed)
                return Results.Problem(statusCode: 401, title: "Kullanıcı adı veya parola hatalı.");

            var roles = await db.UserRoles.Where(x => x.UserID == user.UserID && x.EndedAt == null)
                .Select(x => x.Role!.RoleName).Distinct().ToListAsync(ct);
            if (roles.Count == 0)
                return Results.Problem(statusCode: 403, title: "Etkin rol ataması bulunamadı.");

            user.LastLoginAt = DateTime.UtcNow;
            if (verification == PasswordVerificationResult.SuccessRehashNeeded)
                user.PasswordHash = hasher.HashPassword(user, request.Password);
            await db.SaveChangesAsync(ct);
            await SignInAsync(http, user, roles);
            return Results.Ok(new { userId = user.UserID, userName = user.UserName, roles });
        }).RequireRateLimiting("login");

        group.MapPost("/logout", async (HttpContext http) =>
        {
            await http.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return Results.NoContent();
        }).RequireAuthorization();

        group.MapGet("/me", (HttpContext http) => Results.Ok(new
        {
            userId = http.User.UserId(),
            userName = http.User.Identity?.Name,
            roles = http.User.FindAll(System.Security.Claims.ClaimTypes.Role).Select(x => x.Value).ToArray()
        })).RequireAuthorization();

        group.MapGet("/profile", async (DormitoryDbContext db, HttpContext http, CancellationToken ct) =>
        {
            var user = await db.Users.AsNoTracking().Include(x => x.UserRoles).ThenInclude(x => x.Role)
                .SingleOrDefaultAsync(x => x.UserID == http.User.UserId(), ct);
            if (user is null) return Results.NotFound();

            var roles = user.UserRoles.Where(x => x.EndedAt is null)
                .Select(x => x.Role!.RoleName).Distinct().ToArray();
            var email = user.StaffID.HasValue
                ? await db.Staff.AsNoTracking().Where(x => x.StaffID == user.StaffID.Value)
                    .Select(x => x.Email).SingleOrDefaultAsync(ct)
                : null;
            var permissions = new HashSet<string>(StringComparer.Ordinal)
            {
                "dashboard.view", "students.view", "rooms.view", "reports.view", "account.manage"
            };
            if (roles.Contains("Admin") || roles.Contains("Dormitory Manager"))
                permissions.UnionWith(["students.manage", "rooms.manage", "assignments.manage", "departures.manage", "operations.manage", "staff.manage"]);
            if (roles.Contains("Admin") || roles.Contains("Accounting Staff"))
                permissions.Add("finance.manage");
            if (roles.Contains("Admin"))
                permissions.UnionWith(["users.manage", "audit.view"]);

            return Results.Ok(new
            {
                user.UserID, user.UserName, email, roles, user.CreatedAt,
                permissions = permissions.OrderBy(x => x).ToArray()
            });
        }).RequireAuthorization();

        group.MapPut("/password", async (ChangePasswordRequest request, DormitoryDbContext db,
            IPasswordHasher<AppUser> hasher, HttpContext http, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.CurrentPassword))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["currentPassword"] = ["Mevcut parolanızı girin."] });
            if (string.IsNullOrWhiteSpace(request.NewPassword) || request.NewPassword.Length < 12)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["newPassword"] = ["Yeni parola en az 12 karakter olmalıdır."] });
            if (string.Equals(request.CurrentPassword, request.NewPassword, StringComparison.Ordinal))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["newPassword"] = ["Yeni parola mevcut paroladan farklı olmalıdır."] });

            var user = await db.Users.SingleOrDefaultAsync(x => x.UserID == http.User.UserId(), ct);
            if (user is null) return Results.NotFound();
            if (hasher.VerifyHashedPassword(user, user.PasswordHash, request.CurrentPassword) == PasswordVerificationResult.Failed)
                return Results.Problem(statusCode: 400, title: "Mevcut parola doğrulanamadı.");

            user.PasswordHash = hasher.HashPassword(user, request.NewPassword);
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        }).RequireAuthorization();

        return app;
    }

    private static bool SecretMatches(string expected, string? supplied)
    {
        var expectedHash = SHA256.HashData(Encoding.UTF8.GetBytes(expected));
        var suppliedHash = SHA256.HashData(Encoding.UTF8.GetBytes(supplied ?? ""));
        return CryptographicOperations.FixedTimeEquals(expectedHash, suppliedHash);
    }

    private static Task SignInAsync(HttpContext http, AppUser user, IEnumerable<string> roles) =>
        http.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme,
            AuthClaims.PrincipalFor(user, roles),
            new AuthenticationProperties { IsPersistent = true, AllowRefresh = true });
}
