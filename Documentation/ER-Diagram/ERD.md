# Entity Relationship Diagram

The diagram below summarizes the principal relationships. Attributes and constraints are documented in [Database-Design.md](../Database-Design.md).

```mermaid
erDiagram
    Buildings ||--o{ Rooms : contains
    Rooms ||--o{ Beds : contains
    Students ||--o{ RoomAssignments : receives
    Beds ||--o{ RoomAssignments : assigned_over_time
    Students ||--o{ FeeCharges : billed
    Students ||--o{ Payments : makes
    Payments ||--o{ PaymentAllocations : allocated
    FeeCharges ||--o{ PaymentAllocations : settled_by
    Students ||--o{ LeaveRequests : requests
    Students ||--o{ EntryExitLogs : records
    Staff ||--o{ StaffRoleAssignments : has
    StaffJobRoles ||--o{ StaffRoleAssignments : defines
    Staff o|--o| Users : linked_login
    Users ||--o{ UserRoles : receives
    AppRoles ||--o{ UserRoles : grants
    Students ||--o| Departures : departure
    Users o|--o{ AuditLogs : changes

    Buildings {
        int BuildingID PK
        nvarchar BuildingName UK
        nvarchar AddressLine
        bit IsActive
    }
    Rooms {
        int RoomID PK
        int BuildingID FK
        nvarchar RoomNumber
        smallint FloorNumber
        nvarchar RoomType
        bit IsActive
    }
    Beds {
        int BedID PK
        int RoomID FK
        nvarchar BedNumber
        bit IsActive
    }
    Students {
        int StudentID PK
        nvarchar StudentNumber UK
        nvarchar FirstName
        nvarchar LastName
        date AdmissionDate
        nvarchar StudentStatus
    }
    RoomAssignments {
        int RoomAssignmentID PK
        int StudentID FK
        int BedID FK
        date StartDate
        date EndDate
    }
    FeeCharges {
        int FeeChargeID PK
        int StudentID FK
        decimal Amount
        nvarchar ChargeStatus
    }
    Payments {
        int PaymentID PK
        int StudentID FK
        decimal Amount
        nvarchar PaymentStatus
    }
    PaymentAllocations {
        int PaymentAllocationID PK
        int PaymentID FK
        int FeeChargeID FK
        int StudentID
        decimal AllocatedAmount
    }
    LeaveRequests {
        int LeaveRequestID PK
        int StudentID FK
        datetime2 StartDate
        datetime2 EndDate
        nvarchar RequestStatus
    }
    EntryExitLogs {
        int EntryExitLogID PK
        int StudentID FK
        nvarchar EventType
        datetime2 EventDateTime
    }
    Staff {
        int StaffID PK
        nvarchar FirstName
        nvarchar LastName
    }
    StaffJobRoles {
        int JobRoleID PK
        nvarchar RoleName UK
    }
    StaffRoleAssignments {
        int StaffID PK, FK
        int JobRoleID PK, FK
        datetime2 AssignedAt PK
        datetime2 EndedAt
    }
    Users {
        int UserID PK
        int StaffID FK
        nvarchar UserName UK
        nvarchar PasswordHash
    }
    AppRoles {
        int AppRoleID PK
        nvarchar RoleName UK
    }
    UserRoles {
        int UserID PK, FK
        int AppRoleID PK, FK
        datetime2 AssignedAt PK
        datetime2 EndedAt
    }
    Departures {
        int DepartureID PK
        int StudentID FK, UK
        date DepartureDate
    }
    AuditLogs {
        bigint AuditLogID PK
        sysname TableName
        nvarchar RecordID
        nvarchar OperationType
        int ChangedBy FK
    }
```
