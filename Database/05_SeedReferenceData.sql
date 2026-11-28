/*
  Initial reference data only.
  No demo students, staff members, users or financial records are inserted.
*/
USE YurtYonetimDB;
GO

INSERT INTO dbo.AppRoles (RoleName)
SELECT v.RoleName
FROM (VALUES
    (N'Admin'),
    (N'Dormitory Manager'),
    (N'Accounting Staff')
) AS v(RoleName)
WHERE NOT EXISTS
(
    SELECT 1 FROM dbo.AppRoles r WHERE r.RoleName = v.RoleName
);
GO

INSERT INTO dbo.StaffJobRoles (RoleName)
SELECT v.RoleName
FROM (VALUES
    (N'Dormitory Manager'),
    (N'Accountant'),
    (N'Security Officer'),
    (N'Maintenance Staff')
) AS v(RoleName)
WHERE NOT EXISTS
(
    SELECT 1 FROM dbo.StaffJobRoles r WHERE r.RoleName = v.RoleName
);
GO
