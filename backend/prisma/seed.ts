import { PrismaClient, Prisma, Role } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

// Helper: a date N days from today (negative = past).
function daysFrom(n: number, hour = 9, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, minute, 0, 0);
  return d;
}
function monthsAgo(n: number, day = 15): Date {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  d.setDate(day);
  d.setHours(12, 0, 0, 0);
  return d;
}
function pad(n: number): string {
  return String(n).padStart(3, '0');
}

async function clearDatabase(): Promise<void> {
  // Delete in FK-dependency order.
  await prisma.payment.deleteMany();
  await prisma.invoiceItem.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.checkInPhoto.deleteMany();
  await prisma.vehicleCheckIn.deleteMany();
  await prisma.estimateItem.deleteMany();
  await prisma.estimate.deleteMany();
  await prisma.warranty.deleteMany();
  await prisma.promotion.deleteMany();
  await prisma.saleItem.deleteMany();
  await prisma.sale.deleteMany();
  await prisma.commission.deleteMany();
  await prisma.staffAttendance.deleteMany();
  await prisma.shift.deleteMany();
  await prisma.ledgerEntry.deleteMany();
  await prisma.vehicleModel.deleteMany();
  await prisma.cashMovement.deleteMany();
  await prisma.cashRegisterSession.deleteMany();
  await prisma.supplierPayment.deleteMany();
  await prisma.purchaseReturn.deleteMany();
  await prisma.stockTransfer.deleteMany();
  await prisma.communicationLog.deleteMany();
  await prisma.customerReminder.deleteMany();
  await prisma.vehicleDocument.deleteMany();
  await prisma.workOrderChecklistItem.deleteMany();
  await prisma.workOrderItem.deleteMany();
  await prisma.inspectionPhoto.deleteMany();
  await prisma.inspectionItem.deleteMany();
  await prisma.inspection.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.workOrder.deleteMany();
  await prisma.workshopBay.deleteMany();
  await prisma.goodsReceivedNote.deleteMany();
  await prisma.purchaseOrderItem.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.servicePackageItem.deleteMany();
  await prisma.servicePackage.deleteMany();
  await prisma.service.deleteMany();
  await prisma.mechanicSkill.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.mechanic.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.customerNote.deleteMany();
  await prisma.customerDocument.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.inventoryItem.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
  await prisma.branch.deleteMany();
}

async function main(): Promise<void> {
  console.log('Seeding VSMS with realistic Sri Lankan data...');
  await clearDatabase();

  // ---- Branches ----
  const colombo = await prisma.branch.create({
    data: {
      name: 'Colombo Auto Care Centre',
      code: 'CMB',
      address: 'No. 245, Galle Road, Colombo 03',
      phone: '+94112345678',
      email: 'colombo@vsms.lk',
    },
  });
  const kandy = await prisma.branch.create({
    data: {
      name: 'Kandy Service Point',
      code: 'KDY',
      address: 'No. 58, Peradeniya Road, Kandy',
      phone: '+94812234455',
      email: 'kandy@vsms.lk',
    },
  });

  // ---- Workshop Bays ----
  const bays = await prisma.$transaction([
    prisma.workshopBay.create({ data: { code: 'BAY-1', name: 'General Service Bay', type: 'General Service', branchId: colombo.id } }),
    prisma.workshopBay.create({ data: { code: 'BAY-2', name: 'Engine Repair Bay', type: 'Engine Repair', branchId: colombo.id } }),
    prisma.workshopBay.create({ data: { code: 'BAY-3', name: 'Wheel Alignment Bay', type: 'Wheel Alignment', branchId: colombo.id } }),
    prisma.workshopBay.create({ data: { code: 'BAY-4', name: 'Electrical & A/C Bay', type: 'Electrical Work', branchId: colombo.id } }),
    prisma.workshopBay.create({ data: { code: 'KBAY-1', name: 'Kandy General Bay', type: 'General Service', branchId: kandy.id } }),
  ]);

  // ---- Users ----
  const password = await argon2.hash('Admin@123');
  const staff: { email: string; role: Role; firstName: string; lastName: string; phone: string; branchId: string }[] = [
    { email: 'admin@vsms.local', role: Role.SUPER_ADMIN, firstName: 'Nimal', lastName: 'Perera', phone: '+94770000001', branchId: colombo.id },
    { email: 'manager@vsms.local', role: Role.BRANCH_MANAGER, firstName: 'Sunil', lastName: 'Bandara', phone: '+94770000002', branchId: colombo.id },
    { email: 'advisor@vsms.local', role: Role.SERVICE_ADVISOR, firstName: 'Anusha', lastName: 'Fernando', phone: '+94770000003', branchId: colombo.id },
    { email: 'mechanic@vsms.local', role: Role.MECHANIC, firstName: 'Kasun', lastName: 'Jayasuriya', phone: '+94770000004', branchId: colombo.id },
    { email: 'mechanic2@vsms.local', role: Role.MECHANIC, firstName: 'Ruwan', lastName: 'Dissanayake', phone: '+94770000005', branchId: colombo.id },
    { email: 'mechanic3@vsms.local', role: Role.MECHANIC, firstName: 'Tharindu', lastName: 'Rajapaksa', phone: '+94770000006', branchId: kandy.id },
    { email: 'cashier@vsms.local', role: Role.CASHIER, firstName: 'Dilani', lastName: 'Wickramasinghe', phone: '+94770000007', branchId: colombo.id },
    { email: 'inventory@vsms.local', role: Role.INVENTORY_MANAGER, firstName: 'Malini', lastName: 'Gunawardena', phone: '+94770000008', branchId: colombo.id },
  ];
  const users: Record<string, string> = {};
  for (const s of staff) {
    const u = await prisma.user.create({
      data: {
        email: s.email,
        passwordHash: password,
        firstName: s.firstName,
        lastName: s.lastName,
        phone: s.phone,
        role: s.role,
        branchId: s.branchId,
      },
    });
    users[s.email] = u.id;
  }

  // ---- Mechanics ----
  const mech1 = await prisma.mechanic.create({
    data: {
      userId: users['mechanic@vsms.local'],
      employeeCode: 'MECH-001',
      specialty: 'Hybrid & Engine Systems',
      hourlyRate: 1500,
      skills: { create: [{ name: 'Hybrid Systems', level: 5 }, { name: 'Engine Overhaul', level: 4 }, { name: 'Diagnostics', level: 5 }] },
    },
  });
  const mech2 = await prisma.mechanic.create({
    data: {
      userId: users['mechanic2@vsms.local'],
      employeeCode: 'MECH-002',
      specialty: 'Brakes & Suspension',
      hourlyRate: 1300,
      skills: { create: [{ name: 'Brakes', level: 5 }, { name: 'Suspension', level: 4 }, { name: 'Wheel Alignment', level: 4 }] },
    },
  });
  const mech3 = await prisma.mechanic.create({
    data: {
      userId: users['mechanic3@vsms.local'],
      employeeCode: 'MECH-003',
      specialty: 'Air Conditioning & Electrical',
      hourlyRate: 1400,
      skills: { create: [{ name: 'Auto A/C', level: 5 }, { name: 'Auto Electrical', level: 5 }] },
    },
  });
  // Attendance for today
  for (const m of [mech1, mech2, mech3]) {
    await prisma.attendance.create({
      data: { mechanicId: m.id, date: daysFrom(0, 0, 0), status: 'PRESENT', checkIn: daysFrom(0, 8, 30) },
    });
  }

  // ---- Services (LKR) ----
  const svc = await prisma.$transaction([
    prisma.service.create({ data: { code: 'SVC-FULL', name: 'Full Service (Minor)', type: 'PERIODIC', basePrice: 12500, estimatedMins: 120 } }),
    prisma.service.create({ data: { code: 'SVC-OIL', name: 'Engine Oil Change', type: 'PERIODIC', basePrice: 4500, estimatedMins: 40 } }),
    prisma.service.create({ data: { code: 'SVC-BRAKE', name: 'Brake Pad Replacement', type: 'REPAIR', basePrice: 6500, estimatedMins: 90 } }),
    prisma.service.create({ data: { code: 'SVC-ALIGN', name: 'Wheel Alignment', type: 'REPAIR', basePrice: 3500, estimatedMins: 45 } }),
    prisma.service.create({ data: { code: 'SVC-AC', name: 'A/C Service & Gas Refill', type: 'REPAIR', basePrice: 8500, estimatedMins: 75 } }),
    prisma.service.create({ data: { code: 'SVC-HYB', name: 'Hybrid Battery Health Check', type: 'DIAGNOSTIC', basePrice: 5500, estimatedMins: 60 } }),
    prisma.service.create({ data: { code: 'SVC-INSP', name: 'Pre-Purchase Inspection', type: 'INSPECTION', basePrice: 6000, estimatedMins: 90 } }),
  ]);

  // ---- Inventory (LKR) ----
  const inv = await prisma.$transaction([
    prisma.inventoryItem.create({ data: { sku: 'OIL-5W30-4L', name: 'Engine Oil 5W-30 (4L)', itemType: 'Motor oil', unit: 'bottle', costPrice: 6200, sellPrice: 8500, quantity: 45, reorderLevel: 15, branchId: colombo.id, barcode: '4791234500018' } }),
    prisma.inventoryItem.create({ data: { sku: 'FLT-OIL-TOY', name: 'Oil Filter (Toyota)', itemType: 'Oil filter', costPrice: 650, sellPrice: 1150, quantity: 60, reorderLevel: 20, branchId: colombo.id, barcode: '4791234500025' } }),
    prisma.inventoryItem.create({ data: { sku: 'FLT-AIR-TOY', name: 'Air Filter (Toyota)', itemType: 'Air filter', costPrice: 900, sellPrice: 1650, quantity: 38, reorderLevel: 15, branchId: colombo.id } }),
    prisma.inventoryItem.create({ data: { sku: 'BRK-PAD-FRT', name: 'Brake Pad Set (Front)', itemType: 'Brake pads', costPrice: 4200, sellPrice: 6800, quantity: 8, reorderLevel: 12, branchId: colombo.id } }),
    prisma.inventoryItem.create({ data: { sku: 'BRK-PAD-RR', name: 'Brake Pad Set (Rear)', itemType: 'Brake pads', costPrice: 3800, sellPrice: 6200, quantity: 6, reorderLevel: 10, branchId: colombo.id } }),
    prisma.inventoryItem.create({ data: { sku: 'SPK-PLUG-IR', name: 'Iridium Spark Plug', itemType: 'Spark plugs', costPrice: 950, sellPrice: 1750, quantity: 80, reorderLevel: 24, branchId: colombo.id } }),
    prisma.inventoryItem.create({ data: { sku: 'BAT-40AH', name: 'Battery 40Ah (Amaron)', itemType: 'Battery', costPrice: 22000, sellPrice: 28500, quantity: 12, reorderLevel: 5, branchId: colombo.id } }),
    prisma.inventoryItem.create({ data: { sku: 'WIP-BLADE', name: 'Wiper Blade (Pair)', itemType: 'Wiper blades', costPrice: 950, sellPrice: 1800, quantity: 30, reorderLevel: 10, branchId: colombo.id } }),
    prisma.inventoryItem.create({ data: { sku: 'COOL-1L', name: 'Radiator Coolant (1L)', itemType: 'Coolant', unit: 'bottle', costPrice: 1200, sellPrice: 2200, quantity: 25, reorderLevel: 10, branchId: colombo.id } }),
    prisma.inventoryItem.create({ data: { sku: 'AC-GAS-R134', name: 'A/C Gas R134a', itemType: 'A/C gas', unit: 'can', costPrice: 2800, sellPrice: 4500, quantity: 4, reorderLevel: 8, branchId: colombo.id } }),
    prisma.inventoryItem.create({ data: { sku: 'SHK-ABS-FRT', name: 'Shock Absorber (Front)', itemType: 'Shock absorber', costPrice: 7500, sellPrice: 11500, quantity: 10, reorderLevel: 6, branchId: colombo.id } }),
    prisma.inventoryItem.create({ data: { sku: 'BLB-H4', name: 'Headlamp Bulb H4', itemType: 'Headlamp bulb', costPrice: 850, sellPrice: 1600, quantity: 40, reorderLevel: 15, branchId: colombo.id } }),
  ]);
  const oil = inv[0];
  const oilFilter = inv[1];
  const brakePadFront = inv[3];
  const sparkPlug = inv[5];

  // ---- Inventory classification ----
  // itemBrand = who makes the part; vehicleBrand/vehicleType = what it fits.
  const classBySku: Record<string, { itemBrand: string; vehicleType: string; vehicleBrand?: string }> = {
    'OIL-5W30-4L': { itemBrand: 'Caltex', vehicleType: 'Car' },
    'FLT-OIL-TOY': { itemBrand: 'Denso', vehicleType: 'Car', vehicleBrand: 'Toyota' },
    'FLT-AIR-TOY': { itemBrand: 'Denso', vehicleType: 'Car', vehicleBrand: 'Toyota' },
    'BRK-PAD-FRT': { itemBrand: 'Akebono', vehicleType: 'Car', vehicleBrand: 'Toyota' },
    'BRK-PAD-RR': { itemBrand: 'Akebono', vehicleType: 'Car', vehicleBrand: 'Nissan' },
    'SPK-PLUG-IR': { itemBrand: 'NGK', vehicleType: 'Car' },
    'BAT-40AH': { itemBrand: 'Amaron', vehicleType: 'Car' },
    'WIP-BLADE': { itemBrand: 'Bosch', vehicleType: 'Car' },
    'COOL-1L': { itemBrand: 'Prestone', vehicleType: 'Van' },
    'AC-GAS-R134': { itemBrand: 'Honeywell', vehicleType: 'Car' },
    'SHK-ABS-FRT': { itemBrand: 'KYB', vehicleType: 'SUV', vehicleBrand: 'Mitsubishi' },
    'BLB-H4': { itemBrand: 'Osram', vehicleType: 'Motorbike', vehicleBrand: 'Honda' },
  };
  for (const [sku, data] of Object.entries(classBySku)) {
    await prisma.inventoryItem.update({ where: { sku }, data });
  }

  // ---- Vehicle make/model catalog ----
  const catalog: Record<string, string[]> = {
    Toyota: ['Aqua', 'Prius', 'Axio', 'Vitz', 'Corolla', 'Premio', 'Hiace', 'KDH'],
    Honda: ['Vezel', 'Grace', 'Fit', 'Civic', 'Insight'],
    Suzuki: ['Wagon R', 'Alto', 'Swift', 'Every', 'Spacia'],
    Nissan: ['Leaf', 'March', 'Sunny', 'X-Trail'],
    Micro: ['Panda', 'Kyron'],
    Perodua: ['Axia', 'Bezza', 'Viva'],
    Mitsubishi: ['Lancer', 'Montero', 'Outlander'],
  };
  const vmData = Object.entries(catalog).flatMap(([make, models]) => models.map((model) => ({ make, model })));
  await prisma.vehicleModel.createMany({ data: vmData });

  // ---- Suppliers ----
  const supplier1 = await prisma.supplier.create({ data: { code: 'SUP-IDEAL', name: 'Ideal Motors (Pvt) Ltd', contactPerson: 'Rohan De Silva', email: 'sales@idealmotors.lk', phone: '+94112445566', address: 'Colombo 10', rating: 5 } });
  const supplier2 = await prisma.supplier.create({ data: { code: 'SUP-DIMO', name: 'DIMO Auto Parts', contactPerson: 'Priyantha Kumara', email: 'parts@dimo.lk', phone: '+94114798798', address: 'Colombo 14', rating: 4 } });
  await prisma.supplier.create({ data: { code: 'SUP-UNITED', name: 'United Motors Lanka', contactPerson: 'Sanjeewa Alwis', email: 'info@unitedmotors.lk', phone: '+94112301500', address: 'Colombo 08', rating: 4 } });
  await prisma.supplier.create({ data: { code: 'SUP-DPMC', name: 'David Pieris Motor Co.', contactPerson: 'Nuwan Peris', email: 'parts@dpmc.lk', phone: '+94117448448', address: 'Nawinna, Maharagama', rating: 5 } });

  // A received purchase order (adds stock)
  const po = await prisma.purchaseOrder.create({
    data: {
      code: 'PO-000001',
      supplierId: supplier1.id,
      status: 'RECEIVED',
      subtotal: 186000,
      total: 186000,
      orderDate: daysFrom(-20),
      items: {
        create: [
          { inventoryItemId: oil.id, quantity: 20, receivedQuantity: 20, unitCost: 6200, lineTotal: 124000 },
          { inventoryItemId: brakePadFront.id, quantity: 10, receivedQuantity: 10, unitCost: 4200, lineTotal: 42000 },
          { inventoryItemId: sparkPlug.id, quantity: 20, receivedQuantity: 20, unitCost: 950, lineTotal: 19000 },
        ],
      },
      grns: { create: { code: 'GRN-000001', receivedAt: daysFrom(-18) } },
    },
  });
  // A draft/pending purchase order (from supplier2)
  await prisma.purchaseOrder.create({
    data: {
      code: 'PO-000002',
      supplierId: supplier2.id,
      status: 'SENT',
      subtotal: 88000,
      total: 88000,
      orderDate: daysFrom(-3),
      items: { create: [{ inventoryItemId: inv[6].id, quantity: 4, unitCost: 22000, lineTotal: 88000 }] },
    },
  });

  // ---- Customers & Vehicles ----
  type VehSpec = { reg: string; make: string; model: string; variant?: string; year: number; color: string; fuel: 'PETROL' | 'DIESEL' | 'ELECTRIC' | 'HYBRID'; trans: 'AUTOMATIC' | 'MANUAL' | 'CVT'; mileage: number };
  const customerSpecs: {
    first: string; last: string; phone: string; email?: string; city: string; vehicles: VehSpec[];
  }[] = [
    { first: 'Chaminda', last: 'Silva', phone: '+94771234567', email: 'chaminda.silva@gmail.com', city: 'Colombo', vehicles: [{ reg: 'CAB-4521', make: 'Toyota', model: 'Aqua', variant: 'S', year: 2016, color: 'Pearl White', fuel: 'HYBRID', trans: 'CVT', mileage: 92000 }] },
    { first: 'Ishara', last: 'Senanayake', phone: '+94712345678', email: 'ishara.s@yahoo.com', city: 'Dehiwala', vehicles: [{ reg: 'CAR-8890', make: 'Honda', model: 'Vezel', variant: 'Z', year: 2015, color: 'Ruby Red', fuel: 'HYBRID', trans: 'CVT', mileage: 110000 }] },
    { first: 'Pradeep', last: 'Kumara', phone: '+94763456789', city: 'Gampaha', vehicles: [{ reg: 'WP-CAA-1122', make: 'Suzuki', model: 'Wagon R', variant: 'FZ', year: 2017, color: 'Silver', fuel: 'PETROL', trans: 'AUTOMATIC', mileage: 78000 }] },
    { first: 'Nadeesha', last: 'Rathnayake', phone: '+94774567890', email: 'nadeesha.r@gmail.com', city: 'Kandy', vehicles: [{ reg: 'CAP-3345', make: 'Nissan', model: 'Leaf', year: 2018, color: 'Blue', fuel: 'ELECTRIC', trans: 'AUTOMATIC', mileage: 54000 }] },
    { first: 'Bandula', last: 'Weerasinghe', phone: '+94725678901', city: 'Negombo', vehicles: [{ reg: 'CAC-7788', make: 'Toyota', model: 'Prius', variant: 'S', year: 2014, color: 'White', fuel: 'HYBRID', trans: 'CVT', mileage: 138000 }] },
    { first: 'Shanika', last: 'Peris', phone: '+94776789012', email: 'shanika.peris@gmail.com', city: 'Colombo', vehicles: [{ reg: 'CAB-9012', make: 'Suzuki', model: 'Alto', variant: '800', year: 2019, color: 'Superior White', fuel: 'PETROL', trans: 'MANUAL', mileage: 41000 }] },
    { first: 'Ajith', last: 'Kaluarachchi', phone: '+94717890123', city: 'Galle', vehicles: [{ reg: 'GB-5566', make: 'Toyota', model: 'Hiace', variant: 'KDH', year: 2013, color: 'Silver', fuel: 'DIESEL', trans: 'MANUAL', mileage: 205000 }] },
    { first: 'Fathima', last: 'Rizwan', phone: '+94778901234', email: 'fathima.rizwan@hotmail.com', city: 'Colombo', vehicles: [{ reg: 'CAQ-2210', make: 'Honda', model: 'Fit', variant: 'GP5', year: 2016, color: 'Black', fuel: 'HYBRID', trans: 'CVT', mileage: 88000 }] },
    { first: 'Mahesh', last: 'Gunasekara', phone: '+94719012345', city: 'Kurunegala', vehicles: [{ reg: 'NW-4433', make: 'Micro', model: 'Panda', year: 2015, color: 'Red', fuel: 'PETROL', trans: 'MANUAL', mileage: 96000 }] },
    { first: 'Kumari', last: 'Abeywardena', phone: '+94770123456', email: 'kumari.a@gmail.com', city: 'Matara', vehicles: [{ reg: 'CAM-6677', make: 'Toyota', model: 'Axio', variant: 'G', year: 2017, color: 'Pearl White', fuel: 'HYBRID', trans: 'CVT', mileage: 72000 }] },
  ];

  const customers: { id: string; vehicleIds: string[] }[] = [];
  let ci = 0;
  for (const c of customerSpecs) {
    ci += 1;
    const created = await prisma.customer.create({
      data: {
        code: `CUS-${pad(ci)}`,
        firstName: c.first,
        lastName: c.last,
        phone: c.phone,
        email: c.email,
        nic: `${198 + ci}${String(70000000 + ci * 1234567).slice(0, 9)}`,
        loyaltyPoints: ci * 8,
        city: c.city,
        address: `${c.city}, Sri Lanka`,
        vehicles: {
          create: c.vehicles.map((v) => ({
            registrationNumber: v.reg,
            make: v.make,
            model: v.model,
            variant: v.variant,
            year: v.year,
            color: v.color,
            fuelType: v.fuel,
            transmission: v.trans,
            mileage: v.mileage,
          })),
        },
      },
      include: { vehicles: true },
    });
    customers.push({ id: created.id, vehicleIds: created.vehicles.map((v) => v.id) });
    if (ci === 1) {
      await prisma.customerNote.create({
        data: { customerId: created.id, authorId: users['advisor@vsms.local'], body: 'Prefers genuine Toyota parts. Calls before 9 AM.' },
      });
    }
  }

  // ---- Appointments (varied statuses & dates) ----
  const apptPlan: { ci: number; when: Date; status: 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED'; reason: string; mech?: string }[] = [
    { ci: 0, when: daysFrom(0, 9, 30), status: 'CONFIRMED', reason: 'Full service due', mech: mech1.id },
    { ci: 1, when: daysFrom(0, 11, 0), status: 'SCHEDULED', reason: 'Brake noise complaint', mech: mech2.id },
    { ci: 2, when: daysFrom(1, 10, 0), status: 'SCHEDULED', reason: 'A/C not cooling' },
    { ci: 3, when: daysFrom(2, 14, 0), status: 'SCHEDULED', reason: 'Hybrid battery check', mech: mech1.id },
    { ci: 4, when: daysFrom(-2, 9, 0), status: 'COMPLETED', reason: 'Oil change', mech: mech1.id },
    { ci: 5, when: daysFrom(-5, 15, 30), status: 'COMPLETED', reason: 'Wheel alignment', mech: mech2.id },
    { ci: 6, when: daysFrom(-1, 13, 0), status: 'CANCELLED', reason: 'Customer rescheduled' },
  ];
  let ai = 0;
  for (const a of apptPlan) {
    ai += 1;
    const cust = customers[a.ci];
    await prisma.appointment.create({
      data: {
        code: `APT-${pad(ai)}`,
        customerId: cust.id,
        vehicleId: cust.vehicleIds[0],
        branchId: colombo.id,
        mechanicId: a.mech,
        scheduledAt: a.when,
        status: a.status,
        reason: a.reason,
        estimatedMins: 90,
      },
    });
  }

  // ---- Work Orders (with items) + Invoices + Payments ----
  const TAX_RATE = 18; // Sri Lanka VAT

  async function createWorkOrder(opts: {
    idx: number;
    ci: number;
    mechId: string;
    status: 'OPEN' | 'IN_PROGRESS' | 'WAITING_PARTS' | 'QUALITY_CHECK' | 'COMPLETED' | 'DELIVERED';
    complaint: string;
    openedAt: Date;
    items: { type: 'LABOR' | 'PART' | 'SERVICE'; description: string; qty: number; price: number; inventoryItemId?: string; serviceId?: string }[];
    invoice?: { paid: boolean; paidAt?: Date; method?: 'CASH' | 'CARD' | 'BANK_TRANSFER' };
  }): Promise<void> {
    const cust = customers[opts.ci];
    const subtotal = opts.items.reduce((s, it) => s + it.qty * it.price, 0);
    const closed = ['COMPLETED', 'DELIVERED'].includes(opts.status);
    const wo = await prisma.workOrder.create({
      data: {
        code: `WO-${pad(opts.idx)}`,
        customerId: cust.id,
        vehicleId: cust.vehicleIds[0],
        branchId: colombo.id,
        mechanicId: opts.mechId,
        createdById: users['advisor@vsms.local'],
        status: opts.status,
        complaint: opts.complaint,
        openedAt: opts.openedAt,
        closedAt: closed ? opts.openedAt : null,
        subtotal,
        taxAmount: closed ? Math.round(subtotal * TAX_RATE) / 100 : 0,
        total: closed ? subtotal + Math.round(subtotal * TAX_RATE) / 100 : subtotal,
        items: {
          create: opts.items.map((it) => ({
            type: it.type,
            description: it.description,
            quantity: it.qty,
            unitPrice: it.price,
            lineTotal: it.qty * it.price,
            inventoryItemId: it.inventoryItemId,
            serviceId: it.serviceId,
            mechanicId: it.type === 'LABOR' ? opts.mechId : undefined,
          })),
        },
        checklistItems: {
          create: [
            { label: 'Visual inspection', isDone: closed },
            { label: 'Road test', isDone: closed },
            { label: 'Fluid levels checked', isDone: closed },
          ],
        },
      },
    });

    // Consume stock for part lines
    for (const it of opts.items) {
      if (it.type === 'PART' && it.inventoryItemId) {
        await prisma.inventoryItem.update({ where: { id: it.inventoryItemId }, data: { quantity: { decrement: it.qty } } });
        await prisma.stockMovement.create({ data: { inventoryItemId: it.inventoryItemId, type: 'CONSUMPTION', quantity: -it.qty, reference: wo.code } });
      }
    }

    if (opts.invoice) {
      const taxAmount = Math.round(subtotal * TAX_RATE) / 100;
      const total = subtotal + taxAmount;
      const inv = await prisma.invoice.create({
        data: {
          code: `INV-${pad(opts.idx)}`,
          customerId: cust.id,
          workOrderId: wo.id,
          branchId: colombo.id,
          status: opts.invoice.paid ? 'PAID' : 'ISSUED',
          issueDate: opts.openedAt,
          subtotal,
          taxRate: TAX_RATE,
          taxAmount,
          total,
          amountPaid: opts.invoice.paid ? total : 0,
          items: {
            create: opts.items.map((it) => ({ description: it.description, quantity: it.qty, unitPrice: it.price, lineTotal: it.qty * it.price })),
          },
        },
      });
      if (opts.invoice.paid) {
        await prisma.payment.create({
          data: {
            code: `PAY-${pad(opts.idx)}`,
            invoiceId: inv.id,
            method: opts.invoice.method ?? 'CASH',
            status: 'COMPLETED',
            amount: total,
            paidAt: opts.invoice.paidAt ?? opts.openedAt,
          },
        });
      }
    }
  }

  // Historical, paid work orders spread across months (drives revenue trend)
  await createWorkOrder({
    idx: 1, ci: 0, mechId: mech1.id, status: 'DELIVERED', complaint: 'Routine full service', openedAt: monthsAgo(4, 8),
    items: [
      { type: 'SERVICE', description: 'Full Service (Minor)', qty: 1, price: 12500, serviceId: svc[0].id },
      { type: 'PART', description: 'Engine Oil 5W-30 (4L)', qty: 1, price: 8500, inventoryItemId: oil.id },
      { type: 'PART', description: 'Oil Filter (Toyota)', qty: 1, price: 1150, inventoryItemId: oilFilter.id },
    ],
    invoice: { paid: true, paidAt: monthsAgo(4, 8), method: 'CARD' },
  });
  await createWorkOrder({
    idx: 2, ci: 4, mechId: mech2.id, status: 'DELIVERED', complaint: 'Front brakes worn', openedAt: monthsAgo(3, 12),
    items: [
      { type: 'SERVICE', description: 'Brake Pad Replacement', qty: 1, price: 6500, serviceId: svc[2].id },
      { type: 'PART', description: 'Brake Pad Set (Front)', qty: 1, price: 6800, inventoryItemId: brakePadFront.id },
      { type: 'LABOR', description: 'Brake bleeding & adjustment', qty: 1, price: 2000 },
    ],
    invoice: { paid: true, paidAt: monthsAgo(3, 12), method: 'CASH' },
  });
  await createWorkOrder({
    idx: 3, ci: 7, mechId: mech3.id, status: 'DELIVERED', complaint: 'A/C weak cooling', openedAt: monthsAgo(2, 20),
    items: [
      { type: 'SERVICE', description: 'A/C Service & Gas Refill', qty: 1, price: 8500, serviceId: svc[4].id },
      { type: 'PART', description: 'A/C Gas R134a', qty: 2, price: 4500, inventoryItemId: inv[9].id },
    ],
    invoice: { paid: true, paidAt: monthsAgo(2, 20), method: 'BANK_TRANSFER' },
  });
  await createWorkOrder({
    idx: 4, ci: 1, mechId: mech1.id, status: 'DELIVERED', complaint: 'Hybrid warning light', openedAt: monthsAgo(1, 8),
    items: [
      { type: 'SERVICE', description: 'Hybrid Battery Health Check', qty: 1, price: 5500, serviceId: svc[5].id },
      { type: 'LABOR', description: 'Battery cell balancing', qty: 2, price: 1500 },
    ],
    invoice: { paid: true, paidAt: monthsAgo(1, 8), method: 'CARD' },
  });
  await createWorkOrder({
    idx: 5, ci: 9, mechId: mech1.id, status: 'DELIVERED', complaint: 'Oil change & filter', openedAt: daysFrom(-2, 9),
    items: [
      { type: 'SERVICE', description: 'Engine Oil Change', qty: 1, price: 4500, serviceId: svc[1].id },
      { type: 'PART', description: 'Engine Oil 5W-30 (4L)', qty: 1, price: 8500, inventoryItemId: oil.id },
      { type: 'PART', description: 'Oil Filter (Toyota)', qty: 1, price: 1150, inventoryItemId: oilFilter.id },
    ],
    invoice: { paid: true, paidAt: daysFrom(-2, 10), method: 'CASH' },
  });

  // Currently-open work orders (in progress)
  await createWorkOrder({
    idx: 6, ci: 5, mechId: mech2.id, status: 'IN_PROGRESS', complaint: 'Front suspension knocking', openedAt: daysFrom(0, 9),
    items: [
      { type: 'PART', description: 'Shock Absorber (Front)', qty: 2, price: 11500, inventoryItemId: inv[10].id },
      { type: 'LABOR', description: 'Suspension replacement labour', qty: 3, price: 1500 },
    ],
  });
  await createWorkOrder({
    idx: 7, ci: 2, mechId: mech1.id, status: 'WAITING_PARTS', complaint: 'Engine misfire', openedAt: daysFrom(-1, 14),
    items: [
      { type: 'PART', description: 'Iridium Spark Plug', qty: 4, price: 1750, inventoryItemId: sparkPlug.id },
      { type: 'LABOR', description: 'Diagnostics', qty: 1, price: 2500 },
    ],
  });
  await createWorkOrder({
    idx: 8, ci: 3, mechId: mech1.id, status: 'QUALITY_CHECK', complaint: 'Pre-delivery inspection', openedAt: daysFrom(0, 8),
    items: [{ type: 'SERVICE', description: 'Pre-Purchase Inspection', qty: 1, price: 6000, serviceId: svc[6].id }],
  });

  // ---- Assign bays to active work orders ----
  await prisma.workOrder.update({ where: { code: 'WO-006' }, data: { bayId: bays[2].id } });
  await prisma.workOrder.update({ where: { code: 'WO-007' }, data: { bayId: bays[1].id } });
  await prisma.workOrder.update({ where: { code: 'WO-008' }, data: { bayId: bays[0].id } });

  // ---- Vehicle insurance (sample) ----
  await prisma.vehicle.update({
    where: { registrationNumber: 'CAB-4521' },
    data: { insuranceProvider: 'Sri Lanka Insurance (SLIC)', insurancePolicyNo: 'SLIC-2024-778812', insuranceExpiry: daysFrom(120) },
  });
  await prisma.vehicle.update({
    where: { registrationNumber: 'CAR-8890' },
    data: { insuranceProvider: 'Ceylinco Insurance', insurancePolicyNo: 'CEY-2024-441290', insuranceExpiry: daysFrom(45) },
  });

  // ---- Inspections ----
  const insp = await prisma.inspection.create({
    data: {
      code: 'INS-001',
      vehicleId: customers[3].vehicleIds[0],
      status: 'APPROVED',
      odometer: 54000,
      summary: 'Overall good condition. Minor tyre wear on front-left.',
      approvedById: users['manager@vsms.local'],
      approvedAt: daysFrom(-1),
      items: {
        create: [
          { category: 'Brakes', label: 'Front brake pads', result: 'PASS' },
          { category: 'Tyres', label: 'Front-left tyre tread', result: 'ADVISORY', notes: 'Replace within 5,000 km' },
          { category: 'Lights', label: 'Headlamps & indicators', result: 'PASS' },
          { category: 'Battery', label: 'Hybrid battery health', result: 'PASS' },
        ],
      },
    },
  });
  await prisma.inspectionPhoto.create({ data: { inspectionId: insp.id, filePath: '/uploads/inspections/ins-001-front.jpg', caption: 'Front-left tyre', markerX: 0.25, markerY: 0.7 } });

  await prisma.inspection.create({
    data: {
      code: 'INS-002',
      vehicleId: customers[6].vehicleIds[0],
      status: 'SUBMITTED',
      odometer: 205000,
      summary: 'Commercial van inspection pending manager approval.',
      items: {
        create: [
          { category: 'Engine', label: 'Diesel injector condition', result: 'ADVISORY', notes: 'Service recommended' },
          { category: 'Suspension', label: 'Rear leaf springs', result: 'PASS' },
        ],
      },
    },
  });

  // ---- Warranties ----
  await prisma.warranty.create({
    data: {
      code: 'WTY-001',
      type: 'SERVICE',
      customerId: customers[0].id,
      vehicleId: customers[0].vehicleIds[0],
      description: '12-month warranty on full service labour',
      startDate: monthsAgo(1, 8),
      expiryDate: daysFrom(300),
    },
  });
  await prisma.warranty.create({
    data: {
      code: 'WTY-002',
      type: 'PART',
      customerId: customers[4].id,
      vehicleId: customers[4].vehicleIds[0],
      description: '6-month warranty on front brake pad set',
      startDate: monthsAgo(3, 12),
      expiryDate: daysFrom(20),
    },
  });

  // ---- A supplier payment ----
  await prisma.supplierPayment.create({
    data: { code: 'SPY-001', supplierId: supplier1.id, amount: 120000, method: 'BANK_TRANSFER', reference: 'Settlement for PO-000001' },
  });

  // ---- Customer engagement (reminders + communications) ----
  await prisma.customerReminder.createMany({
    data: [
      { customerId: customers[0].id, title: 'Next service due — courtesy call', dueDate: daysFrom(7), status: 'PENDING' },
      { customerId: customers[3].id, title: 'Hybrid battery follow-up', dueDate: daysFrom(2), status: 'PENDING' },
      { customerId: customers[5].id, title: 'Insurance renewal reminder', dueDate: daysFrom(-1), status: 'DONE' },
    ],
  });
  await prisma.communicationLog.createMany({
    data: [
      { customerId: customers[0].id, channel: 'CALL', direction: 'OUTBOUND', subject: 'Service reminder', body: 'Called to confirm today’s full service appointment.' },
      { customerId: customers[1].id, channel: 'WHATSAPP', direction: 'INBOUND', body: 'Customer asked for a quote on brake pads.' },
      { customerId: customers[3].id, channel: 'SMS', direction: 'OUTBOUND', body: 'Your vehicle inspection report is ready for collection.' },
    ],
  });

  // ---- Service package ----
  await prisma.servicePackage.create({
    data: {
      code: 'PKG-FULL',
      name: 'Complete Care Package',
      description: 'Full service, oil change and brake inspection bundle',
      price: 21000,
      items: {
        create: [
          { serviceId: svc[0].id, quantity: 1 },
          { serviceId: svc[1].id, quantity: 1 },
          { serviceId: svc[2].id, quantity: 1 },
        ],
      },
    },
  });

  // ---- Employee commission + attendance ----
  await prisma.user.update({ where: { email: 'cashier@vsms.local' }, data: { commissionRate: 2 } });
  await prisma.user.update({ where: { email: 'advisor@vsms.local' }, data: { commissionRate: 1.5 } });
  await prisma.staffAttendance.createMany({
    data: [
      { userId: users['cashier@vsms.local'], date: daysFrom(0, 0, 0), status: 'PRESENT', checkIn: daysFrom(0, 8, 45) },
      { userId: users['advisor@vsms.local'], date: daysFrom(0, 0, 0), status: 'PRESENT', checkIn: daysFrom(0, 8, 30) },
      { userId: users['manager@vsms.local'], date: daysFrom(0, 0, 0), status: 'PRESENT', checkIn: daysFrom(0, 8, 0) },
    ],
  });
  await prisma.shift.create({
    data: { userId: users['cashier@vsms.local'], date: daysFrom(0, 0, 0), startTime: '09:00', endTime: '17:00' },
  });

  // ---- Accounting ledger (income + expenses) ----
  await prisma.ledgerEntry.createMany({
    data: [
      { type: 'INCOME', category: 'Service Revenue', description: 'Workshop service income (Aug)', amount: 91568, reference: 'Monthly' },
      { type: 'EXPENSE', category: 'Rent', description: 'Workshop rent — August', amount: 45000 },
      { type: 'EXPENSE', category: 'Utilities', description: 'Electricity & water', amount: 18500 },
      { type: 'EXPENSE', category: 'Salaries', description: 'Staff salaries — August', amount: 32000 },
    ],
  });

  // ---- Promotions / coupons ----
  await prisma.promotion.createMany({
    data: [
      { code: 'NEWYEAR10', name: 'New Year 10% Off', type: 'PERCENTAGE', value: 10, minPurchase: 5000, usageLimit: 100, usedCount: 8 },
      { code: 'SERVICE500', name: 'Rs 500 Off Service', type: 'FIXED', value: 500, minPurchase: 3000, usedCount: 3 },
      { code: 'HYBRID15', name: 'Hybrid Service 15%', type: 'PERCENTAGE', value: 15, minPurchase: 8000, usageLimit: 50, usedCount: 0 },
    ],
  });

  // ---- A few notifications ----
  await prisma.notification.createMany({
    data: [
      { channel: 'IN_APP', status: 'SENT', event: 'LOW_STOCK', title: 'Low stock alert', body: 'Brake Pad Set (Front) is below reorder level (8/12).' },
      { channel: 'IN_APP', status: 'SENT', event: 'APPOINTMENT_REMINDER', title: 'Appointment today', body: 'Chaminda Silva — Full service at 9:30 AM.' },
      { channel: 'IN_APP', status: 'PENDING', event: 'WORK_ORDER_COMPLETED', title: 'Work order ready', body: 'WO-008 passed quality check and is ready for delivery.' },
    ],
  });

  const [custCount, woCount, invCount, payAgg] = await prisma.$transaction([
    prisma.customer.count(),
    prisma.workOrder.count(),
    prisma.invoice.count(),
    prisma.payment.aggregate({ _sum: { amount: true } }),
  ]);

  console.log('Seed complete.');
  console.log(`  Customers: ${custCount} | Work orders: ${woCount} | Invoices: ${invCount}`);
  console.log(`  Total recorded revenue: Rs ${Number(payAgg._sum.amount ?? 0).toLocaleString('en-LK')}`);
  console.log('Login: admin@vsms.local / Admin@123 (also manager@, advisor@, mechanic@, cashier@, inventory@)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
