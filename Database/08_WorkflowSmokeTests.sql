/*
  Transactional smoke tests for Database/07_CreateWorkflowProcedures.sql.
  Every fixture row is rolled back. SQL Server identity values may still advance.
  Run only after scripts 01–07 have completed against the development database.
*/
USE [YurtYonetimDB];
GO
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

DECLARE @Results table (TestName nvarchar(100) NOT NULL, Result nvarchar(500) NOT NULL);
DECLARE @Today date = CONVERT(date, SYSUTCDATETIME());
DECLARE @Suffix nvarchar(12);
DECLARE @ExpectedError int;
DECLARE @ActualError int;

/* Successful same-day change, departure, allocation, event order, and safe audit payload. */
BEGIN TRY
    BEGIN TRANSACTION;

    SET @Suffix = LEFT(REPLACE(CONVERT(nvarchar(36), NEWID()), N'-', N''), 12);
    DECLARE @BuildingID int;
    DECLARE @RoomID int;
    DECLARE @BedOneID int;
    DECLARE @BedTwoID int;
    DECLARE @StudentOneID int;
    DECLARE @StudentTwoID int;
    DECLARE @PaymentID int;
    DECLARE @PaymentTwoID int;
    DECLARE @ChargeOneID int;
    DECLARE @ChargeTwoID int;
    DECLARE @ChargeThreeID int;
    DECLARE @TestUserID int;
    DECLARE @EventAt datetime2(0) = DATEADD(second, 10, CONVERT(datetime2(0), SYSUTCDATETIME()));
    DECLARE @EventAfter datetime2(0) = DATEADD(second, 1, @EventAt);
    DECLARE @SensitiveHash nvarchar(100) = N'HASH-MUST-NOT-LOG-' + @Suffix;
    DECLARE @AuditPayload nvarchar(max);

    INSERT dbo.Buildings (BuildingName) VALUES (N'Test-' + @Suffix);
    SET @BuildingID = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Rooms (BuildingID, RoomNumber, RoomType) VALUES (@BuildingID, N'T1', N'Test');
    SET @RoomID = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Beds (RoomID, BedNumber) VALUES (@RoomID, N'1');
    SET @BedOneID = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Beds (RoomID, BedNumber) VALUES (@RoomID, N'2');
    SET @BedTwoID = CONVERT(int, SCOPE_IDENTITY());

    INSERT dbo.Students (StudentNumber, FirstName, LastName, AdmissionDate)
    VALUES (N'T' + @Suffix + N'A', N'Test', N'One', @Today);
    SET @StudentOneID = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Students (StudentNumber, FirstName, LastName, AdmissionDate)
    VALUES (N'T' + @Suffix + N'B', N'Test', N'Two', @Today);
    SET @StudentTwoID = CONVERT(int, SCOPE_IDENTITY());

    EXEC dbo.AssignStudentToBed @StudentOneID, @BedOneID, @Today;
    EXEC dbo.AssignStudentToBed @StudentOneID, @BedTwoID, @Today;
    EXEC dbo.AssignStudentToBed @StudentTwoID, @BedOneID, @Today;

    IF NOT EXISTS (SELECT 1 FROM dbo.RoomAssignments WHERE StudentID = @StudentOneID AND BedID = @BedOneID AND StartDate = @Today AND EndDate = @Today)
        THROW 51900, N'Same-day room change did not close the prior assignment at the exclusive end date.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.RoomAssignments WHERE StudentID = @StudentTwoID AND BedID = @BedOneID AND StartDate = @Today AND EndDate IS NULL)
        THROW 51901, N'A bed could not be reassigned on the prior assignment end date.', 1;

    EXEC dbo.ProcessStudentDeparture @StudentTwoID, @Today, N'Test departure';
    IF NOT EXISTS (SELECT 1 FROM dbo.Students WHERE StudentID = @StudentTwoID AND StudentStatus = N'Departed')
        THROW 51902, N'Departure did not update the student status.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.RoomAssignments WHERE StudentID = @StudentTwoID AND BedID = @BedOneID AND EndDate = @Today)
        THROW 51903, N'Departure did not close the active bed assignment.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.Departures WHERE StudentID = @StudentTwoID AND DepartureDate = @Today)
        THROW 51904, N'Departure record was not created.', 1;

    INSERT dbo.FeeCharges (StudentID, ChargeType, Amount, IssuedAt)
    VALUES (@StudentOneID, N'Test fee', 100.00, @Today);
    SET @ChargeOneID = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.FeeCharges (StudentID, ChargeType, Amount, IssuedAt)
    VALUES (@StudentOneID, N'Test fee', 40.00, @Today);
    SET @ChargeTwoID = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.FeeCharges (StudentID, ChargeType, Amount, IssuedAt)
    VALUES (@StudentOneID, N'Test fee', 25.00, @Today);
    SET @ChargeThreeID = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Payments (StudentID, Amount, PaymentMethod) VALUES (@StudentOneID, 100.00, N'Test');
    SET @PaymentID = CONVERT(int, SCOPE_IDENTITY());
    EXEC dbo.AllocatePaymentToCharge @PaymentID, @ChargeOneID, 60.00;
    EXEC dbo.AllocatePaymentToCharge @PaymentID, @ChargeTwoID, 40.00;
    IF (SELECT SUM(AllocatedAmount) FROM dbo.PaymentAllocations WHERE PaymentID = @PaymentID) <> 100.00
        THROW 51905, N'Valid allocations did not use the payment balance exactly.', 1;

    EXEC dbo.CancelFeeCharge @ChargeThreeID;
    IF NOT EXISTS (SELECT 1 FROM dbo.FeeCharges WHERE FeeChargeID = @ChargeThreeID AND ChargeStatus = N'Cancelled')
        THROW 51906, N'An unallocated fee charge could not be cancelled.', 1;
    INSERT dbo.Payments (StudentID, Amount, PaymentMethod) VALUES (@StudentOneID, 20.00, N'Test');
    SET @PaymentTwoID = CONVERT(int, SCOPE_IDENTITY());
    EXEC dbo.VoidPayment @PaymentTwoID;
    IF NOT EXISTS (SELECT 1 FROM dbo.Payments WHERE PaymentID = @PaymentTwoID AND PaymentStatus = N'Voided')
        THROW 51907, N'An unallocated payment could not be voided.', 1;

    EXEC dbo.RecordStudentEntryExit @StudentOneID, N'Entry', @EventAt;
    EXEC dbo.RecordStudentEntryExit @StudentOneID, N'Exit', @EventAfter;
    IF (SELECT COUNT(*) FROM dbo.EntryExitLogs WHERE StudentID = @StudentOneID) <> 2
        THROW 51908, N'Ordered entry and exit events were not saved.', 1;

    INSERT dbo.Users (UserName, PasswordHash) VALUES (N'test-' + @Suffix, @SensitiveHash);
    SET @TestUserID = CONVERT(int, SCOPE_IDENTITY());
    SELECT @AuditPayload = CONCAT(COALESCE(OldValues, N''), COALESCE(NewValues, N''))
    FROM dbo.AuditLogs
    WHERE TableName = N'Users' AND RecordID = CONVERT(nvarchar(100), @TestUserID);
    IF @AuditPayload IS NULL OR @AuditPayload LIKE N'%' + @SensitiveHash + N'%'
        THROW 51909, N'The user audit trigger did not record the account safely.', 1;
    IF @AuditPayload LIKE N'%PasswordHash%'
        THROW 51910, N'The user audit trigger included a password hash field.', 1;

    ROLLBACK TRANSACTION;
    INSERT @Results VALUES (N'Positive workflow and audit checks', N'PASS');
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    INSERT @Results VALUES (N'Positive workflow and audit checks', N'FAIL: ' + ERROR_MESSAGE());
END CATCH;

/* A second student cannot take a bed while its assignment interval is open. */
SET @Suffix = LEFT(REPLACE(CONVERT(nvarchar(36), NEWID()), N'-', N''), 12);
SET @ExpectedError = 51007;
SET @ActualError = 0;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @OccupiedStudent int;
    DECLARE @NextStudent int;
    DECLARE @OccupiedBuilding int;
    DECLARE @OccupiedRoom int;
    DECLARE @OccupiedBed int;
    INSERT dbo.Buildings (BuildingName) VALUES (N'Test-' + @Suffix);
    SET @OccupiedBuilding = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Rooms (BuildingID, RoomNumber, RoomType) VALUES (@OccupiedBuilding, N'T1', N'Test');
    SET @OccupiedRoom = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Beds (RoomID, BedNumber) VALUES (@OccupiedRoom, N'1');
    SET @OccupiedBed = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Students (StudentNumber, FirstName, LastName, AdmissionDate) VALUES (N'T' + @Suffix + N'A', N'Test', N'One', @Today);
    SET @OccupiedStudent = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Students (StudentNumber, FirstName, LastName, AdmissionDate) VALUES (N'T' + @Suffix + N'B', N'Test', N'Two', @Today);
    SET @NextStudent = CONVERT(int, SCOPE_IDENTITY());
    EXEC dbo.AssignStudentToBed @OccupiedStudent, @OccupiedBed, @Today;
    EXEC dbo.AssignStudentToBed @NextStudent, @OccupiedBed, @Today;
    ROLLBACK TRANSACTION;
    SET @ActualError = -1;
END TRY
BEGIN CATCH
    SET @ActualError = ERROR_NUMBER();
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
END CATCH;
INSERT @Results VALUES (N'Occupied bed overlap is rejected', CASE WHEN @ActualError = @ExpectedError THEN N'PASS' ELSE N'FAIL: expected 51007, got ' + CONVERT(nvarchar(12), @ActualError) END);

/* A new assignment cannot overlap a closed historical interval for the same student. */
SET @Suffix = LEFT(REPLACE(CONVERT(nvarchar(36), NEWID()), N'-', N''), 12);
SET @ExpectedError = 51006;
SET @ActualError = 0;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @HistoryStudent int;
    DECLARE @HistoryBuilding int;
    DECLARE @HistoryRoom int;
    DECLARE @HistoryBedOne int;
    DECLARE @HistoryBedTwo int;
    DECLARE @HistoryStart date = DATEADD(day, 1, @Today);
    DECLARE @HistoryOverlapDate date = DATEADD(day, 2, @HistoryStart);
    INSERT dbo.Buildings (BuildingName) VALUES (N'Test-' + @Suffix);
    SET @HistoryBuilding = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Rooms (BuildingID, RoomNumber, RoomType) VALUES (@HistoryBuilding, N'T1', N'Test');
    SET @HistoryRoom = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Beds (RoomID, BedNumber) VALUES (@HistoryRoom, N'1');
    SET @HistoryBedOne = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Beds (RoomID, BedNumber) VALUES (@HistoryRoom, N'2');
    SET @HistoryBedTwo = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Students (StudentNumber, FirstName, LastName, AdmissionDate) VALUES (N'T' + @Suffix + N'A', N'Test', N'One', @Today);
    SET @HistoryStudent = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.RoomAssignments (StudentID, BedID, StartDate, EndDate)
    VALUES (@HistoryStudent, @HistoryBedOne, @HistoryStart, DATEADD(day, 5, @HistoryStart));
    EXEC dbo.AssignStudentToBed @HistoryStudent, @HistoryBedTwo, @HistoryOverlapDate;
    ROLLBACK TRANSACTION;
    SET @ActualError = -1;
END TRY
BEGIN CATCH
    SET @ActualError = ERROR_NUMBER();
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
END CATCH;
INSERT @Results VALUES (N'Student assignment interval overlap is rejected', CASE WHEN @ActualError = @ExpectedError THEN N'PASS' ELSE N'FAIL: expected 51006, got ' + CONVERT(nvarchar(12), @ActualError) END);

/* Payment-level over-allocation is rejected. */
SET @Suffix = LEFT(REPLACE(CONVERT(nvarchar(36), NEWID()), N'-', N''), 12);
SET @ExpectedError = 51026;
SET @ActualError = 0;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @PaymentStudent int;
    DECLARE @PaymentTestID int;
    DECLARE @PaymentChargeID int;
    INSERT dbo.Students (StudentNumber, FirstName, LastName, AdmissionDate) VALUES (N'T' + @Suffix + N'A', N'Test', N'One', @Today);
    SET @PaymentStudent = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Payments (StudentID, Amount, PaymentMethod) VALUES (@PaymentStudent, 50.00, N'Test');
    SET @PaymentTestID = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.FeeCharges (StudentID, ChargeType, Amount, IssuedAt) VALUES (@PaymentStudent, N'Test fee', 100.00, @Today);
    SET @PaymentChargeID = CONVERT(int, SCOPE_IDENTITY());
    EXEC dbo.AllocatePaymentToCharge @PaymentTestID, @PaymentChargeID, 51.00;
    ROLLBACK TRANSACTION;
    SET @ActualError = -1;
END TRY
BEGIN CATCH
    SET @ActualError = ERROR_NUMBER();
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
END CATCH;
INSERT @Results VALUES (N'Payment over-allocation is rejected', CASE WHEN @ActualError = @ExpectedError THEN N'PASS' ELSE N'FAIL: expected 51026, got ' + CONVERT(nvarchar(12), @ActualError) END);

/* Charge-level over-allocation is rejected. */
SET @Suffix = LEFT(REPLACE(CONVERT(nvarchar(36), NEWID()), N'-', N''), 12);
SET @ExpectedError = 51027;
SET @ActualError = 0;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @ChargeStudent int;
    DECLARE @ChargePaymentID int;
    DECLARE @ChargeTestID int;
    INSERT dbo.Students (StudentNumber, FirstName, LastName, AdmissionDate) VALUES (N'T' + @Suffix + N'A', N'Test', N'One', @Today);
    SET @ChargeStudent = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Payments (StudentID, Amount, PaymentMethod) VALUES (@ChargeStudent, 100.00, N'Test');
    SET @ChargePaymentID = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.FeeCharges (StudentID, ChargeType, Amount, IssuedAt) VALUES (@ChargeStudent, N'Test fee', 50.00, @Today);
    SET @ChargeTestID = CONVERT(int, SCOPE_IDENTITY());
    EXEC dbo.AllocatePaymentToCharge @ChargePaymentID, @ChargeTestID, 51.00;
    ROLLBACK TRANSACTION;
    SET @ActualError = -1;
END TRY
BEGIN CATCH
    SET @ActualError = ERROR_NUMBER();
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
END CATCH;
INSERT @Results VALUES (N'Charge over-allocation is rejected', CASE WHEN @ActualError = @ExpectedError THEN N'PASS' ELSE N'FAIL: expected 51027, got ' + CONVERT(nvarchar(12), @ActualError) END);

/* The first movement must be Entry. */
SET @Suffix = LEFT(REPLACE(CONVERT(nvarchar(36), NEWID()), N'-', N''), 12);
SET @ExpectedError = 51033;
SET @ActualError = 0;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @MovementStudent int;
    DECLARE @ExitAt datetime2(0) = DATEADD(second, 10, CONVERT(datetime2(0), SYSUTCDATETIME()));
    INSERT dbo.Students (StudentNumber, FirstName, LastName, AdmissionDate) VALUES (N'T' + @Suffix + N'A', N'Test', N'One', @Today);
    SET @MovementStudent = CONVERT(int, SCOPE_IDENTITY());
    EXEC dbo.RecordStudentEntryExit @MovementStudent, N'Exit', @ExitAt;
    ROLLBACK TRANSACTION;
    SET @ActualError = -1;
END TRY
BEGIN CATCH
    SET @ActualError = ERROR_NUMBER();
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
END CATCH;
INSERT @Results VALUES (N'Exit cannot be the first movement', CASE WHEN @ActualError = @ExpectedError THEN N'PASS' ELSE N'FAIL: expected 51033, got ' + CONVERT(nvarchar(12), @ActualError) END);

/* Repeating the same event is rejected. */
SET @Suffix = LEFT(REPLACE(CONVERT(nvarchar(36), NEWID()), N'-', N''), 12);
SET @ExpectedError = 51034;
SET @ActualError = 0;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @RepeatStudent int;
    DECLARE @RepeatAt datetime2(0) = DATEADD(second, 10, CONVERT(datetime2(0), SYSUTCDATETIME()));
    DECLARE @RepeatNextAt datetime2(0) = DATEADD(second, 1, @RepeatAt);
    INSERT dbo.Students (StudentNumber, FirstName, LastName, AdmissionDate) VALUES (N'T' + @Suffix + N'A', N'Test', N'One', @Today);
    SET @RepeatStudent = CONVERT(int, SCOPE_IDENTITY());
    EXEC dbo.RecordStudentEntryExit @RepeatStudent, N'Entry', @RepeatAt;
    EXEC dbo.RecordStudentEntryExit @RepeatStudent, N'Entry', @RepeatNextAt;
    ROLLBACK TRANSACTION;
    SET @ActualError = -1;
END TRY
BEGIN CATCH
    SET @ActualError = ERROR_NUMBER();
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
END CATCH;
INSERT @Results VALUES (N'Consecutive duplicate movements are rejected', CASE WHEN @ActualError = @ExpectedError THEN N'PASS' ELSE N'FAIL: expected 51034, got ' + CONVERT(nvarchar(12), @ActualError) END);

/* An allocated fee cannot be cancelled. */
SET @Suffix = LEFT(REPLACE(CONVERT(nvarchar(36), NEWID()), N'-', N''), 12);
SET @ExpectedError = 51041;
SET @ActualError = 0;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @CancelStudent int;
    DECLARE @CancelPayment int;
    DECLARE @CancelCharge int;
    INSERT dbo.Students (StudentNumber, FirstName, LastName, AdmissionDate) VALUES (N'T' + @Suffix + N'A', N'Test', N'One', @Today);
    SET @CancelStudent = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Payments (StudentID, Amount, PaymentMethod) VALUES (@CancelStudent, 100.00, N'Test');
    SET @CancelPayment = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.FeeCharges (StudentID, ChargeType, Amount, IssuedAt) VALUES (@CancelStudent, N'Test fee', 100.00, @Today);
    SET @CancelCharge = CONVERT(int, SCOPE_IDENTITY());
    EXEC dbo.AllocatePaymentToCharge @CancelPayment, @CancelCharge, 50.00;
    EXEC dbo.CancelFeeCharge @CancelCharge;
    ROLLBACK TRANSACTION;
    SET @ActualError = -1;
END TRY
BEGIN CATCH
    SET @ActualError = ERROR_NUMBER();
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
END CATCH;
INSERT @Results VALUES (N'Allocated fee cancellation is rejected', CASE WHEN @ActualError = @ExpectedError THEN N'PASS' ELSE N'FAIL: expected 51041, got ' + CONVERT(nvarchar(12), @ActualError) END);

/* An allocated payment cannot be voided. */
SET @Suffix = LEFT(REPLACE(CONVERT(nvarchar(36), NEWID()), N'-', N''), 12);
SET @ExpectedError = 51043;
SET @ActualError = 0;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @VoidStudent int;
    DECLARE @VoidPayment int;
    DECLARE @VoidCharge int;
    INSERT dbo.Students (StudentNumber, FirstName, LastName, AdmissionDate) VALUES (N'T' + @Suffix + N'A', N'Test', N'One', @Today);
    SET @VoidStudent = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.Payments (StudentID, Amount, PaymentMethod) VALUES (@VoidStudent, 100.00, N'Test');
    SET @VoidPayment = CONVERT(int, SCOPE_IDENTITY());
    INSERT dbo.FeeCharges (StudentID, ChargeType, Amount, IssuedAt) VALUES (@VoidStudent, N'Test fee', 100.00, @Today);
    SET @VoidCharge = CONVERT(int, SCOPE_IDENTITY());
    EXEC dbo.AllocatePaymentToCharge @VoidPayment, @VoidCharge, 50.00;
    EXEC dbo.VoidPayment @VoidPayment;
    ROLLBACK TRANSACTION;
    SET @ActualError = -1;
END TRY
BEGIN CATCH
    SET @ActualError = ERROR_NUMBER();
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
END CATCH;
INSERT @Results VALUES (N'Allocated payment void is rejected', CASE WHEN @ActualError = @ExpectedError THEN N'PASS' ELSE N'FAIL: expected 51043, got ' + CONVERT(nvarchar(12), @ActualError) END);

SELECT TestName, Result FROM @Results ORDER BY TestName;
IF EXISTS (SELECT 1 FROM @Results WHERE Result <> N'PASS')
    THROW 51999, N'One or more workflow smoke tests failed.', 1;
GO
