namespace Dormitory.Api.Models;

public sealed class Building
{
    public int BuildingID { get; set; }
    public string BuildingName { get; set; } = "";
    public string? AddressLine { get; set; }
    public bool IsActive { get; set; } = true;
    public List<Room> Rooms { get; set; } = [];
}

public sealed class Room
{
    public int RoomID { get; set; }
    public int BuildingID { get; set; }
    public string RoomNumber { get; set; } = "";
    public short? FloorNumber { get; set; }
    public string RoomType { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public Building? Building { get; set; }
    public List<Bed> Beds { get; set; } = [];
}

public sealed class Bed
{
    public int BedID { get; set; }
    public int RoomID { get; set; }
    public string BedNumber { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public Room? Room { get; set; }
    public List<RoomAssignment> Assignments { get; set; } = [];
}

public sealed class Student
{
    public int StudentID { get; set; }
    public string StudentNumber { get; set; } = "";
    public string FirstName { get; set; } = "";
    public string LastName { get; set; } = "";
    public DateOnly? DateOfBirth { get; set; }
    public string? Nationality { get; set; }
    public DateOnly AdmissionDate { get; set; }
    public string StudentStatus { get; set; } = "Active";
    public string? Email { get; set; }
    public string? PhoneNumber { get; set; }
    public DateTime CreatedAt { get; set; }
    public List<RoomAssignment> Assignments { get; set; } = [];
    public List<FeeCharge> Charges { get; set; } = [];
    public List<Payment> Payments { get; set; } = [];
}

public sealed class RoomAssignment
{
    public int RoomAssignmentID { get; set; }
    public int StudentID { get; set; }
    public int BedID { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public int? AssignedByUserID { get; set; }
    public string? AssignmentNotes { get; set; }
    public Student? Student { get; set; }
    public Bed? Bed { get; set; }
}

public sealed class FeeCharge
{
    public int FeeChargeID { get; set; }
    public int StudentID { get; set; }
    public string ChargeType { get; set; } = "";
    public string? Description { get; set; }
    public decimal Amount { get; set; }
    public DateOnly IssuedAt { get; set; }
    public DateOnly? DueDate { get; set; }
    public string ChargeStatus { get; set; } = "Open";
    public int? CreatedByUserID { get; set; }
    public Student? Student { get; set; }
    public List<PaymentAllocation> Allocations { get; set; } = [];
}

public sealed class Payment
{
    public int PaymentID { get; set; }
    public int StudentID { get; set; }
    public decimal Amount { get; set; }
    public DateTime PaymentDate { get; set; }
    public string PaymentMethod { get; set; } = "";
    public string? ReferenceNumber { get; set; }
    public int? RecordedByUserID { get; set; }
    public string PaymentStatus { get; set; } = "Recorded";
    public Student? Student { get; set; }
    public List<PaymentAllocation> Allocations { get; set; } = [];
}

public sealed class PaymentAllocation
{
    public int PaymentAllocationID { get; set; }
    public int PaymentID { get; set; }
    public int FeeChargeID { get; set; }
    public int StudentID { get; set; }
    public decimal AllocatedAmount { get; set; }
    public DateTime AllocatedAt { get; set; }
    public int? AllocatedByUserID { get; set; }
    public Payment? Payment { get; set; }
    public FeeCharge? FeeCharge { get; set; }
}

public sealed class LeaveRequest
{
    public int LeaveRequestID { get; set; }
    public int StudentID { get; set; }
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public string? Reason { get; set; }
    public string RequestStatus { get; set; } = "Pending";
    public DateTime RequestedAt { get; set; }
    public int? ReviewedByUserID { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public string? ReviewNotes { get; set; }
    public Student? Student { get; set; }
}

public sealed class EntryExitLog
{
    public int EntryExitLogID { get; set; }
    public int StudentID { get; set; }
    public string EventType { get; set; } = "";
    public DateTime EventDateTime { get; set; }
    public int? RecordedByUserID { get; set; }
    public string? Notes { get; set; }
    public Student? Student { get; set; }
}

public sealed class Staff
{
    public int StaffID { get; set; }
    public string FirstName { get; set; } = "";
    public string LastName { get; set; } = "";
    public string? Email { get; set; }
    public string? PhoneNumber { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class StaffJobRole
{
    public int JobRoleID { get; set; }
    public string RoleName { get; set; } = "";
}

public sealed class StaffRoleAssignment
{
    public int StaffID { get; set; }
    public int JobRoleID { get; set; }
    public DateTime AssignedAt { get; set; }
    public DateTime? EndedAt { get; set; }
}

public sealed class AppUser
{
    public int UserID { get; set; }
    public int? StaffID { get; set; }
    public string UserName { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; }
    public DateTime? LastLoginAt { get; set; }
    public List<UserRole> UserRoles { get; set; } = [];
}

public sealed class AppRole
{
    public int AppRoleID { get; set; }
    public string RoleName { get; set; } = "";
    public List<UserRole> UserRoles { get; set; } = [];
}

public sealed class UserRole
{
    public int UserID { get; set; }
    public int AppRoleID { get; set; }
    public DateTime AssignedAt { get; set; }
    public DateTime? EndedAt { get; set; }
    public AppUser? User { get; set; }
    public AppRole? Role { get; set; }
}

public sealed class Departure
{
    public int DepartureID { get; set; }
    public int StudentID { get; set; }
    public DateOnly DepartureDate { get; set; }
    public string? Reason { get; set; }
    public int? ProcessedByUserID { get; set; }
    public DateTime ProcessedAt { get; set; }
    public string? Notes { get; set; }
    public Student? Student { get; set; }
}

public sealed class AuditLog
{
    public long AuditLogID { get; set; }
    public string TableName { get; set; } = "";
    public string RecordID { get; set; } = "";
    public string OperationType { get; set; } = "";
    public string? OldValues { get; set; }
    public string? NewValues { get; set; }
    public DateTime ChangedAt { get; set; }
    public int? ChangedBy { get; set; }
}
