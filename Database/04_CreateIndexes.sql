/*
  Phase 2 - Indexes
  Active assignments are represented by EndDate IS NULL.
*/
USE YurtYonetimDB;
GO

SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;
GO

CREATE UNIQUE INDEX UX_RoomAssignments_ActiveStudent
    ON dbo.RoomAssignments(StudentID)
    WHERE EndDate IS NULL;
CREATE UNIQUE INDEX UX_RoomAssignments_ActiveBed
    ON dbo.RoomAssignments(BedID)
    WHERE EndDate IS NULL;

CREATE UNIQUE INDEX UX_StaffRoleAssignments_Active
    ON dbo.StaffRoleAssignments(StaffID, JobRoleID)
    WHERE EndedAt IS NULL;
CREATE UNIQUE INDEX UX_UserRoles_Active
    ON dbo.UserRoles(UserID, AppRoleID)
    WHERE EndedAt IS NULL;
CREATE UNIQUE INDEX UX_Users_StaffID
    ON dbo.Users(StaffID)
    WHERE StaffID IS NOT NULL;

CREATE INDEX IX_Rooms_BuildingID ON dbo.Rooms(BuildingID);
CREATE INDEX IX_Beds_RoomID ON dbo.Beds(RoomID);
CREATE INDEX IX_StaffRoleAssignments_JobRoleID ON dbo.StaffRoleAssignments(JobRoleID);
CREATE INDEX IX_UserRoles_AppRoleID ON dbo.UserRoles(AppRoleID);
CREATE INDEX IX_RoomAssignments_BedID_Dates ON dbo.RoomAssignments(BedID, StartDate, EndDate);
CREATE INDEX IX_RoomAssignments_StudentID_Dates ON dbo.RoomAssignments(StudentID, StartDate, EndDate);
CREATE INDEX IX_FeeCharges_StudentID_IssuedAt ON dbo.FeeCharges(StudentID, IssuedAt);
CREATE INDEX IX_Payments_StudentID_PaymentDate ON dbo.Payments(StudentID, PaymentDate);
CREATE INDEX IX_PaymentAllocations_FeeChargeID ON dbo.PaymentAllocations(FeeChargeID);
CREATE INDEX IX_PaymentAllocations_PaymentID ON dbo.PaymentAllocations(PaymentID);
CREATE INDEX IX_LeaveRequests_StudentID_StartDate ON dbo.LeaveRequests(StudentID, StartDate);
CREATE INDEX IX_EntryExitLogs_StudentID_EventDateTime ON dbo.EntryExitLogs(StudentID, EventDateTime);
CREATE INDEX IX_AuditLogs_Table_Record_ChangedAt ON dbo.AuditLogs(TableName, RecordID, ChangedAt);
GO
