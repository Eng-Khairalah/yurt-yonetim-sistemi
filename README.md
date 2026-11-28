# Yurt Yönetim Sistemi (Dormitory Management System)

A university database systems project for managing student dormitory operations.

## Project modules
- Student registration and status management
- Buildings, rooms and beds
- Room assignments and assignment history
- Fee charges, payments and payment allocations
- Leave requests
- Student entry/exit records
- Staff and job roles
- Application users and authorization roles
- Student departures
- Audit history and reporting

## Technology plan
- Database: Microsoft SQL Server
- Database tools: SQL Server Management Studio (SSMS)
- Backend: ASP.NET Core Web API (C#)
- Data access: Entity Framework Core
- Frontend: HTML, CSS, JavaScript and Bootstrap
- API documentation/testing: Swagger

## Current progress
- [x] Phase 1: Business analysis and database design approved
- [x] Phase 2: Initial SQL Server schema scripts committed (execution pending)
- [ ] Phase 3: Stored procedures, triggers and transaction scenarios
- [ ] Phase 4: Sample data and required SQL queries
- [ ] Phase 5: Backend API
- [ ] Phase 6: Frontend interface
- [ ] Phase 7: Tests, report and final documentation

## Database setup
See [Database/README.md](Database/README.md) for prerequisites and the exact SSMS execution order.

## Documentation
- [Database design](Documentation/Database-Design.md)
- [ER diagram source](Documentation/ER-Diagram/ERD.md)

## Important
The SQL scripts are committed to this repository but have not been executed against your local SQL Server. Run them in SSMS and share any errors or results so the schema can be verified before we continue.
