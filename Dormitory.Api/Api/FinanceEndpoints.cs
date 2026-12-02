using System.Data;
using Dormitory.Api.Contracts;
using Dormitory.Api.Data;
using Dormitory.Api.Models;
using Dormitory.Api.Security;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Dormitory.Api.Api;

public static class FinanceEndpoints
{
    public static IEndpointRouteBuilder MapFinanceEndpoints(this IEndpointRouteBuilder app)
    {
        var finance = app.MapGroup("/api/finance").RequireAuthorization(Policies.Finance);

        finance.MapGet("/summary", async (DormitoryDbContext db, CancellationToken ct) =>
        {
            var charges = await db.FeeCharges.AsNoTracking().Where(x => x.ChargeStatus == "Open")
                .Select(x => new { x.Amount, Allocated = x.Allocations.Sum(a => (decimal?)a.AllocatedAmount) ?? 0m })
                .ToListAsync(ct);
            var collected = await db.Payments.AsNoTracking().Where(x => x.PaymentStatus == "Recorded")
                .SumAsync(x => (decimal?)x.Amount, ct) ?? 0m;
            var allocated = await db.PaymentAllocations.AsNoTracking().SumAsync(x => (decimal?)x.AllocatedAmount, ct) ?? 0m;
            return Results.Ok(new
            {
                openCharges = charges.Count,
                totalBilled = charges.Sum(x => x.Amount),
                outstanding = charges.Sum(x => Math.Max(0m, x.Amount - x.Allocated)),
                collected,
                unallocatedPayments = Math.Max(0m, collected - allocated)
            });
        });

        finance.MapGet("/charges", async (string? search, string? status, int page, int pageSize, int? studentId,
            DormitoryDbContext db, CancellationToken ct) =>
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize <= 0 ? 25 : pageSize, 1, 100);
            var query = db.FeeCharges.AsNoTracking().Include(x => x.Student).AsQueryable();
            if (studentId.HasValue) query = query.Where(x => x.StudentID == studentId.Value);
            if (!string.IsNullOrWhiteSpace(status)) query = query.Where(x => x.ChargeStatus == status);
            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim();
                query = query.Where(x => x.Student!.StudentNumber.Contains(term)
                    || x.Student.FirstName.Contains(term) || x.Student.LastName.Contains(term)
                    || x.ChargeType.Contains(term));
            }
            var total = await query.CountAsync(ct);
            var rows = await query.OrderByDescending(x => x.IssuedAt).ThenByDescending(x => x.FeeChargeID)
                .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
            var ids = rows.Select(x => x.FeeChargeID).ToArray();
            var allocationTotals = await db.PaymentAllocations.AsNoTracking().Where(x => ids.Contains(x.FeeChargeID))
                .GroupBy(x => x.FeeChargeID).Select(x => new { FeeChargeID = x.Key, Amount = x.Sum(a => a.AllocatedAmount) })
                .ToDictionaryAsync(x => x.FeeChargeID, x => x.Amount, ct);
            return Results.Ok(new
            {
                items = rows.Select(x => new
                {
                    x.FeeChargeID, x.StudentID, studentNumber = x.Student?.StudentNumber,
                    studentName = $"{x.Student?.FirstName} {x.Student?.LastName}",
                    x.ChargeType, x.Description, x.Amount, x.IssuedAt, x.DueDate, x.ChargeStatus,
                    allocated = allocationTotals.GetValueOrDefault(x.FeeChargeID),
                    balance = Math.Max(0m, x.Amount - allocationTotals.GetValueOrDefault(x.FeeChargeID))
                }), total, page, pageSize
            });
        });

        finance.MapPost("/charges", async Task<IResult> (FeeChargeRequest request, DormitoryDbContext db,
            HttpContext http, CancellationToken ct) =>
        {
            var errors = new Dictionary<string, string[]>();
            if (request.StudentID <= 0 || !await db.Students.AnyAsync(x => x.StudentID == request.StudentID, ct))
                errors["studentId"] = ["Öğrenci bulunamadı."];
            if (string.IsNullOrWhiteSpace(request.ChargeType) || request.ChargeType.Trim().Length > 40)
                errors["chargeType"] = ["Ücret türü 1–40 karakter olmalıdır."];
            if (request.Amount <= 0 || request.Amount > 9_999_999_999.99m)
                errors["amount"] = ["Tutar sıfırdan büyük ve geçerli aralıkta olmalıdır."];
            if (request.IssuedAt == default) errors["issuedAt"] = ["Düzenleme tarihi gereklidir."];
            if (request.DueDate.HasValue && request.DueDate < request.IssuedAt)
                errors["dueDate"] = ["Son ödeme tarihi düzenleme tarihinden önce olamaz."];
            if (request.Description?.Length > 250) errors["description"] = ["Açıklama en fazla 250 karakter olabilir."];
            if (errors.Count > 0) return Results.ValidationProblem(errors);

            var charge = new FeeCharge
            {
                StudentID = request.StudentID, ChargeType = request.ChargeType!.Trim(),
                Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
                Amount = decimal.Round(request.Amount, 2), IssuedAt = request.IssuedAt, DueDate = request.DueDate,
                ChargeStatus = "Open", CreatedByUserID = http.User.UserId()
            };
            db.FeeCharges.Add(charge);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/finance/charges/{charge.FeeChargeID}", new { charge.FeeChargeID });
        });

        finance.MapPut("/charges/{id:int}/cancel", async Task<IResult> (int id, DormitoryDbContext db,
            HttpContext http, CancellationToken ct) =>
        {
            var parameters = new[]
            {
                new SqlParameter("@FeeChargeID", SqlDbType.Int) { Value = id },
                new SqlParameter("@ChangedByUserID", SqlDbType.Int) { Value = http.User.UserId() }
            };
            await ProcedureRunner.ExecuteAsync(db, "dbo.CancelFeeCharge", parameters, ct);
            return Results.NoContent();
        });

        finance.MapGet("/payments", async (string? search, int page, int pageSize, int? studentId,
            DormitoryDbContext db, CancellationToken ct) =>
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize <= 0 ? 25 : pageSize, 1, 100);
            var query = db.Payments.AsNoTracking().Include(x => x.Student).AsQueryable();
            if (studentId.HasValue) query = query.Where(x => x.StudentID == studentId.Value);
            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim();
                query = query.Where(x => x.Student!.StudentNumber.Contains(term)
                    || x.Student.FirstName.Contains(term) || x.Student.LastName.Contains(term)
                    || (x.ReferenceNumber != null && x.ReferenceNumber.Contains(term)));
            }
            var total = await query.CountAsync(ct);
            var rows = await query.OrderByDescending(x => x.PaymentDate).ThenByDescending(x => x.PaymentID)
                .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
            var ids = rows.Select(x => x.PaymentID).ToArray();
            var allocationTotals = await db.PaymentAllocations.AsNoTracking().Where(x => ids.Contains(x.PaymentID))
                .GroupBy(x => x.PaymentID).Select(x => new { PaymentID = x.Key, Amount = x.Sum(a => a.AllocatedAmount) })
                .ToDictionaryAsync(x => x.PaymentID, x => x.Amount, ct);
            return Results.Ok(new
            {
                items = rows.Select(x => new
                {
                    x.PaymentID, x.StudentID, studentNumber = x.Student?.StudentNumber,
                    studentName = $"{x.Student?.FirstName} {x.Student?.LastName}",
                    x.Amount, x.PaymentDate, x.PaymentMethod, x.ReferenceNumber, x.PaymentStatus,
                    allocated = allocationTotals.GetValueOrDefault(x.PaymentID),
                    remaining = Math.Max(0m, x.Amount - allocationTotals.GetValueOrDefault(x.PaymentID))
                }), total, page, pageSize
            });
        });

        finance.MapPost("/payments", async Task<IResult> (PaymentRequest request, DormitoryDbContext db,
            HttpContext http, CancellationToken ct) =>
        {
            var errors = new Dictionary<string, string[]>();
            if (request.StudentID <= 0 || !await db.Students.AnyAsync(x => x.StudentID == request.StudentID, ct))
                errors["studentId"] = ["Öğrenci bulunamadı."];
            if (request.Amount <= 0 || request.Amount > 9_999_999_999.99m)
                errors["amount"] = ["Ödeme tutarı sıfırdan büyük ve geçerli aralıkta olmalıdır."];
            if (string.IsNullOrWhiteSpace(request.PaymentMethod) || request.PaymentMethod.Trim().Length > 30)
                errors["paymentMethod"] = ["Ödeme yöntemi 1–30 karakter olmalıdır."];
            if (request.ReferenceNumber?.Length > 100) errors["referenceNumber"] = ["Referans numarası en fazla 100 karakter olabilir."];
            if (errors.Count > 0) return Results.ValidationProblem(errors);

            var payment = new Payment
            {
                StudentID = request.StudentID, Amount = decimal.Round(request.Amount, 2), PaymentDate = DateTime.UtcNow,
                PaymentMethod = request.PaymentMethod!.Trim(), ReferenceNumber = string.IsNullOrWhiteSpace(request.ReferenceNumber) ? null : request.ReferenceNumber.Trim(),
                RecordedByUserID = http.User.UserId(), PaymentStatus = "Recorded"
            };
            db.Payments.Add(payment);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/finance/payments/{payment.PaymentID}", new { payment.PaymentID });
        });

        finance.MapPut("/payments/{id:int}/void", async Task<IResult> (int id, DormitoryDbContext db,
            HttpContext http, CancellationToken ct) =>
        {
            var parameters = new[]
            {
                new SqlParameter("@PaymentID", SqlDbType.Int) { Value = id },
                new SqlParameter("@ChangedByUserID", SqlDbType.Int) { Value = http.User.UserId() }
            };
            await ProcedureRunner.ExecuteAsync(db, "dbo.VoidPayment", parameters, ct);
            return Results.NoContent();
        });

        finance.MapPost("/payments/{id:int}/allocations", async Task<IResult> (int id, AllocationRequest request,
            DormitoryDbContext db, HttpContext http, CancellationToken ct) =>
        {
            if (request.PaymentID != id || request.FeeChargeID <= 0 || request.AllocatedAmount <= 0)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["allocation"] = ["Ödeme, ücret ve pozitif tahsis tutarı gereklidir."] });
            var parameters = new[]
            {
                new SqlParameter("@PaymentID", SqlDbType.Int) { Value = id },
                new SqlParameter("@FeeChargeID", SqlDbType.Int) { Value = request.FeeChargeID },
                new SqlParameter("@AllocatedAmount", SqlDbType.Decimal) { Precision = 12, Scale = 2, Value = decimal.Round(request.AllocatedAmount, 2) },
                new SqlParameter("@AllocatedByUserID", SqlDbType.Int) { Value = http.User.UserId() }
            };
            await ProcedureRunner.ExecuteAsync(db, "dbo.AllocatePaymentToCharge", parameters, ct);
            return Results.Ok(new { message = "Ödeme tahsis edildi." });
        });

        return app;
    }
}
