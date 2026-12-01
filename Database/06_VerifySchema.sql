/*
  Read-only schema verification for YurtYonetimDB.
  Run after scripts 01 through 05. This script does not change database objects or data.

  Compatibility: SQL Server 2017 (14.x) or later. Ordered STRING_AGG requires
  database compatibility level 110 or later.
*/
USE [YurtYonetimDB];
GO

-- Tables and columns, including data type, nullability, and default definition.
SELECT
    s.name AS SchemaName,
    t.name AS TableName,
    c.column_id AS ColumnOrdinal,
    c.name AS ColumnName,
    TYPE_NAME(c.user_type_id) AS DataType,
    c.max_length AS MaxLengthBytes,
    c.precision AS NumericPrecision,
    c.scale AS NumericScale,
    c.is_nullable AS IsNullable,
    dc.definition AS DefaultDefinition
FROM sys.tables AS t
JOIN sys.schemas AS s ON s.schema_id = t.schema_id
JOIN sys.columns AS c ON c.object_id = t.object_id
LEFT JOIN sys.default_constraints AS dc
    ON dc.parent_object_id = c.object_id
   AND dc.parent_column_id = c.column_id
ORDER BY s.name, t.name, c.column_id;

-- Primary keys and unique constraints, with their ordered key columns.
SELECT
    s.name AS SchemaName,
    t.name AS TableName,
    kc.name AS ConstraintName,
    kc.type_desc AS ConstraintType,
    STRING_AGG(c.name, N', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS Columns
FROM sys.key_constraints AS kc
JOIN sys.tables AS t ON t.object_id = kc.parent_object_id
JOIN sys.schemas AS s ON s.schema_id = t.schema_id
JOIN sys.index_columns AS ic
    ON ic.object_id = kc.parent_object_id
   AND ic.index_id = kc.unique_index_id
JOIN sys.columns AS c
    ON c.object_id = ic.object_id
   AND c.column_id = ic.column_id
GROUP BY s.name, t.name, kc.name, kc.type_desc
ORDER BY s.name, t.name, kc.type_desc, kc.name;

-- Foreign keys with ordered child-to-parent column mappings and trust state.
SELECT
    fk.name AS ForeignKeyName,
    OBJECT_SCHEMA_NAME(fk.parent_object_id) AS ChildSchema,
    OBJECT_NAME(fk.parent_object_id) AS ChildTable,
    OBJECT_SCHEMA_NAME(fk.referenced_object_id) AS ParentSchema,
    OBJECT_NAME(fk.referenced_object_id) AS ParentTable,
    fk.is_disabled AS IsDisabled,
    fk.is_not_trusted AS IsNotTrusted,
    STRING_AGG(pc.name + N' -> ' + rc.name, N', ')
        WITHIN GROUP (ORDER BY fkc.constraint_column_id) AS ColumnMappings
FROM sys.foreign_keys AS fk
JOIN sys.foreign_key_columns AS fkc ON fkc.constraint_object_id = fk.object_id
JOIN sys.columns AS pc
    ON pc.object_id = fkc.parent_object_id
   AND pc.column_id = fkc.parent_column_id
JOIN sys.columns AS rc
    ON rc.object_id = fkc.referenced_object_id
   AND rc.column_id = fkc.referenced_column_id
GROUP BY fk.name, fk.parent_object_id, fk.referenced_object_id,
         fk.is_disabled, fk.is_not_trusted
ORDER BY ChildSchema, ChildTable, ForeignKeyName;

-- CHECK constraints and definitions of unique constraints.
SELECT
    s.name AS SchemaName,
    t.name AS TableName,
    cc.name AS ConstraintName,
    N'CHECK' AS ConstraintType,
    cc.definition AS Definition
FROM sys.check_constraints AS cc
JOIN sys.tables AS t ON t.object_id = cc.parent_object_id
JOIN sys.schemas AS s ON s.schema_id = t.schema_id
UNION ALL
SELECT
    s.name,
    t.name,
    kc.name,
    N'UNIQUE',
    NULL
FROM sys.key_constraints AS kc
JOIN sys.tables AS t ON t.object_id = kc.parent_object_id
JOIN sys.schemas AS s ON s.schema_id = t.schema_id
WHERE kc.type = N'UQ'
ORDER BY SchemaName, TableName, ConstraintType, ConstraintName;

-- All indexes, including filtered unique indexes and their key/include columns.
SELECT
    s.name AS SchemaName,
    t.name AS TableName,
    i.name AS IndexName,
    i.type_desc AS IndexType,
    i.is_unique AS IsUnique,
    i.is_primary_key AS IsPrimaryKey,
    i.is_unique_constraint AS IsUniqueConstraint,
    i.is_disabled AS IsDisabled,
    i.filter_definition AS FilterDefinition,
    STRING_AGG(
        c.name + CASE WHEN ic.is_included_column = 1 THEN N' (INCLUDE)' ELSE N'' END,
        N', '
    ) WITHIN GROUP (
        ORDER BY CASE WHEN ic.is_included_column = 1 THEN 1 ELSE 0 END,
                 ic.key_ordinal,
                 ic.index_column_id
    ) AS IndexColumns
FROM sys.indexes AS i
JOIN sys.tables AS t ON t.object_id = i.object_id
JOIN sys.schemas AS s ON s.schema_id = t.schema_id
JOIN sys.index_columns AS ic
    ON ic.object_id = i.object_id
   AND ic.index_id = i.index_id
JOIN sys.columns AS c
    ON c.object_id = ic.object_id
   AND c.column_id = ic.column_id
WHERE i.index_id > 0
GROUP BY s.name, t.name, i.name, i.type_desc, i.is_unique,
         i.is_primary_key, i.is_unique_constraint, i.is_disabled,
         i.filter_definition
ORDER BY s.name, t.name, i.name;

-- Verify each application and staff job role seeded by script 05.
SELECT expected.RoleName,
       CASE WHEN actual.AppRoleID IS NULL THEN N'MISSING' ELSE N'Present' END AS VerificationStatus
FROM (VALUES
    (N'Admin'),
    (N'Dormitory Manager'),
    (N'Accounting Staff')
) AS expected(RoleName)
LEFT JOIN dbo.AppRoles AS actual ON actual.RoleName = expected.RoleName
ORDER BY expected.RoleName;

SELECT expected.RoleName,
       CASE WHEN actual.JobRoleID IS NULL THEN N'MISSING' ELSE N'Present' END AS VerificationStatus
FROM (VALUES
    (N'Dormitory Manager'),
    (N'Accountant'),
    (N'Security Officer'),
    (N'Maintenance Staff')
) AS expected(RoleName)
LEFT JOIN dbo.StaffJobRoles AS actual ON actual.RoleName = expected.RoleName
ORDER BY expected.RoleName;
GO
