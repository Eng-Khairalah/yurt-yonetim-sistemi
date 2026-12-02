namespace Dormitory.Api.Contracts;

public sealed record LoginRequest(string? UserName, string? Password);
public sealed record ChangePasswordRequest(string? CurrentPassword, string? NewPassword);
public sealed record BootstrapRequest(string? BootstrapSecret, string? UserName, string? Password);
public sealed record StudentRequest(string? StudentNumber, string? FirstName, string? LastName,
    DateOnly? DateOfBirth, string? Nationality, DateOnly AdmissionDate, string? Email, string? PhoneNumber,
    string? StudentStatus = "Active");
public sealed record BuildingRequest(string? BuildingName, string? AddressLine, bool IsActive = true);
public sealed record RoomRequest(int BuildingID, string? RoomNumber, short? FloorNumber, string? RoomType, bool IsActive = true);
public sealed record BedRequest(int RoomID, string? BedNumber, bool IsActive = true);
public sealed record AssignmentRequest(int StudentID, int BedID, DateOnly StartDate, string? AssignmentNotes);
public sealed record DepartureRequest(int StudentID, DateOnly DepartureDate, string? Reason, string? Notes);
public sealed record FeeChargeRequest(int StudentID, string? ChargeType, string? Description, decimal Amount,
    DateOnly IssuedAt, DateOnly? DueDate);
public sealed record PaymentRequest(int StudentID, decimal Amount, string? PaymentMethod, string? ReferenceNumber);
public sealed record AllocationRequest(int PaymentID, int FeeChargeID, decimal AllocatedAmount);
public sealed record LeaveRequestCreate(int StudentID, DateTime StartDate, DateTime EndDate, string? Reason);
public sealed record LeaveReviewRequest(string? RequestStatus, string? ReviewNotes);
public sealed record EntryExitRequest(int StudentID, string? EventType, DateTime? EventDateTime, string? Notes);
public sealed record StaffRequest(string? FirstName, string? LastName, string? Email, string? PhoneNumber, bool IsActive = true);
public sealed record UserCreateRequest(int? StaffID, string? UserName, string? Password, IReadOnlyList<string>? Roles);
public sealed record UserRoleRequest(IReadOnlyList<string>? Roles);

public sealed record PageResult<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);
