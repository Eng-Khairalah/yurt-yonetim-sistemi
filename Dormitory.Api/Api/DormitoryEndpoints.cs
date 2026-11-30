using Dormitory.Api.Contracts;
using Dormitory.Api.Data;
using Dormitory.Api.Models;
using Dormitory.Api.Security;
using Microsoft.EntityFrameworkCore;

namespace Dormitory.Api.Api;

public static class DormitoryEndpoints
{
    public static IEndpointRouteBuilder MapDormitoryEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api").RequireAuthorization();

        api.MapGet("/summary", async Task<IResult> (DormitoryDbContext db, CancellationToken ct) =>
        {
            var today = DateOnly.FromDateTime(DateTime.Today);
            var activeStudents = await db.Students.CountAsync(x => x.StudentStatus == "Active", ct);
            var activeBeds = await db.Beds.CountAsync(x => x.IsActive && x.Room!.IsActive, ct);
            var occupiedBeds = await db.RoomAssignments.CountAsync(x => x.EndDate == null && x.Student!.StudentStatus == "Active", ct);
            var pendingLeaves = await db.LeaveRequests.CountAsync(x => x.RequestStatus == "Pending", ct);
            var openCharges = await db.FeeCharges.Where(x => x.ChargeStatus == "Open")
                .Select(x => new { x.Amount, Allocated = x.Allocations.Sum(a => (decimal?)a.AllocatedAmount) ?? 0m })
                .ToListAsync(ct);
            var outstanding = openCharges.Sum(x => Math.Max(0m, x.Amount - x.Allocated));
            var arrivals = await db.RoomAssignments.CountAsync(x => x.StartDate == today, ct);

            return Results.Ok(new
            {
                activeStudents,
                activeBeds,
                occupiedBeds,
                availableBeds = Math.Max(0, activeBeds - occupiedBeds),
                occupancyPercent = activeBeds == 0 ? 0 : Math.Round(occupiedBeds * 100d / activeBeds, 1),
                pendingLeaves,
                outstandingBalance = outstanding,
                assignmentsToday = arrivals
            });
        });

        var students = api.MapGroup("/students");
        students.MapGet("/", async Task<IResult> (string? search, string? status, int page, int pageSize,
            DormitoryDbContext db, CancellationToken ct) =>
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize <= 0 ? 25 : pageSize, 1, 100);
            var query = db.Students.AsNoTracking();
            if (!string.IsNullOrWhiteSpace(status))
                query = query.Where(x => x.StudentStatus == status);
            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim();
                query = query.Where(x => x.StudentNumber.Contains(term) || x.FirstName.Contains(term)
                    || x.LastName.Contains(term) || (x.Email != null && x.Email.Contains(term)));
            }

            var total = await query.CountAsync(ct);
            var records = await query.OrderBy(x => x.LastName).ThenBy(x => x.FirstName)
                .Skip((page - 1) * pageSize).Take(pageSize)
                .Include(x => x.Assignments.Where(a => a.EndDate == null))
                    .ThenInclude(a => a.Bed).ThenInclude(b => b!.Room).ThenInclude(r => r!.Building)
                .ToListAsync(ct);

            var items = records.Select(x =>
            {
                var current = x.Assignments.FirstOrDefault();
                return new
                {
                    x.StudentID, x.StudentNumber, x.FirstName, x.LastName, x.DateOfBirth,
                    x.Nationality, x.AdmissionDate, x.StudentStatus, x.Email, x.PhoneNumber,
                    room = current is null ? null : $"{current.Bed?.Room?.Building?.BuildingName} / {current.Bed?.Room?.RoomNumber} / {current.Bed?.BedNumber}",
                    currentBedID = current?.BedID
                };
            }).ToArray();

            return Results.Ok(new { items, total, page, pageSize });
        });

        students.MapGet("/{id:int}", async Task<IResult> (int id, DormitoryDbContext db, CancellationToken ct) =>
        {
            var student = await db.Students.AsNoTracking()
                .Include(x => x.Assignments).ThenInclude(a => a.Bed).ThenInclude(b => b!.Room).ThenInclude(r => r!.Building)
                .Include(x => x.Charges)
                .Include(x => x.Payments)
                .SingleOrDefaultAsync(x => x.StudentID == id, ct);
            return student is null ? Results.NotFound() : Results.Ok(new
            {
                student.StudentID, student.StudentNumber, student.FirstName, student.LastName,
                student.DateOfBirth, student.Nationality, student.AdmissionDate, student.StudentStatus,
                student.Email, student.PhoneNumber,
                assignments = student.Assignments.OrderByDescending(x => x.StartDate).Select(x => new
                {
                    x.RoomAssignmentID, x.BedID, x.StartDate, x.EndDate, x.AssignmentNotes,
                    room = $"{x.Bed?.Room?.Building?.BuildingName} / {x.Bed?.Room?.RoomNumber} / {x.Bed?.BedNumber}"
                }),
                chargeCount = student.Charges.Count,
                paymentCount = student.Payments.Count
            });
        });

        students.MapPost("/", async Task<IResult> (StudentRequest request, DormitoryDbContext db, CancellationToken ct) =>
        {
            var errors = new Dictionary<string, string[]>();
            AddRequired(errors, "studentNumber", request.StudentNumber, 30);
            AddRequired(errors, "firstName", request.FirstName, 100);
            AddRequired(errors, "lastName", request.LastName, 100);
            AddOptionalLength(errors, "email", request.Email, 254);
            AddOptionalLength(errors, "phoneNumber", request.PhoneNumber, 30);
            if (request.AdmissionDate == default) errors["admissionDate"] = ["Kayıt tarihi gereklidir."];
            if (!IsStudentStatus(request.StudentStatus)) errors["studentStatus"] = ["Durum Active, Inactive veya Suspended olmalıdır."];
            if (request.Email is not null && request.Email.Length > 0 && !request.Email.Contains('@')) errors["email"] = ["Geçerli bir e-posta adresi girin."];
            if (errors.Count > 0) return Results.ValidationProblem(errors);

            var student = new Student
            {
                StudentNumber = request.StudentNumber!.Trim(), FirstName = request.FirstName!.Trim(), LastName = request.LastName!.Trim(),
                DateOfBirth = request.DateOfBirth, Nationality = NullIfBlank(request.Nationality), AdmissionDate = request.AdmissionDate,
                StudentStatus = request.StudentStatus!, Email = NullIfBlank(request.Email), PhoneNumber = NullIfBlank(request.PhoneNumber),
                CreatedAt = DateTime.UtcNow
            };
            db.Students.Add(student);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/students/{student.StudentID}", new { student.StudentID });
        }).RequireAuthorization(Policies.AdminOrManager);

        students.MapPut("/{id:int}", async Task<IResult> (int id, StudentRequest request, DormitoryDbContext db, CancellationToken ct) =>
        {
            var student = await db.Students.SingleOrDefaultAsync(x => x.StudentID == id, ct);
            if (student is null) return Results.NotFound();
            if (student.StudentStatus == "Departed") return Results.Conflict(new { title = "Ayrılmış öğrencinin kaydı değiştirilemez." });

            var errors = new Dictionary<string, string[]>();
            AddRequired(errors, "studentNumber", request.StudentNumber, 30);
            AddRequired(errors, "firstName", request.FirstName, 100);
            AddRequired(errors, "lastName", request.LastName, 100);
            AddOptionalLength(errors, "email", request.Email, 254);
            AddOptionalLength(errors, "phoneNumber", request.PhoneNumber, 30);
            if (!IsStudentStatus(request.StudentStatus)) errors["studentStatus"] = ["Durum Active, Inactive veya Suspended olmalıdır."];
            if (errors.Count > 0) return Results.ValidationProblem(errors);

            student.StudentNumber = request.StudentNumber!.Trim();
            student.FirstName = request.FirstName!.Trim();
            student.LastName = request.LastName!.Trim();
            student.DateOfBirth = request.DateOfBirth;
            student.Nationality = NullIfBlank(request.Nationality);
            student.AdmissionDate = request.AdmissionDate;
            student.StudentStatus = request.StudentStatus!;
            student.Email = NullIfBlank(request.Email);
            student.PhoneNumber = NullIfBlank(request.PhoneNumber);
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        }).RequireAuthorization(Policies.AdminOrManager);

        var buildings = api.MapGroup("/buildings");
        buildings.MapGet("/", async (DormitoryDbContext db, CancellationToken ct) =>
            Results.Ok(await db.Buildings.AsNoTracking().OrderBy(x => x.BuildingName)
                .Select(x => new { x.BuildingID, x.BuildingName, x.AddressLine, x.IsActive, roomCount = x.Rooms.Count })
                .ToListAsync(ct)));

        buildings.MapPost("/", async Task<IResult> (BuildingRequest request, DormitoryDbContext db, CancellationToken ct) =>
        {
            var name = request.BuildingName?.Trim();
            if (string.IsNullOrWhiteSpace(name) || name.Length > 100)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["buildingName"] = ["Bina adı 1–100 karakter olmalıdır."] });
            var building = new Building { BuildingName = name, AddressLine = NullIfBlank(request.AddressLine), IsActive = request.IsActive };
            db.Buildings.Add(building);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/buildings/{building.BuildingID}", new { building.BuildingID });
        }).RequireAuthorization(Policies.AdminOrManager);

        buildings.MapPut("/{id:int}", async Task<IResult> (int id, BuildingRequest request, DormitoryDbContext db, CancellationToken ct) =>
        {
            var building = await db.Buildings.FindAsync([id], ct);
            if (building is null) return Results.NotFound();
            var name = request.BuildingName?.Trim();
            if (string.IsNullOrWhiteSpace(name) || name.Length > 100)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["buildingName"] = ["Bina adı 1–100 karakter olmalıdır."] });
            if (request.AddressLine?.Length > 250)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["addressLine"] = ["Adres en fazla 250 karakter olabilir."] });
            if (building.IsActive && !request.IsActive && await db.RoomAssignments.AnyAsync(x => x.EndDate == null && x.Bed!.Room!.BuildingID == id, ct))
                return Results.Conflict(new { title = "Aktif yatak ataması bulunan bina devre dışı bırakılamaz." });
            building.BuildingName = name;
            building.AddressLine = NullIfBlank(request.AddressLine);
            building.IsActive = request.IsActive;
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        }).RequireAuthorization(Policies.AdminOrManager);

        var rooms = api.MapGroup("/rooms");
        rooms.MapGet("/", async (DormitoryDbContext db, CancellationToken ct) =>
        {
            var rows = await db.Rooms.AsNoTracking().Include(x => x.Building)
                .Include(x => x.Beds).ThenInclude(x => x.Assignments.Where(a => a.EndDate == null)).ThenInclude(x => x.Student)
                .OrderBy(x => x.Building!.BuildingName).ThenBy(x => x.RoomNumber).ToListAsync(ct);
            return Results.Ok(rows.Select(room => new
            {
                room.RoomID, room.BuildingID, buildingName = room.Building?.BuildingName,
                room.RoomNumber, room.FloorNumber, room.RoomType, room.IsActive,
                capacity = room.Beds.Count(x => x.IsActive),
                occupied = room.Beds.Count(x => x.IsActive && x.Assignments.Any()),
                beds = room.Beds.OrderBy(x => x.BedNumber).Select(bed => new
                {
                    bed.BedID, bed.BedNumber, bed.IsActive,
                    student = bed.Assignments.Select(a => new { a.Student!.StudentID, a.Student.StudentNumber, a.Student.FirstName, a.Student.LastName }).FirstOrDefault()
                })
            }));
        });

        rooms.MapPost("/", async Task<IResult> (RoomRequest request, DormitoryDbContext db, CancellationToken ct) =>
        {
            var errors = new Dictionary<string, string[]>();
            AddRequired(errors, "roomNumber", request.RoomNumber, 20);
            AddRequired(errors, "roomType", request.RoomType, 30);
            if (!await db.Buildings.AnyAsync(x => x.BuildingID == request.BuildingID && x.IsActive, ct)) errors["buildingId"] = ["Etkin bina bulunamadı."];
            if (errors.Count > 0) return Results.ValidationProblem(errors);
            var room = new Room { BuildingID = request.BuildingID, RoomNumber = request.RoomNumber!.Trim(), FloorNumber = request.FloorNumber,
                RoomType = request.RoomType!.Trim(), IsActive = request.IsActive };
            db.Rooms.Add(room);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/rooms/{room.RoomID}", new { room.RoomID });
        }).RequireAuthorization(Policies.AdminOrManager);

        rooms.MapPut("/{id:int}", async Task<IResult> (int id, RoomRequest request, DormitoryDbContext db, CancellationToken ct) =>
        {
            var room = await db.Rooms.FindAsync([id], ct);
            if (room is null) return Results.NotFound();
            var errors = new Dictionary<string, string[]>();
            AddRequired(errors, "roomNumber", request.RoomNumber, 20);
            AddRequired(errors, "roomType", request.RoomType, 30);
            if (!await db.Buildings.AnyAsync(x => x.BuildingID == request.BuildingID && x.IsActive, ct)) errors["buildingId"] = ["Etkin bina bulunamadı."];
            if (errors.Count > 0) return Results.ValidationProblem(errors);
            if (room.BuildingID != request.BuildingID && await db.RoomAssignments.AnyAsync(x => x.Bed!.RoomID == id, ct))
                return Results.Conflict(new { title = "Atama geçmişi bulunan oda başka binaya taşınamaz." });
            if (room.IsActive && !request.IsActive && await db.RoomAssignments.AnyAsync(x => x.EndDate == null && x.Bed!.RoomID == id, ct))
                return Results.Conflict(new { title = "Aktif yatak ataması bulunan oda devre dışı bırakılamaz." });
            room.BuildingID = request.BuildingID;
            room.RoomNumber = request.RoomNumber!.Trim();
            room.FloorNumber = request.FloorNumber;
            room.RoomType = request.RoomType!.Trim();
            room.IsActive = request.IsActive;
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        }).RequireAuthorization(Policies.AdminOrManager);

        var beds = api.MapGroup("/beds");
        beds.MapGet("/", async (DormitoryDbContext db, CancellationToken ct) =>
            Results.Ok(await db.Beds.AsNoTracking().Include(x => x.Room).ThenInclude(x => x!.Building)
                .Include(x => x.Assignments.Where(a => a.EndDate == null)).ThenInclude(x => x.Student)
                .OrderBy(x => x.Room!.RoomNumber).ThenBy(x => x.BedNumber)
                .Select(x => new
                {
                    x.BedID, x.RoomID, x.BedNumber, x.IsActive,
                    roomNumber = x.Room!.RoomNumber, buildingName = x.Room.Building!.BuildingName,
                    roomIsActive = x.Room.IsActive, buildingIsActive = x.Room.Building.IsActive,
                    student = x.Assignments.Select(a => new { a.Student!.StudentID, a.Student.StudentNumber, a.Student.FirstName, a.Student.LastName }).FirstOrDefault()
                }).ToListAsync(ct)));

        beds.MapPost("/", async Task<IResult> (BedRequest request, DormitoryDbContext db, CancellationToken ct) =>
        {
            var number = request.BedNumber?.Trim();
            if (string.IsNullOrWhiteSpace(number) || number.Length > 20)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["bedNumber"] = ["Yatak numarası 1–20 karakter olmalıdır."] });
            if (!await db.Rooms.AnyAsync(x => x.RoomID == request.RoomID && x.IsActive && x.Building!.IsActive, ct)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["roomId"] = ["Etkin oda bulunamadı."] });
            var bed = new Bed { RoomID = request.RoomID, BedNumber = number, IsActive = request.IsActive };
            db.Beds.Add(bed);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/beds/{bed.BedID}", new { bed.BedID });
        }).RequireAuthorization(Policies.AdminOrManager);

        beds.MapPut("/{id:int}", async Task<IResult> (int id, BedRequest request, DormitoryDbContext db, CancellationToken ct) =>
        {
            var bed = await db.Beds.FindAsync([id], ct);
            if (bed is null) return Results.NotFound();
            var number = request.BedNumber?.Trim();
            if (string.IsNullOrWhiteSpace(number) || number.Length > 20)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["bedNumber"] = ["Yatak numarası 1–20 karakter olmalıdır."] });
            if (!await db.Rooms.AnyAsync(x => x.RoomID == request.RoomID && x.IsActive && x.Building!.IsActive, ct)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["roomId"] = ["Etkin oda bulunamadı."] });
            if (bed.RoomID != request.RoomID && await db.RoomAssignments.AnyAsync(x => x.BedID == id, ct))
                return Results.Conflict(new { title = "Atama geçmişi bulunan yatak başka odaya taşınamaz." });
            if (bed.IsActive && !request.IsActive && await db.RoomAssignments.AnyAsync(x => x.BedID == id && x.EndDate == null, ct))
                return Results.Conflict(new { title = "Aktif öğrenciye atanmış yatak devre dışı bırakılamaz." });
            bed.RoomID = request.RoomID;
            bed.BedNumber = number;
            bed.IsActive = request.IsActive;
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        }).RequireAuthorization(Policies.AdminOrManager);

        return app;
    }

    private static bool IsStudentStatus(string? status) => status is "Active" or "Inactive" or "Suspended";
    private static string? NullIfBlank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static void AddRequired(IDictionary<string, string[]> errors, string field, string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Trim().Length > maxLength)
            errors[field] = [$"Bu alan 1–{maxLength} karakter olmalıdır."];
    }

    private static void AddOptionalLength(IDictionary<string, string[]> errors, string field, string? value, int maxLength)
    {
        if (value?.Length > maxLength) errors[field] = [$"Bu alan en fazla {maxLength} karakter olabilir."];
    }
}
