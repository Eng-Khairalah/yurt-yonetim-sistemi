# Database setup (SQL Server)

## Requirements
- Microsoft SQL Server
- SQL Server Management Studio (SSMS)

## Execution order
Open each script in SSMS and execute them in this order:

1. `01_CreateDatabase.sql`
2. `02_CreateTables.sql`
3. `03_CreateForeignKeysAndChecks.sql`
4. `04_CreateIndexes.sql`
5. `05_SeedReferenceData.sql`

The scripts are intended for a **fresh database**. Do not execute table, constraint or index scripts a second time after they have succeeded, because those objects already exist.

## Database design notes
- Database name: `YurtYonetimDB`.
- SQL Server data types and UTC defaults are used.
- Room capacity is derived from the number of beds; it is not stored separately.
- An active room assignment is a row whose `EndDate` is `NULL`.
- Assignment history is retained. A student's and a bed's active assignment uniqueness is enforced by filtered unique indexes.
- Payment allocation records connect a payment to a fee charge. Composite foreign keys ensure that both records belong to the same student.
- Fee settlement (Unpaid / Partially Paid / Paid) is a calculated value; it is not stored as an independently editable status.
- Passwords are stored as hashes only. Never insert plaintext passwords.
- Audit log actor is nullable to support system-generated changes.

## Important implementation boundary
The table-level constraints and indexes do not, by themselves, implement every business workflow. Multi-row overlap prevention, payment allocation limits, entry/exit sequencing, room changes and student departure must be implemented in validated stored procedures and transactions in a later phase. Avoid direct application writes that bypass those workflows.

## Verification
After running the scripts, check that the database and 18 tables exist in Object Explorer. Then run:

```sql
USE YurtYonetimDB;
SELECT s.name AS SchemaName, t.name AS TableName
FROM sys.tables AS t
JOIN sys.schemas AS s ON s.schema_id = t.schema_id
ORDER BY t.name;
```
