export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface Paginated<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface Customer {
  id: string;
  code: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  phone: string;
  nic?: string | null;
  city?: string | null;
  loyaltyPoints: number;
  isActive: boolean;
  createdAt: string;
  _count?: { vehicles: number; workOrders: number };
}

export interface Vehicle {
  id: string;
  registrationNumber: string;
  make: string;
  model: string;
  year?: number | null;
  fuelType: string;
  mileage: number;
  isActive?: boolean;
  customer?: { firstName: string; lastName: string; phone: string };
}

export interface WorkOrder {
  id: string;
  code: string;
  status: string;
  total: string;
  createdAt: string;
  customer?: { firstName: string; lastName: string };
  vehicle?: { registrationNumber: string; make: string; model: string };
}

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  partNumber?: string | null;
  oemNumber?: string | null;
  /** Which vehicles the part fits. */
  vehicleType?: string | null;
  vehicleBrand?: string | null;
  /** What the part is and who makes it. */
  itemType?: string | null;
  itemBrand?: string | null;
  quantity: number;
  reorderLevel: number;
  costPrice: string;
  sellPrice: string;
  isActive?: boolean;
}

export interface Invoice {
  id: string;
  code: string;
  status: string;
  total: string;
  amountPaid: string;
  createdAt: string;
  customer?: { firstName: string; lastName: string };
}

export interface DashboardKpis {
  dailyRevenue: number;
  monthlyRevenue: number;
  vehiclesServicedThisMonth: number;
  openWorkOrders: number;
  lowStockItems: number;
  newCustomersThisMonth: number;
}

export interface RevenuePoint {
  month: string;
  total: number;
}

export interface WorkOrderStatusPoint {
  status: string;
  count: number;
}

export interface ThroughputPoint {
  date: string;
  started: number;
  completed: number;
}

export interface TopMechanicPoint {
  mechanicId: string | null;
  name: string;
  completed: number;
}
