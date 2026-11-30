using Dormitory.Api.Contracts;
using Dormitory.Api.Data;
using Dormitory.Api.Models;
using Dormitory.Api.Security;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Dormitory.Api.Api;

public static class AdministrationEndpoints
{
    public static IEndpointRouteBuilder MapAdministrationEndpoints(this IEndpointRouteBuilder app)
    {
        var admin = app.MapGroup("/api/admin").RequireAuthorization(Policies.Admin);

        admin.MapGet("/roles", async (DormitoryDbContext db, CancellationToken ct) =>
            Results.Ok(await db.AppRoles.AsNoTracking().OrderBy(x => x.RoleName)
                .Select(x => new { x.AppRoleID, x.RoleName }).ToListAsync(ct)));

        admin.MapGet("/users", async (DormitoryDbContext db, CancellationToken ct) =>
        {
            var users = await db.Users.AsNoTracking().Include(x => x.UserRoles).ThenInclude(x => x.Role)
                .OrderBy(x => x.UserName).ToListAsync(ct);
            return Results.Ok(users.Select(x => new
            {
                x.UserID, x.StaffID, x.UserName, x.IsActive, x.CreatedAt, x.LastLoginAt,
                roles = x.UserRoles.Where(r => r.EndedAt == null).Select(r => r.Role!.RoleName).OrderBy(r => r).ToArray()
            }));
        });

        admin.MapPost("/users", async Task<IResult> (UserCreateRequest request, DormitoryDbContext db,
            IPasswordHasher<AppUser> hasher, CancellationToken ct) =>
        {
            var errors = ValidateUserNameAndPassword(request.UserName, request.Password);
            var roleNames = NormalizeRoles(request.Roles);
            if (roleNames.Length == 0) errors["roles"] = ["En az bir rol seçin."];
            if (request.StaffID.HasValue && !await db.Staff.AnyAsync(x => x.StaffID == request.StaffID.Value, ct))
                errors["staffId"] = ["Personel kaydı bulunamadı."];
            if (errors.Count > 0) return Results.ValidationProblem(errors);

            var roles = await db.AppRoles.Where(x => roleNames.Contains(x.RoleName)).ToListAsync(ct);
            if (roles.Count != roleNames.Length) return Results.ValidationProblem(new Dictionary<string, string[]> { ["roles"] = ["Seçilen rollerden biri bulunamadı."] });

            var userName = request.UserName!.Trim();
            if (await db.Users.AnyAsync(x => x.UserName == userName, ct))
                return Results.Conflict(new { title = "Bu kullanıcı adı kullanılıyor." });

            var user = new AppUser { StaffID = request.StaffID, UserName = userName, IsActive = true, CreatedAt = DateTime.UtcNow };
            user.PasswordHash = hasher.HashPassword(user, request.Password!);
            db.Users.Add(user);
            var assignedAt = DateTime.UtcNow;
            foreach (var role in roles)
                db.UserRoles.Add(new UserRole { User = user, Role = role, AssignedAt = assignedAt });
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/admin/users/{user.UserID}", new { user.UserID, user.UserName });
        });

        admin.MapPut("/users/{id:int}/roles", async Task<IResult> (int id, UserRoleRequest request,
            DormitoryDbContext db, HttpContext http, CancellationToken ct) =>
        {
            var user = await db.Users.Include(x => x.UserRoles).ThenInclude(x => x.Role)
                .SingleOrDefaultAsync(x => x.UserID == id, ct);
            if (user is null) return Results.NotFound();
            if (user.UserID == http.User.UserId()) return Results.Conflict(new { title = "Kendi rol atamalarınızı bu ekrandan değiştiremezsiniz." });

            var roleNames = NormalizeRoles(request.Roles);
            if (roleNames.Length == 0) return Results.ValidationProblem(new Dictionary<string, string[]> { ["roles"] = ["En az bir rol seçin."] });
            var targetRoles = await db.AppRoles.Where(x => roleNames.Contains(x.RoleName)).ToListAsync(ct);
            if (targetRoles.Count != roleNames.Length) return Results.ValidationProblem(new Dictionary<string, string[]> { ["roles"] = ["Bir veya daha fazla rol bulunamadı."] });

            var isRemovingAdmin = user.UserRoles.Any(x => x.EndedAt is null && x.Role?.RoleName == "Admin")
                && !roleNames.Contains("Admin");
            if (isRemovingAdmin)
            {
                var anotherAdminExists = await db.Users.AnyAsync(x => x.IsActive && x.UserID != id
                    && x.UserRoles.Any(r => r.EndedAt == null && r.Role!.RoleName == "Admin"), ct);
                if (!anotherAdminExists) return Results.Conflict(new { title = "Son etkin yöneticinin rolü kaldırılamaz." });
            }

            var now = DateTime.UtcNow;
            var active = user.UserRoles.Where(x => x.EndedAt is null).ToList();
            foreach (var current in active.Where(x => !roleNames.Contains(x.Role!.RoleName)))
                current.EndedAt = now;

            var activeNames = active.Select(x => x.Role!.RoleName).ToHashSet(StringComparer.OrdinalIgnoreCase);
            foreach (var role in targetRoles.Where(x => !activeNames.Contains(x.RoleName)))
            {
                var previous = await db.UserRoles.Where(x => x.UserID == id && x.AppRoleID == role.AppRoleID)
                    .MaxAsync(x => (DateTime?)x.AssignedAt, ct);
                var nowAtSecond = TruncateToSeconds(now);
                var assignedAt = previous.HasValue && previous.Value >= nowAtSecond ? previous.Value.AddSeconds(1) : nowAtSecond;
                db.UserRoles.Add(new UserRole { UserID = id, AppRoleID = role.AppRoleID, AssignedAt = assignedAt });
            }

            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        admin.MapPut("/users/{id:int}/active", async Task<IResult> (int id, bool isActive,
            DormitoryDbContext db, HttpContext http, CancellationToken ct) =>
        {
            if (id == http.User.UserId() && !isActive) return Results.Conflict(new { title = "Etkin oturumunuzu kapatmak için önce başka bir yönetici kullanın." });
            var user = await db.Users.SingleOrDefaultAsync(x => x.UserID == id, ct);
            if (user is null) return Results.NotFound();
            if (user.IsActive && !isActive && await db.Users.CountAsync(x => x.IsActive
                && x.UserRoles.Any(r => r.EndedAt == null && r.Role!.RoleName == "Admin"), ct) <= 1
                && await db.UserRoles.AnyAsync(x => x.UserID == id && x.EndedAt == null && x.Role!.RoleName == "Admin", ct))
                return Results.Conflict(new { title = "Son etkin yönetici devre dışı bırakılamaz." });
            user.IsActive = isActive;
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        admin.MapPut("/users/{id:int}/password", async Task<IResult> (int id, LoginRequest request,
            DormitoryDbContext db, IPasswordHasher<AppUser> hasher, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.Password) || request.Password.Length < 12)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["password"] = ["Parola en az 12 karakter olmalıdır."] });
            var user = await db.Users.SingleOrDefaultAsync(x => x.UserID == id, ct);
            if (user is null) return Results.NotFound();
            user.PasswordHash = hasher.HashPassword(user, request.Password);
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        var staff = app.MapGroup("/api/staff").RequireAuthorization(Policies.AdminOrManager);
        staff.MapGet("/", async (DormitoryDbContext db, CancellationToken ct) =>
        {
            var records = await db.Staff.AsNoTracking().OrderBy(x => x.LastName).ThenBy(x => x.FirstName).ToListAsync(ct);
            return Results.Ok(records.Select(x => new { x.StaffID, x.FirstName, x.LastName, x.Email, x.PhoneNumber, x.IsActive }));
        });

        staff.MapPost("/", async Task<IResult> (StaffRequest request, DormitoryDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.FirstName) || request.FirstName.Length > 100
                || string.IsNullOrWhiteSpace(request.LastName) || request.LastName.Length > 100)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["name"] = ["Ad ve soyad gereklidir (en fazla 100 karakter)."] });
            if (request.Email?.Length > 254 || request.PhoneNumber?.Length > 30)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["contact"] = ["E-posta veya telefon alanı sınırı aşıldı."] });
            var record = new Staff
            {
                FirstName = request.FirstName.Trim(), LastName = request.LastName.Trim(),
                Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim(),
                PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim(),
                IsActive = request.IsActive
            };
            db.Staff.Add(record);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/staff/{record.StaffID}", new { record.StaffID });
        });

        staff.MapGet("/job-roles", async (DormitoryDbContext db, CancellationToken ct) =>
            Results.Ok(await db.StaffJobRoles.AsNoTracking().OrderBy(x => x.RoleName)
                .Select(x => new { x.JobRoleID, x.RoleName }).ToListAsync(ct)));

        staff.MapPost("/{id:int}/job-roles/{jobRoleId:int}", async Task<IResult> (int id, int jobRoleId,
            DormitoryDbContext db, CancellationToken ct) =>
        {
            if (!await db.Staff.AnyAsync(x => x.StaffID == id, ct) || !await db.StaffJobRoles.AnyAsync(x => x.JobRoleID == jobRoleId, ct))
                return Results.NotFound();
            if (await db.StaffRoleAssignments.AnyAsync(x => x.StaffID == id && x.JobRoleID == jobRoleId && x.EndedAt == null, ct))
                return Results.Conflict(new { title = "Bu personel rolü zaten etkin." });
            var previous = await db.StaffRoleAssignments.Where(x => x.StaffID == id && x.JobRoleID == jobRoleId)
                .MaxAsync(x => (DateTime?)x.AssignedAt, ct);
            var now = TruncateToSeconds(DateTime.UtcNow);
            var assignedAt = previous.HasValue && previous.Value >= now ? previous.Value.AddSeconds(1) : now;
            db.StaffRoleAssignments.Add(new StaffRoleAssignment { StaffID = id, JobRoleID = jobRoleId, AssignedAt = assignedAt });
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/staff/{id}/job-roles/{jobRoleId}", new { id, jobRoleId });
        });

        staff.MapDelete("/{id:int}/job-roles/{jobRoleId:int}", async Task<IResult> (int id, int jobRoleId,
            DormitoryDbContext db, CancellationToken ct) =>
        {
            var current = await db.StaffRoleAssignments.SingleOrDefaultAsync(x => x.StaffID == id
                && x.JobRoleID == jobRoleId && x.EndedAt == null, ct);
            if (current is null) return Results.NotFound();
            current.EndedAt = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        admin.MapGet("/audit", async (int limit, DormitoryDbContext db, CancellationToken ct) =>
        {
            limit = Math.Clamp(limit <= 0 ? 100 : limit, 1, 500);
            return Results.Ok(await db.AuditLogs.AsNoTracking().OrderByDescending(x => x.ChangedAt).Take(limit)
                .Select(x => new { x.AuditLogID, x.TableName, x.RecordID, x.OperationType, x.OldValues, x.NewValues, x.ChangedAt, x.ChangedBy })
                .ToListAsync(ct));
        });

        return app;
    }

    private static Dictionary<string, string[]> ValidateUserNameAndPassword(string? userName, string? password)
    {
        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(userName) || userName.Trim().Length is < 3 or > 100)
            errors["userName"] = ["Kullanıcı adı 3–100 karakter olmalıdır."];
        if (string.IsNullOrWhiteSpace(password) || password.Length < 12)
            errors["password"] = ["Parola en az 12 karakter olmalıdır."];
        return errors;
    }

    private static string[] NormalizeRoles(IEnumerable<string>? roles) => roles?
        .Select(x => x.Trim()).Where(x => x.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToArray() ?? [];

    private static DateTime TruncateToSeconds(DateTime value) =>
        new(value.Ticks - value.Ticks % TimeSpan.TicksPerSecond, DateTimeKind.Utc);
}
