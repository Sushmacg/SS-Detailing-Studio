/**
 * SS Detailing Studio - Application Types & Contracts
 */

export type UserRole = "admin" | "customer";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  createdAt: string;
  isOfflineFallback?: boolean;
}

export type ServiceType =
  | "PPF"
  | "Car Wash"
  | "Detailing"
  | "Ceramic Coating"
  | "Window Tinting"
  | "Other";

export type BookingStatus = "pending" | "confirmed" | "completed" | "cancelled";

export type PaymentStatus = "unpaid" | "paid" | "refunded";

export interface Appointment {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  carMake: string;
  carModel: string;
  carYear: number;
  licensePlate: string;
  serviceType: ServiceType;
  appointmentDate: string;
  status: BookingStatus;
  price: number;
  paymentStatus: PaymentStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceRecord {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  carMake: string;
  carModel: string;
  carYear: number;
  licensePlate: string;
  serviceType: ServiceType;
  completedDate: string;
  price: number;
  paymentStatus: "paid" | "refunded";
  notes?: string;
  technician?: string;
  createdAt: string;
}

export type InventoryCategory =
  | "PPF"
  | "Chemicals"
  | "Microfibers"
  | "Equipment"
  | "Accessories";

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  quantity: number;
  minQuantity: number;
  unit: string;
  pricePerUnit: number;
  lastRestockedAt?: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  message: string;
  type: "booking" | "inventory" | "payment" | "system";
  read: boolean;
  createdAt: string;
}
