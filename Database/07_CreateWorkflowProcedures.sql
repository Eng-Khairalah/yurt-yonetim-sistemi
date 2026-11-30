/*
  Concurrency-safe dormitory workflows and audit triggers.
  Run once after scripts 01 through 05. This script creates or updates procedures
  and triggers; it does not create, replace, or delete tables or existing data.

  Assignment dates use half-open intervals [StartDate, EndDate). An assignment
  may end on the date another begins, including a same-day close and move.
*/
USE [YurtYonetimDB];
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

CREATE OR ALTER PROCEDURE dbo.AssignStudentToBed
    @StudentID int,
    @BedID int,
    @StartDate date,
    @AssignedByUserID int = NULL,
    @AssignmentNotes nvarchar(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @StudentStatus nvarchar(20);
    DECLARE @AdmissionDate date;
    DECLARE @BedIsActive bit;
    DECLARE @RoomIsActive bit;
    DECLARE @BuildingIsActive bit;
    DECLARE @CurrentAssignmentID int;
    DECLARE @CurrentStartDate date;
    DECLARE @NewAssignmentID int;
    DECLARE @Infinity date = CONVERT(date, '99991231', 112);

    IF @StartDate IS NULL
        THROW 51000, N'Atama başlangıç tarihi gereklidir.', 1;

    BEGIN TRY
        BEGIN TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = @AssignedByUserID;

        SELECT @StudentStatus = StudentStatus, @AdmissionDate = AdmissionDate
        FROM dbo.Students WITH (UPDLOCK, HOLDLOCK)
        WHERE StudentID = @StudentID;

        IF @StudentStatus IS NULL
            THROW 51001, N'Öğrenci bulunamadı.', 1;
        IF @StudentStatus <> N'Active'
            THROW 51002, N'Yalnızca aktif öğrenciler yatağa atanabilir.', 1;
        IF @StartDate < @AdmissionDate
            THROW 51008, N'Atama tarihi öğrencinin kayıt tarihinden önce olamaz.', 1;

        SELECT @BedIsActive = b.IsActive, @RoomIsActive = r.IsActive, @BuildingIsActive = building.IsActive
        FROM dbo.Beds AS b WITH (UPDLOCK, HOLDLOCK)
        INNER JOIN dbo.Rooms AS r WITH (UPDLOCK, HOLDLOCK) ON r.RoomID = b.RoomID
        INNER JOIN dbo.Buildings AS building WITH (UPDLOCK, HOLDLOCK) ON building.BuildingID = r.BuildingID
        WHERE b.BedID = @BedID;

        IF @BedIsActive IS NULL
            THROW 51003, N'Yatak bulunamadı.', 1;
        IF @BedIsActive = 0 OR @RoomIsActive = 0 OR @BuildingIsActive = 0
            THROW 51004, N'Pasif oda veya yatak kullanılamaz.', 1;

        SELECT @CurrentAssignmentID = RoomAssignmentID, @CurrentStartDate = StartDate
        FROM dbo.RoomAssignments WITH (UPDLOCK, HOLDLOCK, INDEX(UX_RoomAssignments_ActiveStudent))
        WHERE StudentID = @StudentID AND EndDate IS NULL;

        IF @CurrentAssignmentID IS NOT NULL AND @StartDate < @CurrentStartDate
            THROW 51005, N'Yeni atama tarihi mevcut atamanın başlangıcından önce olamaz.', 1;

        IF @CurrentAssignmentID IS NOT NULL
        BEGIN
            UPDATE dbo.RoomAssignments
            SET EndDate = @StartDate
            WHERE RoomAssignmentID = @CurrentAssignmentID;
        END;

        IF EXISTS
        (
            SELECT 1
            FROM dbo.RoomAssignments AS ra WITH (UPDLOCK, HOLDLOCK, INDEX(IX_RoomAssignments_StudentID_Dates))
            WHERE ra.StudentID = @StudentID
              AND ra.StartDate < COALESCE(ra.EndDate, @Infinity)
              AND @StartDate < COALESCE(ra.EndDate, @Infinity)
        )
            THROW 51006, N'Öğrencinin bu tarihten sonra çakışan başka bir yatak ataması var.', 1;

        IF EXISTS
        (
            SELECT 1
            FROM dbo.RoomAssignments AS ra WITH (UPDLOCK, HOLDLOCK, INDEX(IX_RoomAssignments_BedID_Dates))
            WHERE ra.BedID = @BedID
              AND ra.StartDate < COALESCE(ra.EndDate, @Infinity)
              AND @StartDate < COALESCE(ra.EndDate, @Infinity)
        )
            THROW 51007, N'Yatak bu tarihte başka bir öğrenciye atanmış.', 1;

        INSERT dbo.RoomAssignments (StudentID, BedID, StartDate, EndDate, AssignedByUserID, AssignmentNotes)
        VALUES (@StudentID, @BedID, @StartDate, NULL, @AssignedByUserID, @AssignmentNotes);

        SET @NewAssignmentID = CONVERT(int, SCOPE_IDENTITY());
        COMMIT TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;

        SELECT @NewAssignmentID AS RoomAssignmentID;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.ProcessStudentDeparture
    @StudentID int,
    @DepartureDate date,
    @Reason nvarchar(250) = NULL,
    @ProcessedByUserID int = NULL,
    @Notes nvarchar(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @StudentStatus nvarchar(20);
    DECLARE @AdmissionDate date;
    DECLARE @CurrentAssignmentID int;
    DECLARE @CurrentStartDate date;

    IF @DepartureDate IS NULL
        THROW 51010, N'Ayrılış tarihi gereklidir.', 1;

    BEGIN TRY
        BEGIN TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = @ProcessedByUserID;

        SELECT @StudentStatus = StudentStatus, @AdmissionDate = AdmissionDate
        FROM dbo.Students WITH (UPDLOCK, HOLDLOCK)
        WHERE StudentID = @StudentID;

        IF @StudentStatus IS NULL
            THROW 51011, N'Öğrenci bulunamadı.', 1;
        IF @StudentStatus = N'Departed'
            THROW 51012, N'Öğrencinin ayrılış işlemi daha önce tamamlanmış.', 1;
        IF @DepartureDate < @AdmissionDate
            THROW 51013, N'Ayrılış tarihi kayıt tarihinden önce olamaz.', 1;

        SELECT @CurrentAssignmentID = RoomAssignmentID, @CurrentStartDate = StartDate
        FROM dbo.RoomAssignments WITH (UPDLOCK, HOLDLOCK, INDEX(UX_RoomAssignments_ActiveStudent))
        WHERE StudentID = @StudentID AND EndDate IS NULL;

        IF @CurrentAssignmentID IS NOT NULL AND @DepartureDate < @CurrentStartDate
            THROW 51014, N'Ayrılış tarihi aktif yatak atamasının başlangıcından önce olamaz.', 1;

        INSERT dbo.Departures (StudentID, DepartureDate, Reason, ProcessedByUserID, Notes)
        VALUES (@StudentID, @DepartureDate, @Reason, @ProcessedByUserID, @Notes);

        IF @CurrentAssignmentID IS NOT NULL
        BEGIN
            UPDATE dbo.RoomAssignments
            SET EndDate = @DepartureDate
            WHERE RoomAssignmentID = @CurrentAssignmentID;
        END;

        UPDATE dbo.Students
        SET StudentStatus = N'Departed'
        WHERE StudentID = @StudentID;

        COMMIT TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.AllocatePaymentToCharge
    @PaymentID int,
    @FeeChargeID int,
    @AllocatedAmount decimal(12,2),
    @AllocatedByUserID int = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @StudentID int;
    DECLARE @PaymentAmount decimal(12,2);
    DECLARE @PaymentStatus nvarchar(20);
    DECLARE @ChargeStudentID int;
    DECLARE @ChargeAmount decimal(12,2);
    DECLARE @ChargeStatus nvarchar(20);
    DECLARE @PaymentAllocated decimal(12,2);
    DECLARE @ChargeAllocated decimal(12,2);

    IF @AllocatedAmount IS NULL OR @AllocatedAmount <= 0
        THROW 51020, N'Tahsis tutarı sıfırdan büyük olmalıdır.', 1;

    BEGIN TRY
        BEGIN TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = @AllocatedByUserID;

        SELECT @StudentID = StudentID, @PaymentAmount = Amount, @PaymentStatus = PaymentStatus
        FROM dbo.Payments WITH (UPDLOCK, HOLDLOCK)
        WHERE PaymentID = @PaymentID;

        IF @StudentID IS NULL
            THROW 51021, N'Ödeme bulunamadı.', 1;
        IF @PaymentStatus <> N'Recorded'
            THROW 51022, N'İptal edilmiş ödeme kullanılamaz.', 1;

        SELECT @ChargeStudentID = StudentID, @ChargeAmount = Amount, @ChargeStatus = ChargeStatus
        FROM dbo.FeeCharges WITH (UPDLOCK, HOLDLOCK)
        WHERE FeeChargeID = @FeeChargeID;

        IF @ChargeStudentID IS NULL
            THROW 51023, N'Ücret kaydı bulunamadı.', 1;
        IF @ChargeStudentID <> @StudentID
            THROW 51024, N'Ödeme ve ücret aynı öğrenciye ait olmalıdır.', 1;
        IF @ChargeStatus <> N'Open'
            THROW 51025, N'İptal edilmiş ücret kaydına ödeme tahsis edilemez.', 1;

        SELECT @PaymentAllocated = COALESCE(SUM(AllocatedAmount), 0)
        FROM dbo.PaymentAllocations WITH (UPDLOCK, HOLDLOCK, INDEX(IX_PaymentAllocations_PaymentID))
        WHERE PaymentID = @PaymentID;

        SELECT @ChargeAllocated = COALESCE(SUM(AllocatedAmount), 0)
        FROM dbo.PaymentAllocations WITH (UPDLOCK, HOLDLOCK, INDEX(IX_PaymentAllocations_FeeChargeID))
        WHERE FeeChargeID = @FeeChargeID;

        IF @AllocatedAmount > @PaymentAmount - @PaymentAllocated
            THROW 51026, N'Tahsis tutarı kalan ödeme tutarını aşamaz.', 1;
        IF @AllocatedAmount > @ChargeAmount - @ChargeAllocated
            THROW 51027, N'Tahsis tutarı kalan borç tutarını aşamaz.', 1;

        INSERT dbo.PaymentAllocations (PaymentID, FeeChargeID, StudentID, AllocatedAmount, AllocatedByUserID)
        VALUES (@PaymentID, @FeeChargeID, @StudentID, @AllocatedAmount, @AllocatedByUserID);

        COMMIT TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.CancelFeeCharge
    @FeeChargeID int,
    @ChangedByUserID int = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @ChargeStatus nvarchar(20);

    BEGIN TRY
        BEGIN TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = @ChangedByUserID;

        SELECT @ChargeStatus = ChargeStatus
        FROM dbo.FeeCharges WITH (UPDLOCK, HOLDLOCK)
        WHERE FeeChargeID = @FeeChargeID;

        IF @ChargeStatus IS NULL
            THROW 51040, N'Ücret kaydı bulunamadı.', 1;
        IF @ChargeStatus = N'Cancelled'
        BEGIN
            COMMIT TRANSACTION;
            EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
            RETURN;
        END;

        IF EXISTS
        (
            SELECT 1
            FROM dbo.PaymentAllocations WITH (UPDLOCK, HOLDLOCK, INDEX(IX_PaymentAllocations_FeeChargeID))
            WHERE FeeChargeID = @FeeChargeID
        )
            THROW 51041, N'Tahsis edilmiş ücret iptal edilemez; denetlenebilir bir düzeltme işlemi gerekir.', 1;

        UPDATE dbo.FeeCharges SET ChargeStatus = N'Cancelled' WHERE FeeChargeID = @FeeChargeID;
        COMMIT TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.VoidPayment
    @PaymentID int,
    @ChangedByUserID int = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @PaymentStatus nvarchar(20);

    BEGIN TRY
        BEGIN TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = @ChangedByUserID;

        SELECT @PaymentStatus = PaymentStatus
        FROM dbo.Payments WITH (UPDLOCK, HOLDLOCK)
        WHERE PaymentID = @PaymentID;

        IF @PaymentStatus IS NULL
            THROW 51042, N'Ödeme bulunamadı.', 1;
        IF @PaymentStatus = N'Voided'
        BEGIN
            COMMIT TRANSACTION;
            EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
            RETURN;
        END;

        IF EXISTS
        (
            SELECT 1
            FROM dbo.PaymentAllocations WITH (UPDLOCK, HOLDLOCK, INDEX(IX_PaymentAllocations_PaymentID))
            WHERE PaymentID = @PaymentID
        )
            THROW 51043, N'Tahsis edilmiş ödeme iptal edilemez; denetlenebilir bir düzeltme işlemi gerekir.', 1;

        UPDATE dbo.Payments SET PaymentStatus = N'Voided' WHERE PaymentID = @PaymentID;
        COMMIT TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.RecordStudentEntryExit
    @StudentID int,
    @EventType nvarchar(10),
    @EventDateTime datetime2(0) = NULL,
    @RecordedByUserID int = NULL,
    @Notes nvarchar(250) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @EventType IS NULL OR @EventType NOT IN (N'Entry', N'Exit')
        THROW 51030, N'Olay türü Entry veya Exit olmalıdır.', 1;

    DECLARE @StudentStatus nvarchar(20);
    DECLARE @LatestEventType nvarchar(10);
    DECLARE @LatestEventDateTime datetime2(0);
    SET @EventDateTime = COALESCE(@EventDateTime, CONVERT(datetime2(0), SYSUTCDATETIME()));

    BEGIN TRY
        BEGIN TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = @RecordedByUserID;

        SELECT @StudentStatus = StudentStatus
        FROM dbo.Students WITH (UPDLOCK, HOLDLOCK)
        WHERE StudentID = @StudentID;

        IF @StudentStatus IS NULL
            THROW 51031, N'Öğrenci bulunamadı.', 1;
        IF @StudentStatus = N'Departed'
            THROW 51032, N'Ayrılmış öğrenci için giriş/çıkış kaydı eklenemez.', 1;

        SELECT TOP (1)
            @LatestEventType = EventType,
            @LatestEventDateTime = EventDateTime
        FROM dbo.EntryExitLogs WITH (UPDLOCK, HOLDLOCK, INDEX(IX_EntryExitLogs_StudentID_EventDateTime))
        WHERE StudentID = @StudentID
        ORDER BY EventDateTime DESC, EntryExitLogID DESC;

        IF @LatestEventType IS NULL AND @EventType <> N'Entry'
            THROW 51033, N'İlk hareket kaydı giriş olmalıdır.', 1;
        IF @LatestEventType IS NOT NULL AND @LatestEventType = @EventType
            THROW 51034, N'Giriş ve çıkış kayıtları sırayla eklenmelidir.', 1;
        IF @LatestEventDateTime IS NOT NULL AND @EventDateTime <= @LatestEventDateTime
            THROW 51035, N'Hareket zamanı son kayıttan sonra olmalıdır.', 1;

        INSERT dbo.EntryExitLogs (StudentID, EventType, EventDateTime, RecordedByUserID, Notes)
        VALUES (@StudentID, @EventType, @EventDateTime, @RecordedByUserID, @Notes);

        COMMIT TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'UserID', @value = NULL;
        THROW;
    END CATCH;
END;
GO

/* Per-table audit triggers. PasswordHash is deliberately omitted. */
CREATE OR ALTER TRIGGER dbo.trg_Users_Audit
ON dbo.Users
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    INSERT dbo.AuditLogs (TableName, RecordID, OperationType, OldValues, NewValues, ChangedBy)
    SELECT
        N'Users',
        CONVERT(nvarchar(100), COALESCE(i.UserID, d.UserID)),
        CASE WHEN d.UserID IS NULL THEN N'INSERT' WHEN i.UserID IS NULL THEN N'DELETE' ELSE N'UPDATE' END,
        CASE WHEN d.UserID IS NULL THEN NULL ELSE
            (SELECT d.UserID, d.StaffID, d.UserName, d.IsActive, d.CreatedAt, d.LastLoginAt
             FOR JSON PATH, WITHOUT_ARRAY_WRAPPER) END,
        CASE WHEN i.UserID IS NULL THEN NULL ELSE
            (SELECT i.UserID, i.StaffID, i.UserName, i.IsActive, i.CreatedAt, i.LastLoginAt
             FOR JSON PATH, WITHOUT_ARRAY_WRAPPER) END,
        TRY_CONVERT(int, SESSION_CONTEXT(N'UserID'))
    FROM inserted AS i
    FULL OUTER JOIN deleted AS d ON d.UserID = i.UserID;
END;
GO

DECLARE @AuditTargets table
(
    TableName sysname NOT NULL,
    JoinPredicate nvarchar(1000) NOT NULL,
    RecordExpression nvarchar(1000) NOT NULL,
    PresenceColumn sysname NOT NULL
);

INSERT @AuditTargets (TableName, JoinPredicate, RecordExpression, PresenceColumn)
VALUES
    (N'Buildings', N'i.BuildingID = d.BuildingID', N'CONVERT(nvarchar(100), COALESCE(i.BuildingID, d.BuildingID))', N'BuildingID'),
    (N'Rooms', N'i.RoomID = d.RoomID', N'CONVERT(nvarchar(100), COALESCE(i.RoomID, d.RoomID))', N'RoomID'),
    (N'Beds', N'i.BedID = d.BedID', N'CONVERT(nvarchar(100), COALESCE(i.BedID, d.BedID))', N'BedID'),
    (N'Students', N'i.StudentID = d.StudentID', N'CONVERT(nvarchar(100), COALESCE(i.StudentID, d.StudentID))', N'StudentID'),
    (N'RoomAssignments', N'i.RoomAssignmentID = d.RoomAssignmentID', N'CONVERT(nvarchar(100), COALESCE(i.RoomAssignmentID, d.RoomAssignmentID))', N'RoomAssignmentID'),
    (N'FeeCharges', N'i.FeeChargeID = d.FeeChargeID', N'CONVERT(nvarchar(100), COALESCE(i.FeeChargeID, d.FeeChargeID))', N'FeeChargeID'),
    (N'Payments', N'i.PaymentID = d.PaymentID', N'CONVERT(nvarchar(100), COALESCE(i.PaymentID, d.PaymentID))', N'PaymentID'),
    (N'PaymentAllocations', N'i.PaymentAllocationID = d.PaymentAllocationID', N'CONVERT(nvarchar(100), COALESCE(i.PaymentAllocationID, d.PaymentAllocationID))', N'PaymentAllocationID'),
    (N'LeaveRequests', N'i.LeaveRequestID = d.LeaveRequestID', N'CONVERT(nvarchar(100), COALESCE(i.LeaveRequestID, d.LeaveRequestID))', N'LeaveRequestID'),
    (N'EntryExitLogs', N'i.EntryExitLogID = d.EntryExitLogID', N'CONVERT(nvarchar(100), COALESCE(i.EntryExitLogID, d.EntryExitLogID))', N'EntryExitLogID'),
    (N'Staff', N'i.StaffID = d.StaffID', N'CONVERT(nvarchar(100), COALESCE(i.StaffID, d.StaffID))', N'StaffID'),
    (N'StaffJobRoles', N'i.JobRoleID = d.JobRoleID', N'CONVERT(nvarchar(100), COALESCE(i.JobRoleID, d.JobRoleID))', N'JobRoleID'),
    (N'StaffRoleAssignments', N'i.StaffID = d.StaffID AND i.JobRoleID = d.JobRoleID AND i.AssignedAt = d.AssignedAt',
        N'CONCAT(CONVERT(nvarchar(20), COALESCE(i.StaffID, d.StaffID)), N''|'', CONVERT(nvarchar(20), COALESCE(i.JobRoleID, d.JobRoleID)), N''|'', CONVERT(nvarchar(30), COALESCE(i.AssignedAt, d.AssignedAt), 126))', N'StaffID'),
    (N'AppRoles', N'i.AppRoleID = d.AppRoleID', N'CONVERT(nvarchar(100), COALESCE(i.AppRoleID, d.AppRoleID))', N'AppRoleID'),
    (N'UserRoles', N'i.UserID = d.UserID AND i.AppRoleID = d.AppRoleID AND i.AssignedAt = d.AssignedAt',
        N'CONCAT(CONVERT(nvarchar(20), COALESCE(i.UserID, d.UserID)), N''|'', CONVERT(nvarchar(20), COALESCE(i.AppRoleID, d.AppRoleID)), N''|'', CONVERT(nvarchar(30), COALESCE(i.AssignedAt, d.AssignedAt), 126))', N'UserID'),
    (N'Departures', N'i.DepartureID = d.DepartureID', N'CONVERT(nvarchar(100), COALESCE(i.DepartureID, d.DepartureID))', N'DepartureID');

DECLARE @TableName sysname;
DECLARE @JoinPredicate nvarchar(1000);
DECLARE @RecordExpression nvarchar(1000);
DECLARE @PresenceColumn sysname;
DECLARE @TriggerSql nvarchar(max);

DECLARE AuditTriggerCursor CURSOR LOCAL FAST_FORWARD FOR
    SELECT TableName, JoinPredicate, RecordExpression, PresenceColumn FROM @AuditTargets;

OPEN AuditTriggerCursor;
FETCH NEXT FROM AuditTriggerCursor INTO @TableName, @JoinPredicate, @RecordExpression, @PresenceColumn;

WHILE @@FETCH_STATUS = 0
BEGIN
    SET @TriggerSql = N'CREATE OR ALTER TRIGGER dbo.' + QUOTENAME(N'trg_' + @TableName + N'_Audit')
        + N' ON dbo.' + QUOTENAME(@TableName) + N'
        AFTER INSERT, UPDATE, DELETE
        AS
        BEGIN
            SET NOCOUNT ON;
            INSERT dbo.AuditLogs (TableName, RecordID, OperationType, OldValues, NewValues, ChangedBy)
            SELECT N''' + REPLACE(@TableName, N'''', N'''''') + N''',
                   ' + @RecordExpression + N',
                   CASE WHEN d.' + QUOTENAME(@PresenceColumn) + N' IS NULL THEN N''INSERT''
                        WHEN i.' + QUOTENAME(@PresenceColumn) + N' IS NULL THEN N''DELETE''
                        ELSE N''UPDATE'' END,
                   CASE WHEN d.' + QUOTENAME(@PresenceColumn) + N' IS NULL THEN NULL ELSE (SELECT d.* FOR JSON PATH, WITHOUT_ARRAY_WRAPPER) END,
                   CASE WHEN i.' + QUOTENAME(@PresenceColumn) + N' IS NULL THEN NULL ELSE (SELECT i.* FOR JSON PATH, WITHOUT_ARRAY_WRAPPER) END,
                   TRY_CONVERT(int, SESSION_CONTEXT(N''UserID''))
            FROM inserted AS i
            FULL OUTER JOIN deleted AS d ON ' + @JoinPredicate + N';
        END;';

    EXEC sys.sp_executesql @TriggerSql;
    FETCH NEXT FROM AuditTriggerCursor INTO @TableName, @JoinPredicate, @RecordExpression, @PresenceColumn;
END;

CLOSE AuditTriggerCursor;
DEALLOCATE AuditTriggerCursor;
GO
