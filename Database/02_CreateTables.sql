/*
  Phase 2 - Table creation
  Run after 01_CreateDatabase.sql.
  Foreign keys, CHECK constraints and indexes are created in later scripts.
*/
USE YurtYonetimDB;
GO

CREATE TABLE dbo.Buildings
(
    BuildingID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Buildings PRIMARY KEY,
    BuildingName nvarchar(100) NOT NULL,
    AddressLine nvarchar(250) NULL,
    IsActive bit NOT NULL CONSTRAINT DF_Buildings_IsActive DEFAULT (1),
    CONSTRAINT UQ_Buildings_BuildingName UNIQUE (BuildingName)
);
GO

CREATE TABLE dbo.Rooms
(
    RoomID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Rooms PRIMARY KEY,
    BuildingID int NOT NULL,
    RoomNumber nvarchar(20) NOT NULL,
    FloorNumber smallint NULL,
    RoomType nvarchar(30) NOT NULL,
    IsActive bit NOT NULL CONSTRAINT DF_Rooms_IsActive DEFAULT (1),
    CONSTRAINT UQ_Rooms_Building_RoomNumber UNIQUE (BuildingID, RoomNumber)
);
GO

CREATE TABLE dbo.Beds
(
    BedID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Beds PRIMARY KEY,
    RoomID int NOT NULL,
    BedNumber nvarchar(20) NOT NULL,
    IsActive bit NOT NULL CONSTRAINT DF_Beds_IsActive DEFAULT (1),
    CONSTRAINT UQ_Beds_Room_BedNumber UNIQUE (RoomID, BedNumber)
);
GO

CREATE TABLE dbo.Students
(
    StudentID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Students PRIMARY KEY,
    StudentNumber nvarchar(30) NOT NULL,
    FirstName nvarchar(100) NOT NULL,
    LastName nvarchar(100) NOT NULL,
    DateOfBirth date NULL,
    Nationality nvarchar(80) NULL,
    AdmissionDate date NOT NULL,
    StudentStatus nvarchar(20) NOT NULL CONSTRAINT DF_Students_StudentStatus DEFAULT (N'Active'),
    Email nvarchar(254) NULL,
    PhoneNumber nvarchar(30) NULL,
    CreatedAt datetime2(0) NOT NULL CONSTRAINT DF_Students_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT UQ_Students_StudentNumber UNIQUE (StudentNumber)
);
GO

CREATE TABLE dbo.Staff
(
    StaffID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Staff PRIMARY KEY,
    FirstName nvarchar(100) NOT NULL,
    LastName nvarchar(100) NOT NULL,
    Email nvarchar(254) NULL,
    PhoneNumber nvarchar(30) NULL,
    IsActive bit NOT NULL CONSTRAINT DF_Staff_IsActive DEFAULT (1)
);
GO

CREATE TABLE dbo.StaffJobRoles
(
    JobRoleID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_StaffJobRoles PRIMARY KEY,
    RoleName nvarchar(50) NOT NULL CONSTRAINT UQ_StaffJobRoles_RoleName UNIQUE
);
GO

CREATE TABLE dbo.StaffRoleAssignments
(
    StaffID int NOT NULL,
    JobRoleID int NOT NULL,
    AssignedAt datetime2(0) NOT NULL CONSTRAINT DF_StaffRoleAssignments_AssignedAt DEFAULT (SYSUTCDATETIME()),
    EndedAt datetime2(0) NULL,
    CONSTRAINT PK_StaffRoleAssignments PRIMARY KEY (StaffID, JobRoleID, AssignedAt)
);
GO

CREATE TABLE dbo.Users
(
    UserID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Users PRIMARY KEY,
    StaffID int NULL,
    UserName nvarchar(100) NOT NULL,
    PasswordHash nvarchar(500) NOT NULL,
    IsActive bit NOT NULL CONSTRAINT DF_Users_IsActive DEFAULT (1),
    CreatedAt datetime2(0) NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT (SYSUTCDATETIME()),
    LastLoginAt datetime2(0) NULL,
    CONSTRAINT UQ_Users_UserName UNIQUE (UserName)
);
GO

CREATE TABLE dbo.AppRoles
(
    AppRoleID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppRoles PRIMARY KEY,
    RoleName nvarchar(40) NOT NULL CONSTRAINT UQ_AppRoles_RoleName UNIQUE
);
GO

CREATE TABLE dbo.UserRoles
(
    UserID int NOT NULL,
    AppRoleID int NOT NULL,
    AssignedAt datetime2(0) NOT NULL CONSTRAINT DF_UserRoles_AssignedAt DEFAULT (SYSUTCDATETIME()),
    EndedAt datetime2(0) NULL,
    CONSTRAINT PK_UserRoles PRIMARY KEY (UserID, AppRoleID, AssignedAt)
);
GO

CREATE TABLE dbo.RoomAssignments
(
    RoomAssignmentID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_RoomAssignments PRIMARY KEY,
    StudentID int NOT NULL,
    BedID int NOT NULL,
    StartDate date NOT NULL,
    EndDate date NULL,
    AssignedByUserID int NULL,
    AssignmentNotes nvarchar(500) NULL,
    CONSTRAINT CK_RoomAssignments_DateRange CHECK (EndDate IS NULL OR EndDate >= StartDate)
);
GO

CREATE TABLE dbo.FeeCharges
(
    FeeChargeID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_FeeCharges PRIMARY KEY,
    StudentID int NOT NULL,
    ChargeType nvarchar(40) NOT NULL,
    Description nvarchar(250) NULL,
    Amount decimal(12,2) NOT NULL,
    IssuedAt date NOT NULL,
    DueDate date NULL,
    ChargeStatus nvarchar(20) NOT NULL CONSTRAINT DF_FeeCharges_ChargeStatus DEFAULT (N'Open'),
    CreatedByUserID int NULL,
    CONSTRAINT UQ_FeeCharges_FeeCharge_Student UNIQUE (FeeChargeID, StudentID)
);
GO

CREATE TABLE dbo.Payments
(
    PaymentID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Payments PRIMARY KEY,
    StudentID int NOT NULL,
    Amount decimal(12,2) NOT NULL,
    PaymentDate datetime2(0) NOT NULL CONSTRAINT DF_Payments_PaymentDate DEFAULT (SYSUTCDATETIME()),
    PaymentMethod nvarchar(30) NOT NULL,
    ReferenceNumber nvarchar(100) NULL,
    RecordedByUserID int NULL,
    PaymentStatus nvarchar(20) NOT NULL CONSTRAINT DF_Payments_PaymentStatus DEFAULT (N'Recorded'),
    CONSTRAINT UQ_Payments_Payment_Student UNIQUE (PaymentID, StudentID)
);
GO

CREATE TABLE dbo.PaymentAllocations
(
    PaymentAllocationID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_PaymentAllocations PRIMARY KEY,
    PaymentID int NOT NULL,
    FeeChargeID int NOT NULL,
    StudentID int NOT NULL,
    AllocatedAmount decimal(12,2) NOT NULL,
    AllocatedAt datetime2(0) NOT NULL CONSTRAINT DF_PaymentAllocations_AllocatedAt DEFAULT (SYSUTCDATETIME()),
    AllocatedByUserID int NULL,
    CONSTRAINT UQ_PaymentAllocations_Payment_Charge UNIQUE (PaymentID, FeeChargeID)
);
GO

CREATE TABLE dbo.LeaveRequests
(
    LeaveRequestID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_LeaveRequests PRIMARY KEY,
    StudentID int NOT NULL,
    StartDate datetime2(0) NOT NULL,
    EndDate datetime2(0) NOT NULL,
    Reason nvarchar(500) NULL,
    RequestStatus nvarchar(20) NOT NULL CONSTRAINT DF_LeaveRequests_RequestStatus DEFAULT (N'Pending'),
    RequestedAt datetime2(0) NOT NULL CONSTRAINT DF_LeaveRequests_RequestedAt DEFAULT (SYSUTCDATETIME()),
    ReviewedByUserID int NULL,
    ReviewedAt datetime2(0) NULL,
    ReviewNotes nvarchar(500) NULL
);
GO

CREATE TABLE dbo.EntryExitLogs
(
    EntryExitLogID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_EntryExitLogs PRIMARY KEY,
    StudentID int NOT NULL,
    EventType nvarchar(10) NOT NULL,
    EventDateTime datetime2(0) NOT NULL,
    RecordedByUserID int NULL,
    Notes nvarchar(250) NULL
);
GO

CREATE TABLE dbo.Departures
(
    DepartureID int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Departures PRIMARY KEY,
    StudentID int NOT NULL,
    DepartureDate date NOT NULL,
    Reason nvarchar(250) NULL,
    ProcessedByUserID int NULL,
    ProcessedAt datetime2(0) NOT NULL CONSTRAINT DF_Departures_ProcessedAt DEFAULT (SYSUTCDATETIME()),
    Notes nvarchar(500) NULL,
    CONSTRAINT UQ_Departures_StudentID UNIQUE (StudentID)
);
GO

CREATE TABLE dbo.AuditLogs
(
    AuditLogID bigint IDENTITY(1,1) NOT NULL CONSTRAINT PK_AuditLogs PRIMARY KEY,
    TableName sysname NOT NULL,
    RecordID nvarchar(100) NOT NULL,
    OperationType nvarchar(10) NOT NULL,
    OldValues nvarchar(max) NULL,
    NewValues nvarchar(max) NULL,
    ChangedAt datetime2(0) NOT NULL CONSTRAINT DF_AuditLogs_ChangedAt DEFAULT (SYSUTCDATETIME()),
    ChangedBy int NULL
);
GO
