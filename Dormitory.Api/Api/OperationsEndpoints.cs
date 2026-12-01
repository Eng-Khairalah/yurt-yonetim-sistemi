using System.Data;
using Dormitory.Api.Api;
using Dormitory.Api.Contracts;
using Dormitory.Api.Data;
using Dormitory.Api.Models;
using Dormitory.Api.Security;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Dormitory.Api.Api;

public static class OperationsEndpoints
{
    public static IEndpointRouteBuilder MapOperationsEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api").RequireAuthorization();

        var assignments = api.MapGroup("/assignments").RequireAuthorization(Policies.AdminOrManager);
        assignments.MapGet("/", async Task<IResult> (bool history, int page, int pageSize,
            DormitoryDbContext db, CancellationToken ct) =>
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize <= 0 ? 25 : pageSize, 1, 100);
            var query = db.RoomAssignments.AsNoTracking();
            if (!history) query = query.Where(x => x.EndDate == null);
            var total = await query.CountAsync(ct);
            var rows = await query.OrderByDescending(x => x.StartDate).ThenByDescending(x => x.RoomAssignmentID)
                .Skip((page - 1) * pageSize).Take(pageSize)
                .Include(x => x.Student).Include(x => x.Bed).ThenInclude(x => x!.Room).ThenInclude(x => x!.Building)
                .ToListAsync(ct);
            return Results.Ok(new
            {
                items = rows.Select(x => new
                {
                    x.RoomAssignmentID, x.StudentID, studentNumber = x.Student?.StudentNumber,
                    studentName = $"{x.Student?.FirstName} {x.Student?.LastName}", x.BedID,
                    room = $"{x.Bed?.Room?.Building?.BuildingName} / {x.Bed?.Room?.RoomNumber} / {x.Bed?.BedNumber}",
                    x.StartDate, x.EndDate, x.AssignmentNotes
                }), total, page, pageSize
            });
        });

        assignments.MapPost("/", async Task<IResult> (AssignmentRequest request, DormitoryDbContext db,
            HttpContext http, CancellationToken ct) =>
        {
            if (request.StudentID <= 0 || request.BedID <= 0 || request.StartDate == default)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["assignment"] = ["Öğrenci, yatak ve başlangıç tarihi gereklidir."] });
            var parameters = new[]
            {
                new SqlParameter("@StudentID", SqlDbType.Int) { Value = request.StudentID },
                new SqlParameter("@BedID", SqlDbType.Int) { Value = request.BedID },
                new SqlParameter("@StartDate", SqlDbType.Date) { Value = request.StartDate.ToDateTime(TimeOnly.MinValue) },
                new SqlParameter("@AssignedByUserID", SqlDbType.Int) { Value = http.User.UserId() },
                new SqlParameter("@AssignmentNotes", SqlDbType.NVarChar, 500) { Value = (object?)request.AssignmentNotes ?? DBNull.Value }
            };
            var id = await ProcedureRunner.ExecuteScalarIntAsync(db, "dbo.AssignStudentToBed", parameters, ct);
            return Results.Created($"/api/assignments/{id}", new { roomAssignmentID = id });
        });

        var departures = api.MapGroup("/departures").RequireAuthorization(Policies.AdminOrManager);
        departures.MapGet("/", async (int? studentId, DormitoryDbContext db, CancellationToken ct) =>
            Results.Ok(await db.Departures.AsNoTracking().Include(x => x.Student)
                .Where(x => !studentId.HasValue || x.StudentID == studentId.Value)
                .OrderByDescending(x => x.DepartureDate)
                .Select(x => new
                {
                    x.DepartureID, x.StudentID, studentNumber = x.Student!.StudentNumber,
                    studentName = x.Student.FirstName + " " + x.Student.LastName,
                    x.DepartureDate, x.Reason, x.Notes, x.ProcessedAt
                }).ToListAsync(ct)));

        departures.MapPost("/", async Task<IResult> (DepartureRequest request, DormitoryDbContext db,
            HttpContext http, CancellationToken ct) =>
        {
            if (request.StudentID <= 0 || request.DepartureDate == default)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["departure"] = ["Öğrenci ve ayrılış tarihi gereklidir."] });
            var parameters = new[]
            {
                new SqlParameter("@StudentID", SqlDbType.Int) { Value = request.StudentID },
                new SqlParameter("@DepartureDate", SqlDbType.Date) { Value = request.DepartureDate.ToDateTime(TimeOnly.MinValue) },
                new SqlParameter("@Reason", SqlDbType.NVarChar, 250) { Value = (object?)request.Reason ?? DBNull.Value },
                new SqlParameter("@ProcessedByUserID", SqlDbType.Int) { Value = http.User.UserId() },
                new SqlParameter("@Notes", SqlDbType.NVarChar, 500) { Value = (object?)request.Notes ?? DBNull.Value }
            };
            await ProcedureRunner.ExecuteAsync(db, "dbo.ProcessStudentDeparture", parameters, ct);
            return Results.Ok(new { message = "Öğrencinin ayrılışı işlendi." });
        });

        var leave = api.MapGroup("/leave-requests").RequireAuthorization(Policies.AdminOrManager);
        leave.MapGet("/", async (string? status, int? studentId, DormitoryDbContext db, CancellationToken ct) =>
        {
            var query = db.LeaveRequests.AsNoTracking().Include(x => x.Student).AsQueryable();
            if (!string.IsNullOrWhiteSpace(status)) query = query.Where(x => x.RequestStatus == status);
            if (studentId.HasValue) query = query.Where(x => x.StudentID == studentId.Value);
            return Results.Ok(await query.OrderByDescending(x => x.RequestedAt)
                .Select(x => new
                {
                    x.LeaveRequestID, x.StudentID, studentNumber = x.Student!.StudentNumber,
                    studentName = x.Student.FirstName + " " + x.Student.LastName,
                    x.StartDate, x.EndDate, x.Reason, x.RequestStatus, x.RequestedAt, x.ReviewNotes
                }).ToListAsync(ct));
        });

        leave.MapPost("/", async Task<IResult> (LeaveRequestCreate request, DormitoryDbContext db, CancellationToken ct) =>
        {
            if (request.StudentID <= 0 || request.StartDate == default || request.EndDate < request.StartDate)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["dateRange"] = ["Öğrenci ve geçerli izin tarih aralığı gereklidir."] });
            if (!await db.Students.AnyAsync(x => x.StudentID == request.StudentID && x.StudentStatus == "Active", ct))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["studentId"] = ["Aktif öğrenci bulunamadı."] });
            var leaveRequest = new LeaveRequest
            {
                StudentID = request.StudentID, StartDate = DateTime.SpecifyKind(request.StartDate, DateTimeKind.Utc),
                EndDate = DateTime.SpecifyKind(request.EndDate, DateTimeKind.Utc), Reason = request.Reason?.Trim(),
                RequestStatus = "Pending", RequestedAt = DateTime.UtcNow
            };
            db.LeaveRequests.Add(leaveRequest);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/leave-requests/{leaveRequest.LeaveRequestID}", new { leaveRequest.LeaveRequestID });
        });

        leave.MapPut("/{id:int}/review", async Task<IResult> (int id, LeaveReviewRequest request,
            DormitoryDbContext db, HttpContext http, CancellationToken ct) =>
        {
            if (request.RequestStatus is not ("Approved" or "Rejected"))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["requestStatus"] = ["Karar Onayla veya Reddet olmalıdır."] });
            var record = await db.LeaveRequests.SingleOrDefaultAsync(x => x.LeaveRequestID == id, ct);
            if (record is null) return Results.NotFound();
            if (record.RequestStatus != "Pending") return Results.Conflict(new { title = "Yalnızca bekleyen izinler incelenebilir." });
            record.RequestStatus = request.RequestStatus;
            record.ReviewedByUserID = http.User.UserId();
            record.ReviewedAt = DateTime.UtcNow;
            record.ReviewNotes = string.IsNullOrWhiteSpace(request.ReviewNotes) ? null : request.ReviewNotes.Trim();
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        var movements = api.MapGroup("/entry-exit").RequireAuthorization(Policies.AdminOrManager);
        movements.MapGet("/", async (int? studentId, int limit, DormitoryDbContext db, CancellationToken ct) =>
        {
            limit = Math.Clamp(limit <= 0 ? 100 : limit, 1, 500);
            var query = db.EntryExitLogs.AsNoTracking().Include(x => x.Student).AsQueryable();
            if (studentId.HasValue) query = query.Where(x => x.StudentID == studentId.Value);
            var rows = await query.OrderByDescending(x => x.EventDateTime).Take(limit).ToListAsync(ct);
            return Results.Ok(rows.Select(x => new
            {
                x.EntryExitLogID, x.StudentID, studentNumber = x.Student?.StudentNumber,
                studentName = $"{x.Student?.FirstName} {x.Student?.LastName}", x.EventType, x.EventDateTime, x.Notes
            }));
        });

        movements.MapPost("/", async Task<IResult> (EntryExitRequest request, DormitoryDbContext db,
            HttpContext http, CancellationToken ct) =>
        {
            if (request.StudentID <= 0 || request.EventType is not ("Entry" or "Exit"))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["event"] = ["Öğrenci seçin ve Giriş veya Çıkış kaydedin."] });
            var parameters = new[]
            {
                new SqlParameter("@StudentID", SqlDbType.Int) { Value = request.StudentID },
                new SqlParameter("@EventType", SqlDbType.NVarChar, 10) { Value = request.EventType },
                new SqlParameter("@EventDateTime", SqlDbType.DateTime2) { Scale = 0, Value = request.EventDateTime?.ToUniversalTime() ?? DateTime.UtcNow },
                new SqlParameter("@RecordedByUserID", SqlDbType.Int) { Value = http.User.UserId() },
                new SqlParameter("@Notes", SqlDbType.NVarChar, 250) { Value = (object?)request.Notes ?? DBNull.Value }
            };
            await ProcedureRunner.ExecuteAsync(db, "dbo.RecordStudentEntryExit", parameters, ct);
            return Results.Ok(new { message = request.EventType == "Entry" ? "Giriş kaydedildi." : "Çıkış kaydedildi." });
        });

        var reports = api.MapGroup("/reports");
        reports.MapGet("/occupancy", async (DormitoryDbContext db, CancellationToken ct) =>
        {
            var rooms = await db.Rooms.AsNoTracking().Include(x => x.Building).Include(x => x.Beds)
                .ThenInclude(x => x.Assignments.Where(a => a.EndDate == null)).ToListAsync(ct);
            return Results.Ok(rooms.GroupBy(x => new { x.Building!.BuildingID, x.Building!.BuildingName, x.Building!.IsActive }).OrderBy(x => x.Key.BuildingName)
                .Select(g => new
                {
                    building = g.Key.BuildingName, buildingID = g.Key.BuildingID, isActive = g.Key.IsActive,
                    rooms = g.Select(r => new
                    {
                        r.RoomID, r.RoomNumber, r.FloorNumber, r.IsActive,
                        capacity = g.Key.IsActive && r.IsActive ? r.Beds.Count(b => b.IsActive) : 0,
                        occupied = g.Key.IsActive && r.IsActive ? r.Beds.Count(b => b.IsActive && b.Assignments.Any()) : 0
                    })
                }));
        });

        reports.MapGet("/movement", async (DateOnly? from, DateOnly? to, DormitoryDbContext db, CancellationToken ct) =>
        {
            var query = db.EntryExitLogs.AsNoTracking();
            if (from.HasValue) query = query.Where(x => x.EventDateTime >= from.Value.ToDateTime(TimeOnly.MinValue));
            if (to.HasValue) query = query.Where(x => x.EventDateTime < to.Value.AddDays(1).ToDateTime(TimeOnly.MinValue));
            return Results.Ok(await query.GroupBy(x => new { x.EventDateTime.Date, x.EventType })
                .OrderBy(x => x.Key.Date).Select(x => new { date = x.Key.Date, eventType = x.Key.EventType, count = x.Count() }).ToListAsync(ct));
        });

        return app;
    }
}
