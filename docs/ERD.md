# Database ERD

PostgreSQL schema managed by Prisma. All tables use UUID primary keys, audit timestamps
(`createdAt` / `updatedAt`), foreign keys, and targeted indexes. Monetary values use
`Decimal(12,2)`.

```mermaid
erDiagram
    Branch ||--o{ User : employs
    Branch ||--o{ WorkOrder : hosts
    Branch ||--o{ InventoryItem : stocks
    Branch ||--o{ Invoice : issues

    User ||--o{ RefreshToken : has
    User ||--o{ PasswordResetToken : has
    User ||--o| Mechanic : "profile"
    User ||--o| Customer : "portal account"
    User ||--o{ AuditLog : performs

    Customer ||--o{ Vehicle : owns
    Customer ||--o{ Appointment : books
    Customer ||--o{ WorkOrder : requests
    Customer ||--o{ Invoice : billed
    Customer ||--o{ CustomerNote : has
    Customer ||--o{ CustomerDocument : has

    Vehicle ||--o{ Appointment : for
    Vehicle ||--o{ WorkOrder : for
    Vehicle ||--o{ Inspection : inspected

    Appointment ||--o| WorkOrder : converts

    WorkOrder ||--o{ WorkOrderItem : contains
    WorkOrder ||--o{ WorkOrderChecklistItem : contains
    WorkOrder ||--o| Inspection : "has"
    WorkOrder ||--o| Invoice : "billed as"

    Mechanic ||--o{ MechanicSkill : has
    Mechanic ||--o{ Attendance : logs
    Mechanic ||--o{ WorkOrder : assigned
    Mechanic ||--o{ WorkOrderItem : performs

    Service ||--o{ ServicePackageItem : in
    ServicePackage ||--o{ ServicePackageItem : bundles
    Service ||--o{ WorkOrderItem : referenced

    InventoryItem ||--o{ StockMovement : tracks
    InventoryItem ||--o{ WorkOrderItem : consumed
    InventoryItem ||--o{ PurchaseOrderItem : ordered

    Supplier ||--o{ PurchaseOrder : supplies
    PurchaseOrder ||--o{ PurchaseOrderItem : contains
    PurchaseOrder ||--o{ GoodsReceivedNote : received

    Invoice ||--o{ InvoiceItem : contains
    Invoice ||--o{ Payment : settled

    User ||--o{ Notification : receives

    Branch ||--o{ WorkshopBay : has
    WorkshopBay ||--o{ Appointment : allocated
    WorkshopBay ||--o{ WorkOrder : allocated

    Vehicle ||--o{ VehicleDocument : has
    Vehicle ||--o{ VehicleCheckIn : "checked in"
    VehicleCheckIn ||--o{ CheckInPhoto : has

    Customer ||--o{ Estimate : quoted
    Vehicle ||--o{ Estimate : for
    Estimate ||--o{ EstimateItem : contains
    Estimate ||--o| WorkOrder : "converts to"

    Customer ||--o{ Warranty : holds
    Vehicle ||--o{ Warranty : covers

    Customer ||--o{ CommunicationLog : has
    Customer ||--o{ CustomerReminder : has

    Supplier ||--o{ SupplierPayment : paid
    Supplier ||--o{ PurchaseReturn : returned
    InventoryItem ||--o{ PurchaseReturn : "returned as"
    InventoryItem ||--o{ StockTransfer : "transferred as"
    Branch ||--o{ StockTransfer : "receives"

    Branch ||--o{ CashRegisterSession : hosts
    CashRegisterSession ||--o{ CashMovement : records

    Sale ||--o{ SaleItem : contains
    Sale ||--o{ Commission : accrues

    User ||--o{ StaffAttendance : logs
    User ||--o{ Shift : scheduled
    User ||--o{ Commission : earns
```

> POS models (`Sale`, `Commission`, `StaffAttendance`, `Shift`, `LedgerEntry`) reference
> `customerId` / `cashierId` / `userId` as scalar ids (decoupled from the core graph);
> `Promotion` is standalone (coupon codes).

## Key entities

| Entity | Purpose | Notable fields |
|--------|---------|----------------|
| **User / Role** | Staff & portal accounts | `role` (7-value enum), `passwordHash` (argon2) |
| **Customer** | Client records | `code`, contact, linked portal `userId` |
| **Vehicle** | Serviced vehicles | `vin`, `registrationNumber` (unique), `fuelType`, `mileage` |
| **Appointment** | Scheduling | `scheduledAt`, `status`, `mechanicId` |
| **WorkOrder** | Job card | `status` state machine, `subtotal/tax/discount/total` |
| **WorkOrderItem** | Labor/part/service lines | `type`, links to inventory/service/mechanic |
| **Inspection** | Digital inspections | items + photos with damage markers, approval workflow |
| **InventoryItem** | Spare parts | `quantity`, `reorderLevel`, `barcode` |
| **StockMovement** | Stock ledger | signed `quantity`, `type` |
| **PurchaseOrder / GRN** | Procurement | receiving updates stock |
| **Invoice / Payment** | Billing | tax/discount, partial payments, refunds, mobile pay |
| **Estimate / EstimateItem** | Quotations | status flow, convert to work order |
| **Warranty** | After-sales | service/part, auto-expiry, claims |
| **WorkshopBay** | Bay allocation | type, live occupancy |
| **VehicleCheckIn / CheckInPhoto** | Intake | fuel, accessories, damages, signature |
| **VehicleDocument** | Vehicle files | registration/insurance/service docs |
| **SupplierPayment / PurchaseReturn** | AP | payments, outstanding, returns to stock |
| **StockTransfer** | Multi-branch | inter-branch stock movement |
| **CommunicationLog / CustomerReminder** | Engagement | call/SMS/email logs, follow-up reminders |
| **Sale / SaleItem** | POS | counter sales, hold/resume, receipt, coupon |
| **Promotion** | Discounts | coupon code, %/fixed, min-spend, usage limit |
| **CashRegisterSession / CashMovement** | Cash register | drawer float, in/out/sale/refund, reconciliation |
| **StaffAttendance / Shift / Commission** | Employees | attendance, shift scheduling, sales commissions |
| **LedgerEntry** | Accounting | income/expense entries feeding P&L |
| **AuditLog** | Compliance | action, entity, actor, IP/UA |

`User.commissionRate` was added for sales commissions.

New scalar fields: `Customer.nic`, `Customer.loyaltyPoints`; `Vehicle.insuranceProvider/PolicyNo/Expiry`;
`InventoryItem.partNumber/oemNumber/brand`; `Appointment.bayId`; `WorkOrder.bayId`.

## Enums
`Role`, `AppointmentStatus` (adds CHECKED_IN/READY/DELIVERED), `WorkOrderStatus`,
`WorkOrderItemType`, `InspectionStatus`, `InspectionResult`, `ServiceType`, `FuelType`,
`TransmissionType`, `StockMovementType`, `PurchaseOrderStatus`, `InvoiceStatus`,
`EstimateStatus`, `WarrantyType`, `WarrantyStatus`, `PaymentMethod` (adds MOBILE_PAYMENT),
`PaymentStatus`, `NotificationChannel`, `NotificationStatus`, `AttendanceStatus`,
`CashSessionStatus`, `CashMovementType`, `PromotionType`, `SaleStatus`, `LedgerType`.

Full definitions: [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma).
