/*
  Phase 2 - Foreign keys and CHECK constraints
  Run after 02_CreateTables.sql.
*/
USE YurtYonetimDB;
GO

ALTER TABLE dbo.Rooms ADD CONSTRAINT FK_Rooms_Buildings
    FOREIGN KEY (BuildingID) REFERENCES dbo.Buildings(BuildingID);
ALTER TABLE dbo.Beds ADD CONSTRAINT FK_Beds_Rooms
    FOREIGN KEY (RoomID) REFERENCES dbo.Rooms(RoomID);
ALTER TABLE dbo.StaffRoleAssignments ADD CONSTRAINT FK_StaffRoleAssignments_Staff
    FOREIGN KEY (StaffID) REFERENCES dbo.Staff(StaffID);
ALTER TABLE dbo.StaffRoleAssignments ADD CONSTRAINT FK_StaffRoleAssignments_JobRoles
    FOREIGN KEY (JobRoleID) REFERENCES dbo.StaffJobRoles(JobRoleID);
ALTER TABLE dbo.Users ADD CONSTRAINT FK_Users_Staff
    FOREIGN KEY (StaffID) REFERENCES dbo.Staff(StaffID);
ALTER TABLE dbo.UserRoles ADD CONSTRAINT FK_UserRoles_Users
    FOREIGN KEY (UserID) REFERENCES dbo.Users(UserID);
ALTER TABLE dbo.UserRoles ADD CONSTRAINT FK_UserRoles_AppRoles
    FOREIGN KEY (AppRoleID) REFERENCES dbo.AppRoles(AppRoleID);
ALTER TABLE dbo.RoomAssignments ADD CONSTRAINT FK_RoomAssignments_Students
    FOREIGN KEY (StudentID) REFERENCES dbo.Students(StudentID);
ALTER TABLE dbo.RoomAssignments ADD CONSTRAINT FK_RoomAssignments_Beds
    FOREIGN KEY (BedID) REFERENCES dbo.Beds(BedID);
ALTER TABLE dbo.RoomAssignments ADD CONSTRAINT FK_RoomAssignments_AssignedBy
    FOREIGN KEY (AssignedByUserID) REFERENCES dbo.Users(UserID);
ALTER TABLE dbo.FeeCharges ADD CONSTRAINT FK_FeeCharges_Students
    FOREIGN KEY (StudentID) REFERENCES dbo.Students(StudentID);
ALTER TABLE dbo.FeeCharges ADD CONSTRAINT FK_FeeCharges_CreatedBy
    FOREIGN KEY (CreatedByUserID) REFERENCES dbo.Users(UserID);
ALTER TABLE dbo.Payments ADD CONSTRAINT FK_Payments_Students
    FOREIGN KEY (StudentID) REFERENCES dbo.Students(StudentID);
ALTER TABLE dbo.Payments ADD CONSTRAINT FK_Payments_RecordedBy
    FOREIGN KEY (RecordedByUserID) REFERENCES dbo.Users(UserID);
ALTER TABLE dbo.PaymentAllocations ADD CONSTRAINT FK_PaymentAllocations_Payments
    FOREIGN KEY (PaymentID, StudentID) REFERENCES dbo.Payments(PaymentID, StudentID);
ALTER TABLE dbo.PaymentAllocations ADD CONSTRAINT FK_PaymentAllocations_FeeCharges
    FOREIGN KEY (FeeChargeID, StudentID) REFERENCES dbo.FeeCharges(FeeChargeID, StudentID);
ALTER TABLE dbo.PaymentAllocations ADD CONSTRAINT FK_PaymentAllocations_AllocatedBy
    FOREIGN KEY (AllocatedByUserID) REFERENCES dbo.Users(UserID);
ALTER TABLE dbo.LeaveRequests ADD CONSTRAINT FK_LeaveRequests_Students
    FOREIGN KEY (StudentID) REFERENCES dbo.Students(StudentID);
ALTER TABLE dbo.LeaveRequests ADD CONSTRAINT FK_LeaveRequests_ReviewedBy
    FOREIGN KEY (ReviewedByUserID) REFERENCES dbo.Users(UserID);
ALTER TABLE dbo.EntryExitLogs ADD CONSTRAINT FK_EntryExitLogs_Students
    FOREIGN KEY (StudentID) REFERENCES dbo.Students(StudentID);
ALTER TABLE dbo.EntryExitLogs ADD CONSTRAINT FK_EntryExitLogs_RecordedBy
    FOREIGN KEY (RecordedByUserID) REFERENCES dbo.Users(UserID);
ALTER TABLE dbo.Departures ADD CONSTRAINT FK_Departures_Students
    FOREIGN KEY (StudentID) REFERENCES dbo.Students(StudentID);
ALTER TABLE dbo.Departures ADD CONSTRAINT FK_Departures_ProcessedBy
    FOREIGN KEY (ProcessedByUserID) REFERENCES dbo.Users(UserID);
ALTER TABLE dbo.AuditLogs ADD CONSTRAINT FK_AuditLogs_Users
    FOREIGN KEY (ChangedBy) REFERENCES dbo.Users(UserID);
GO

ALTER TABLE dbo.Students ADD CONSTRAINT CK_Students_StudentStatus
    CHECK (StudentStatus IN (N'Active', N'Inactive', N'Suspended', N'Departed'));
ALTER TABLE dbo.FeeCharges ADD CONSTRAINT CK_FeeCharges_Amount
    CHECK (Amount > 0);
ALTER TABLE dbo.FeeCharges ADD CONSTRAINT CK_FeeCharges_ChargeStatus
    CHECK (ChargeStatus IN (N'Open', N'Cancelled'));
ALTER TABLE dbo.FeeCharges ADD CONSTRAINT CK_FeeCharges_DueDate
    CHECK (DueDate IS NULL OR DueDate >= IssuedAt);
ALTER TABLE dbo.Payments ADD CONSTRAINT CK_Payments_Amount
    CHECK (Amount > 0);
ALTER TABLE dbo.Payments ADD CONSTRAINT CK_Payments_PaymentStatus
    CHECK (PaymentStatus IN (N'Recorded', N'Voided'));
ALTER TABLE dbo.PaymentAllocations ADD CONSTRAINT CK_PaymentAllocations_AllocatedAmount
    CHECK (AllocatedAmount > 0);
ALTER TABLE dbo.LeaveRequests ADD CONSTRAINT CK_LeaveRequests_DateRange
    CHECK (EndDate >= StartDate);
ALTER TABLE dbo.LeaveRequests ADD CONSTRAINT CK_LeaveRequests_RequestStatus
    CHECK (RequestStatus IN (N'Pending', N'Approved', N'Rejected'));
ALTER TABLE dbo.EntryExitLogs ADD CONSTRAINT CK_EntryExitLogs_EventType
    CHECK (EventType IN (N'Entry', N'Exit'));
ALTER TABLE dbo.Departures ADD CONSTRAINT CK_Departures_DepartureDate
    CHECK (DepartureDate <= CONVERT(date, SYSUTCDATETIME()));
ALTER TABLE dbo.AuditLogs ADD CONSTRAINT CK_AuditLogs_OperationType
    CHECK (OperationType IN (N'INSERT', N'UPDATE', N'DELETE'));
ALTER TABLE dbo.StaffRoleAssignments ADD CONSTRAINT CK_StaffRoleAssignments_DateRange
    CHECK (EndedAt IS NULL OR EndedAt >= AssignedAt);
ALTER TABLE dbo.UserRoles ADD CONSTRAINT CK_UserRoles_DateRange
    CHECK (EndedAt IS NULL OR EndedAt >= AssignedAt);
GO
