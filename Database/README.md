# Database setup (SQL Server)

## Requirements
- Microsoft SQL Server
- SQL Server Management Studio (SSMS)
- The schema verification script uses ordered `STRING_AGG`, which requires SQL Server 2017 (14.x) or later and database compatibility level 110 or later.

## Execution order
Open each script in SSMS and execute them in this order:

1. `01_CreateDatabase.sql`
2. `02_CreateTables.sql`
3. `03_CreateForeignKeysAndChecks.sql`
4. `04_CreateIndexes.sql`
5. `05_SeedReferenceData.sql`
6. `06_VerifySchema.sql` (read-only verification; no schema or data changes)

Scripts 01–05 create and seed the schema and are intended for a **fresh database**. They are not safely rerunnable after successful execution: tables, constraints, and indexes already exist, and seed inserts are only guarded against duplicate reference values. Do not rerun scripts 01–05 after they succeed. Script 06 is a separate, read-only verification script and may be run after setup to inspect the resulting schema and reference roles.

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
After scripts 01–05 complete, run `06_VerifySchema.sql` in SSMS. It reports tables and columns, primary and foreign keys, CHECK and UNIQUE constraints, indexes, and seeded application and staff job roles. It only reads catalog metadata and reference rows.
