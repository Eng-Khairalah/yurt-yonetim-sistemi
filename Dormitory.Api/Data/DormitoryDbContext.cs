using Dormitory.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Dormitory.Api.Data;

public sealed class DormitoryDbContext(DbContextOptions<DormitoryDbContext> options) : DbContext(options)
{
    public DbSet<Building> Buildings => Set<Building>();
    public DbSet<Room> Rooms => Set<Room>();
    public DbSet<Bed> Beds => Set<Bed>();
    public DbSet<Student> Students => Set<Student>();
    public DbSet<RoomAssignment> RoomAssignments => Set<RoomAssignment>();
    public DbSet<FeeCharge> FeeCharges => Set<FeeCharge>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<PaymentAllocation> PaymentAllocations => Set<PaymentAllocation>();
    public DbSet<LeaveRequest> LeaveRequests => Set<LeaveRequest>();
    public DbSet<EntryExitLog> EntryExitLogs => Set<EntryExitLog>();
    public DbSet<Staff> Staff => Set<Staff>();
    public DbSet<StaffJobRole> StaffJobRoles => Set<StaffJobRole>();
    public DbSet<StaffRoleAssignment> StaffRoleAssignments => Set<StaffRoleAssignment>();
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<AppRole> AppRoles => Set<AppRole>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<Departure> Departures => Set<Departure>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        // These tables have enabled audit triggers. EF Core's SQL Server OUTPUT clause
        // is incompatible with those triggers, so use its trigger-compatible save path.
        model.Entity<Building>(e =>
        {
            e.ToTable("Buildings", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.BuildingID);
            e.Property(x => x.BuildingName).HasMaxLength(100).IsRequired();
            e.Property(x => x.AddressLine).HasMaxLength(250);
            e.HasIndex(x => x.BuildingName).IsUnique();
            e.HasMany(x => x.Rooms).WithOne(x => x.Building).HasForeignKey(x => x.BuildingID).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<Room>(e =>
        {
            e.ToTable("Rooms", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.RoomID);
            e.Property(x => x.RoomNumber).HasMaxLength(20).IsRequired();
            e.Property(x => x.RoomType).HasMaxLength(30).IsRequired();
            e.HasIndex(x => new { x.BuildingID, x.RoomNumber }).IsUnique();
            e.HasIndex(x => x.BuildingID);
            e.HasMany(x => x.Beds).WithOne(x => x.Room).HasForeignKey(x => x.RoomID).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<Bed>(e =>
        {
            e.ToTable("Beds", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.BedID);
            e.Property(x => x.BedNumber).HasMaxLength(20).IsRequired();
            e.HasIndex(x => new { x.RoomID, x.BedNumber }).IsUnique();
            e.HasIndex(x => x.RoomID);
            e.HasMany(x => x.Assignments).WithOne(x => x.Bed).HasForeignKey(x => x.BedID).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<Student>(e =>
        {
            e.ToTable("Students", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.StudentID);
            e.Property(x => x.StudentNumber).HasMaxLength(30).IsRequired();
            e.Property(x => x.FirstName).HasMaxLength(100).IsRequired();
            e.Property(x => x.LastName).HasMaxLength(100).IsRequired();
            e.Property(x => x.DateOfBirth).HasColumnType("date");
            e.Property(x => x.Nationality).HasMaxLength(80);
            e.Property(x => x.AdmissionDate).HasColumnType("date");
            e.Property(x => x.StudentStatus).HasMaxLength(20).HasDefaultValue("Active");
            e.Property(x => x.Email).HasMaxLength(254);
            e.Property(x => x.PhoneNumber).HasMaxLength(30);
            e.Property(x => x.CreatedAt).HasPrecision(0).HasDefaultValueSql("SYSUTCDATETIME()");
            e.HasIndex(x => x.StudentNumber).IsUnique();
            e.HasMany(x => x.Assignments).WithOne(x => x.Student).HasForeignKey(x => x.StudentID).OnDelete(DeleteBehavior.Restrict);
            e.HasMany(x => x.Charges).WithOne(x => x.Student).HasForeignKey(x => x.StudentID).OnDelete(DeleteBehavior.Restrict);
            e.HasMany(x => x.Payments).WithOne(x => x.Student).HasForeignKey(x => x.StudentID).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<RoomAssignment>(e =>
        {
            e.ToTable("RoomAssignments", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.RoomAssignmentID);
            e.Property(x => x.StartDate).HasColumnType("date");
            e.Property(x => x.EndDate).HasColumnType("date");
            e.Property(x => x.AssignmentNotes).HasMaxLength(500);
            e.HasIndex(x => x.StudentID).IsUnique().HasFilter("[EndDate] IS NULL");
            e.HasIndex(x => x.BedID).IsUnique().HasFilter("[EndDate] IS NULL");
            e.HasIndex(x => new { x.StudentID, x.StartDate, x.EndDate });
            e.HasIndex(x => new { x.BedID, x.StartDate, x.EndDate });
        });

        model.Entity<FeeCharge>(e =>
        {
            e.ToTable("FeeCharges", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.FeeChargeID);
            e.Property(x => x.ChargeType).HasMaxLength(40).IsRequired();
            e.Property(x => x.Description).HasMaxLength(250);
            e.Property(x => x.Amount).HasPrecision(12, 2);
            e.Property(x => x.IssuedAt).HasColumnType("date");
            e.Property(x => x.DueDate).HasColumnType("date");
            e.Property(x => x.ChargeStatus).HasMaxLength(20).HasDefaultValue("Open");
            e.HasAlternateKey(x => new { x.FeeChargeID, x.StudentID });
            e.HasIndex(x => new { x.StudentID, x.IssuedAt });
        });

        model.Entity<Payment>(e =>
        {
            e.ToTable("Payments", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.PaymentID);
            e.Property(x => x.Amount).HasPrecision(12, 2);
            e.Property(x => x.PaymentDate).HasPrecision(0).HasDefaultValueSql("SYSUTCDATETIME()");
            e.Property(x => x.PaymentMethod).HasMaxLength(30).IsRequired();
            e.Property(x => x.ReferenceNumber).HasMaxLength(100);
            e.Property(x => x.PaymentStatus).HasMaxLength(20).HasDefaultValue("Recorded");
            e.HasAlternateKey(x => new { x.PaymentID, x.StudentID });
            e.HasIndex(x => new { x.StudentID, x.PaymentDate });
        });

        model.Entity<PaymentAllocation>(e =>
        {
            e.ToTable("PaymentAllocations", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.PaymentAllocationID);
            e.Property(x => x.AllocatedAmount).HasPrecision(12, 2);
            e.Property(x => x.AllocatedAt).HasPrecision(0).HasDefaultValueSql("SYSUTCDATETIME()");
            e.HasIndex(x => new { x.PaymentID, x.FeeChargeID }).IsUnique();
            e.HasIndex(x => x.FeeChargeID);
            e.HasIndex(x => x.PaymentID);
            e.HasOne(x => x.Payment).WithMany(x => x.Allocations)
                .HasForeignKey(x => new { x.PaymentID, x.StudentID })
                .HasPrincipalKey(x => new { x.PaymentID, x.StudentID }).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.FeeCharge).WithMany(x => x.Allocations)
                .HasForeignKey(x => new { x.FeeChargeID, x.StudentID })
                .HasPrincipalKey(x => new { x.FeeChargeID, x.StudentID }).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<LeaveRequest>(e =>
        {
            e.ToTable("LeaveRequests", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.LeaveRequestID);
            e.Property(x => x.StartDate).HasPrecision(0);
            e.Property(x => x.EndDate).HasPrecision(0);
            e.Property(x => x.Reason).HasMaxLength(500);
            e.Property(x => x.RequestStatus).HasMaxLength(20).HasDefaultValue("Pending");
            e.Property(x => x.RequestedAt).HasPrecision(0).HasDefaultValueSql("SYSUTCDATETIME()");
            e.Property(x => x.ReviewedAt).HasPrecision(0);
            e.Property(x => x.ReviewNotes).HasMaxLength(500);
            e.HasIndex(x => new { x.StudentID, x.StartDate });
            e.HasOne(x => x.Student).WithMany().HasForeignKey(x => x.StudentID).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<EntryExitLog>(e =>
        {
            e.ToTable("EntryExitLogs", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.EntryExitLogID);
            e.Property(x => x.EventType).HasMaxLength(10).IsRequired();
            e.Property(x => x.EventDateTime).HasPrecision(0);
            e.Property(x => x.Notes).HasMaxLength(250);
            e.HasIndex(x => new { x.StudentID, x.EventDateTime });
            e.HasOne(x => x.Student).WithMany().HasForeignKey(x => x.StudentID).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<Staff>(e =>
        {
            e.ToTable("Staff", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.StaffID);
            e.Property(x => x.FirstName).HasMaxLength(100).IsRequired();
            e.Property(x => x.LastName).HasMaxLength(100).IsRequired();
            e.Property(x => x.Email).HasMaxLength(254);
            e.Property(x => x.PhoneNumber).HasMaxLength(30);
        });

        model.Entity<StaffJobRole>(e =>
        {
            e.ToTable("StaffJobRoles", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.JobRoleID);
            e.Property(x => x.RoleName).HasMaxLength(50).IsRequired();
            e.HasIndex(x => x.RoleName).IsUnique();
        });

        model.Entity<StaffRoleAssignment>(e =>
        {
            e.ToTable("StaffRoleAssignments", table => table.UseSqlOutputClause(false));
            e.HasKey(x => new { x.StaffID, x.JobRoleID, x.AssignedAt });
            e.Property(x => x.AssignedAt).HasPrecision(0).HasDefaultValueSql("SYSUTCDATETIME()");
            e.Property(x => x.EndedAt).HasPrecision(0);
            e.HasIndex(x => new { x.StaffID, x.JobRoleID }).IsUnique().HasFilter("[EndedAt] IS NULL");
            e.HasIndex(x => x.JobRoleID);
        });

        model.Entity<AppUser>(e =>
        {
            e.ToTable("Users", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.UserID);
            e.Property(x => x.UserName).HasMaxLength(100).IsRequired();
            e.Property(x => x.PasswordHash).HasMaxLength(500).IsRequired();
            e.Property(x => x.CreatedAt).HasPrecision(0).HasDefaultValueSql("SYSUTCDATETIME()");
            e.Property(x => x.LastLoginAt).HasPrecision(0);
            e.HasIndex(x => x.UserName).IsUnique();
            e.HasIndex(x => x.StaffID).IsUnique().HasFilter("[StaffID] IS NOT NULL");
        });

        model.Entity<AppRole>(e =>
        {
            e.ToTable("AppRoles", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.AppRoleID);
            e.Property(x => x.RoleName).HasMaxLength(40).IsRequired();
            e.HasIndex(x => x.RoleName).IsUnique();
        });

        model.Entity<UserRole>(e =>
        {
            e.ToTable("UserRoles", table => table.UseSqlOutputClause(false));
            e.HasKey(x => new { x.UserID, x.AppRoleID, x.AssignedAt });
            e.Property(x => x.AssignedAt).HasPrecision(0).HasDefaultValueSql("SYSUTCDATETIME()");
            e.Property(x => x.EndedAt).HasPrecision(0);
            e.HasIndex(x => new { x.UserID, x.AppRoleID }).IsUnique().HasFilter("[EndedAt] IS NULL");
            e.HasIndex(x => x.AppRoleID);
            e.HasOne(x => x.User).WithMany(x => x.UserRoles).HasForeignKey(x => x.UserID).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Role).WithMany(x => x.UserRoles).HasForeignKey(x => x.AppRoleID).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<Departure>(e =>
        {
            e.ToTable("Departures", table => table.UseSqlOutputClause(false));
            e.HasKey(x => x.DepartureID);
            e.Property(x => x.DepartureDate).HasColumnType("date");
            e.Property(x => x.Reason).HasMaxLength(250);
            e.Property(x => x.ProcessedAt).HasPrecision(0).HasDefaultValueSql("SYSUTCDATETIME()");
            e.Property(x => x.Notes).HasMaxLength(500);
            e.HasIndex(x => x.StudentID).IsUnique();
            e.HasOne(x => x.Student).WithMany().HasForeignKey(x => x.StudentID).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<AuditLog>(e =>
        {
            e.ToTable("AuditLogs");
            e.HasKey(x => x.AuditLogID);
            e.Property(x => x.TableName).HasMaxLength(128).IsRequired();
            e.Property(x => x.RecordID).HasMaxLength(100).IsRequired();
            e.Property(x => x.OperationType).HasMaxLength(10).IsRequired();
            e.Property(x => x.ChangedAt).HasPrecision(0).HasDefaultValueSql("SYSUTCDATETIME()");
            e.HasIndex(x => new { x.TableName, x.RecordID, x.ChangedAt });
        });
    }
}
