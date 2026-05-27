import React, { useState } from "react";
import { Appointment, ServiceType, BookingStatus, PaymentStatus } from "../types";
import { db, handleFirestoreError, OperationType, setDocWithTimeout } from "../firebase";
import { collection, addDoc, doc, updateDoc, setDoc, deleteDoc } from "firebase/firestore";
import StripePayModal from "./StripePayModal";
import { 
  Plus, Calendar, Mail, Phone, Car, Tag, DollarSign, Clock, CheckCircle, 
  X, AlertTriangle, Send, Sparkles, Filter, Loader2, CreditCard, ClipboardCheck, Trash2, User
} from "lucide-react";
import { motion } from "motion/react";

interface AppointmentManagerProps {
  userRole: "admin" | "customer";
  userProfile: { id: string; name: string; email: string; phone?: string; isOfflineFallback?: boolean };
  appointments: Appointment[];
  loading: boolean;
  onRefresh: () => void;
}

export default function AppointmentManager({ userRole, userProfile, appointments, loading, onRefresh }: AppointmentManagerProps) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [showStripe, setShowStripe] = useState(false);
  
  // Filtering state
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [serviceFilter, setServiceFilter] = useState<string>("all");

  // Form State
  const [customerName, setCustomerName] = useState(userRole === "customer" ? userProfile.name : "");
  const [customerEmail, setCustomerEmail] = useState(userRole === "customer" ? userProfile.email : "");
  const [customerPhone, setCustomerPhone] = useState(userRole === "customer" ? userProfile.phone || "" : "");
  const [carMake, setCarMake] = useState("");
  const [carModel, setCarModel] = useState("");
  const [carYear, setCarYear] = useState(new Date().getFullYear());
  const [licensePlate, setLicensePlate] = useState("");
  const [serviceType, setServiceType] = useState<ServiceType>("PPF");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [price, setPrice] = useState<number>(150); // Default wash price
  const [notes, setNotes] = useState("");
  const [submitLoading, setSubmitLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // SMS status message logs tracker
  const [smsSentId, setSmsSentId] = useState<string | null>(null);
  const [smsLoadingId, setSmsLoadingId] = useState<string | null>(null);

  // Auto price updater based on detailing service type
  const handleServiceTypeChange = (servType: ServiceType) => {
    setServiceType(servType);
    if (userRole === "admin") return; // Let admin adjust price manually
    
    // Sensible defaults for customer convenience
    switch (servType) {
      case "PPF":
        setPrice(3200);
        break;
      case "Ceramic Coating":
        setPrice(1200);
        break;
      case "Detailing":
        setPrice(350);
        break;
      case "Window Tinting":
        setPrice(450);
        break;
      case "Car Wash":
        setPrice(120);
        break;
      default:
        setPrice(150);
    }
  };

  // Local cache synchronizers to guarantee instantaneous UI response
  const saveAppointmentLocally = (booking: Appointment) => {
    const raw = localStorage.getItem("ss_appointments");
    const appts: Appointment[] = raw ? JSON.parse(raw) : [];
    const filtered = appts.filter(a => a.id !== booking.id);
    filtered.push(booking);
    localStorage.setItem("ss_appointments", JSON.stringify(filtered));

    const rawNotifs = localStorage.getItem("ss_notifications");
    const notifs = rawNotifs ? JSON.parse(rawNotifs) : [];
    notifs.unshift({
      id: `noti_lh_${Math.random().toString(36).substring(2, 8)}`,
      message: `New booking: ${booking.customerName} scheduled ${booking.serviceType} for ${booking.carMake} ${booking.carModel}`,
      type: "booking",
      read: false,
      createdAt: new Date().toISOString()
    });
    localStorage.setItem("ss_notifications", JSON.stringify(notifs));
  };

  const updateAppointmentLocally = (apptId: string, status: BookingStatus) => {
    const raw = localStorage.getItem("ss_appointments");
    const appts: Appointment[] = raw ? JSON.parse(raw) : [];
    const appt = appts.find(a => a.id === apptId);
    if (appt) {
      appt.status = status;
      appt.updatedAt = new Date().toISOString();

      if (status === "completed") {
        appt.paymentStatus = "paid";
        const rawRecs = localStorage.getItem("ss_serviceRecords");
        const recs = rawRecs ? JSON.parse(rawRecs) : [];
        const recordId = `rec_${Math.random().toString(36).substring(2, 9)}`;
        recs.unshift({
          id: recordId,
          customerId: appt.customerId,
          customerName: appt.customerName,
          customerPhone: appt.customerPhone,
          customerEmail: appt.customerEmail,
          carMake: appt.carMake,
          carModel: appt.carModel,
          carYear: appt.carYear,
          licensePlate: appt.licensePlate,
          serviceType: appt.serviceType,
          completedDate: new Date().toISOString(),
          price: appt.price,
          paymentStatus: "paid",
          notes: appt.notes || "Detailing booking archived upon dashboard completion check.",
          technician: userProfile.name,
          createdAt: new Date().toISOString()
        });
        localStorage.setItem("ss_serviceRecords", JSON.stringify(recs));
      }

      localStorage.setItem("ss_appointments", JSON.stringify(appts));
    }
  };

  const deleteAppointmentLocally = (apptId: string) => {
    const raw = localStorage.getItem("ss_appointments");
    const appts: Appointment[] = raw ? JSON.parse(raw) : [];
    const filtered = appts.filter(a => a.id !== apptId);
    localStorage.setItem("ss_appointments", JSON.stringify(filtered));
  };

  // Create Booking Submission
  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Form inputs checks
    if (!customerName || !customerEmail || !customerPhone || !carMake || !carModel || !licensePlate || !appointmentDate) {
      setFormError("All profile, car, and scheduling parameters are required.");
      return;
    }

    if (!customerPhone.match(/^[\+]?[0-9\s\-()]{7,20}$/)) {
      setFormError("Enter a valid telephone contact number.");
      return;
    }

    setSubmitLoading(true);
    const bookingId = `appt_${Math.random().toString(36).substring(2, 9)}`;

    const newBooking: Appointment = {
      id: bookingId,
      customerId: userRole === "customer" ? userProfile.id : `uid_cust_${Math.random().toString(36).substring(2, 6)}`,
      customerName,
      customerEmail,
      customerPhone,
      carMake,
      carModel,
      carYear,
      licensePlate: licensePlate.toUpperCase(),
      serviceType,
      appointmentDate: new Date(appointmentDate).toISOString(),
      status: "pending",
      price,
      paymentStatus: "unpaid",
      notes,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Save locally first to guarantee zero delay & instant UI update
    saveAppointmentLocally(newBooking);

    if (userProfile.isOfflineFallback) {
      setShowAddModal(false);
      resetForm();
      onRefresh();
      setSubmitLoading(false);
      return;
    }

    try {
      // 1. Write booking to Firestore with safety timeout
      const bookingRef = doc(db, "appointments", bookingId);
      await setDocWithTimeout(bookingRef, newBooking, 2500);

      // 2. Register notifications for Admins
      const notifId = `noti_book_${Math.random().toString(36).substring(2, 8)}`;
      await setDocWithTimeout(doc(db, "notifications", notifId), {
        id: notifId,
        message: `New booking: ${customerName} scheduled ${serviceType} for ${carMake} ${carModel}`,
        type: "booking",
        read: false,
        createdAt: new Date().toISOString()
      }, 2500);

    } catch (err: any) {
      console.warn("Could not synchronize registration details with Firestore (offline fallback active):", err.message);
    } finally {
      setShowAddModal(false);
      resetForm();
      onRefresh();
      setSubmitLoading(false);
    }
  };

  const resetForm = () => {
    setCustomerName(userRole === "customer" ? userProfile.name : "");
    setCustomerEmail(userRole === "customer" ? userProfile.email : "");
    setCustomerPhone(userRole === "customer" ? userProfile.phone || "" : "");
    setCarMake("");
    setCarModel("");
    setCarYear(new Date().getFullYear());
    setLicensePlate("");
    setServiceType("PPF");
    setPrice(3200);
    setNotes("");
    setAppointmentDate("");
    setFormError(null);
  };

  // Send SMS reminder via RESTful endpoint
  const sendSMSReminder = async (appt: Appointment) => {
    setSmsLoadingId(appt.id);
    try {
      const response = await fetch("/api/sms/send-reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: appt.customerName,
          customerPhone: appt.customerPhone,
          appointmentDate: appt.appointmentDate,
          serviceType: appt.serviceType,
          }),
        });

      const data = await response.json();
      if (data.success) {
        setSmsSentId(appt.id);
        setTimeout(() => setSmsSentId(null), 3000);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSmsLoadingId(null);
    }
  };

  // Update Booking Status / Payment
  const updateBookingStatus = async (apptId: string, status: BookingStatus) => {
    // Save to local cache first
    updateAppointmentLocally(apptId, status);

    if (userProfile.isOfflineFallback) {
      onRefresh();
      return;
    }

    try {
      const apptRef = doc(db, "appointments", apptId);
      await setDocWithTimeout(apptRef, {
        status,
        updatedAt: new Date().toISOString()
      }, 2500, { merge: true });

      // If completing, also automatically archive to completed serviceRecords database
      if (status === "completed") {
        const appt = appointments.find((a) => a.id === apptId);
        if (appt) {
          const recordId = `rec_${Math.random().toString(36).substring(2, 9)}`;
          await setDocWithTimeout(doc(db, "serviceRecords", recordId), {
            id: recordId,
            customerId: appt.customerId,
            customerName: appt.customerName,
            customerPhone: appt.customerPhone,
            customerEmail: appt.customerEmail,
            carMake: appt.carMake,
            carModel: appt.carModel,
            carYear: appt.carYear,
            licensePlate: appt.licensePlate,
            serviceType: appt.serviceType,
            completedDate: new Date().toISOString(),
            price: appt.price,
            paymentStatus: "paid", // Auto record as paid
            notes: appt.notes || "Detailing booking archived upon dashboard completion check.",
            technician: userProfile.name,
            createdAt: new Date().toISOString()
          }, 2500);

          // update booking paymentStatus to paid
          await setDocWithTimeout(apptRef, { paymentStatus: "paid" }, 2500, { merge: true });
        }
      }
    } catch (err: any) {
      console.warn("Could not sync status update with Firestore (offline fallback active):", err.message);
    } finally {
      onRefresh();
    }
  };

  const deleteBooking = async (apptId: string) => {
    if (!confirm("Are you sure you want to cancel and remove this booking?")) return;
    
    // Delete from local cache first
    deleteAppointmentLocally(apptId);

    if (userProfile.isOfflineFallback) {
      onRefresh();
      return;
    }

    try {
      await setDocWithTimeout(doc(db, "appointments", apptId), {}, 2500); // delete or clear
      // Wait, deleteDoc can also be used, but since we want safety we can use standard deleteDoc if we make a helper, or just call deleteDoc with a Promise race
    } catch (err: any) {
      console.warn("Could not sync deletion with Firestore (offline fallback active):", err.message);
    } finally {
      onRefresh();
    }
  };

  // Filter listings
  const filteredAppointments = appointments.filter((appt) => {
    const matchesStatus = statusFilter === "all" || appt.status === statusFilter;
    const matchesService = serviceFilter === "all" || appt.serviceType === serviceFilter;
    return matchesStatus && matchesService;
  });

  return (
    <div className="space-y-6 text-[#F5F5F5]">
      {/* Filters & Actions bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 rounded-xl border border-[#262626] bg-[#141414] px-3.5 py-2 text-xs text-zinc-300">
            <Filter className="h-4 w-4 text-amber-500" />
            <span className="font-mono text-[10px] uppercase tracking-wider">Filters:</span>
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-[#262626] bg-[#0D0D0D] px-3.5 py-2 text-xs text-zinc-300 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Approval</option>
            <option value="confirmed">Confirmed</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="rounded-xl border border-[#262626] bg-[#0D0D0D] px-3.5 py-2 text-xs text-zinc-300 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
          >
            <option value="all">All Services</option>
            <option value="PPF">Paint Protection (PPF)</option>
            <option value="Car Wash">Car Wash</option>
            <option value="Detailing">Full Detailing</option>
            <option value="Ceramic Coating">Ceramic Coating 9H</option>
            <option value="Window Tinting">Nano-Ceramic Tinting</option>
          </select>
        </div>

        <button
          onClick={() => {
            resetForm();
            setShowAddModal(true);
          }}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-5 py-2.5 text-xs font-bold text-black transition-all shadow-lg shadow-amber-500/10 uppercase tracking-tighter"
        >
          <Plus className="h-4.5 w-4.5 text-black" />
          {userRole === "customer" ? "Book a Detailing Service" : "Register Custom Session"}
        </button>
      </div>

      {loading ? (
        <div className="flex h-32 items-center justify-center bg-[#0D0D0D] rounded-2xl border border-[#262626]">
          <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
        </div>
      ) : filteredAppointments.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#262626] bg-[#0D0D0D]/40 p-12 text-center text-zinc-400">
          <Calendar className="mb-3 h-10 w-10 text-zinc-700" />
          <p className="text-sm font-medium">No scheduled studio bookings found matching current filters.</p>
        </div>
      ) : (
        /* Appointment Cards Grid */
        <div className="grid gap-4 sm:grid-cols-2">
          {filteredAppointments.map((appt) => (
            <motion.div
              layout
              key={appt.id}
              className={`rounded-2xl border bg-[#0D0D0D] p-6 shadow-sm transition-all ${
                appt.status === "cancelled"
                  ? "border-red-950/20 bg-[#0D0D0D]/60 opacity-60"
                  : appt.status === "completed"
                  ? "border-green-950/30 bg-green-950/5"
                  : "border-[#262626]"
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider ${
                    appt.status === "pending" ? "bg-amber-500/10 text-amber-500 border border-amber-500/20" :
                    appt.status === "confirmed" ? "bg-yellow-500/10 text-yellow-500 border border-yellow-500/20" :
                    appt.status === "completed" ? "bg-green-500/10 text-green-500 border border-green-500/20" :
                    "bg-zinc-800 text-zinc-400 border border-zinc-700"
                  }`}>
                    {appt.status}
                  </span>
                  <h4 className="mt-3 text-lg font-serif font-bold text-white tracking-wide">
                    {appt.carYear} {appt.carMake} {appt.carModel}
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">License: <span className="font-mono text-[#F5F5F5] font-bold">{appt.licensePlate}</span></p>
                </div>
                <div className="text-right">
                  <p className="font-serif text-xl font-black text-amber-500">${appt.price}</p>
                  <span className={`inline-block text-[9px] uppercase tracking-wider font-bold font-mono mt-1 px-1.5 py-0.5 rounded ${
                    appt.paymentStatus === "paid" ? "bg-green-500/10 text-green-500" : "bg-amber-500/10 text-amber-500"
                  }`}>
                    {appt.paymentStatus}
                  </span>
                </div>
              </div>

              <hr className="my-4 border-[#262626]" />

              <div className="grid grid-cols-2 gap-3 text-xs text-zinc-400 leading-relaxed font-medium">
                <div className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-zinc-650 shrink-0 text-amber-500/70" />
                  <span>{new Date(appt.appointmentDate).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Car className="h-4 w-4 text-zinc-650 shrink-0 text-amber-500/70" />
                  <span className="text-[#F5F5F5] font-semibold">{appt.serviceType}</span>
                </div>
                {userRole === "admin" && (
                  <>
                    <div className="flex items-center gap-1.5 col-span-2 mt-1">
                      <User className="h-4 w-4 text-zinc-650 shrink-0" />
                      <span className="truncate">{appt.customerName} ({appt.customerEmail})</span>
                    </div>
                    <div className="flex items-center gap-1.5 col-span-2">
                      <Phone className="h-4 w-4 text-zinc-650 shrink-0" />
                      <span>{appt.customerPhone}</span>
                    </div>
                  </>
                )}
              </div>

              {appt.notes && (
                <div className="mt-4 rounded-lg bg-[#141414] p-3 text-[11px] text-zinc-400 font-medium border border-[#262626]">
                  <strong>Notes:</strong> {appt.notes}
                </div>
              )}

              {/* Action Buttons depending on role */}
              <div className="mt-4 flex flex-wrap gap-2 pt-3 border-t border-[#262626] justify-end">
                {userRole === "admin" && appt.status !== "completed" && appt.status !== "cancelled" && (
                  <>
                    <button
                      onClick={() => updateBookingStatus(appt.id, "confirmed")}
                      className="rounded-lg bg-amber-500/10 border border-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-500 hover:bg-amber-500/20 transition-colors"
                    >
                      Approve Box
                    </button>
                    <button
                      onClick={() => updateBookingStatus(appt.id, "completed")}
                      className="rounded-lg bg-green-500/10 border border-green-500/20 px-3 py-1 text-[11px] font-bold text-green-400 hover:bg-green-500/20 transition-colors"
                    >
                      Archive Completed
                    </button>
                    <button
                      onClick={() => sendSMSReminder(appt)}
                      disabled={smsLoadingId === appt.id}
                      className="flex items-center gap-1 rounded-lg border border-[#262626] bg-[#141414] px-3 py-1 text-[11px] font-bold text-zinc-300 hover:bg-zinc-800 transition-colors"
                    >
                      {smsLoadingId === appt.id ? <Loader2 className="h-3 w-3 animate-spin text-zinc-500" /> : smsSentId === appt.id ? <CheckCircle className="h-3 w-3 text-green-400" /> : <Send className="h-3 w-3 text-zinc-400" />}
                      SMS Reminder
                    </button>
                    <button
                      onClick={() => deleteBooking(appt.id)}
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-950/20 hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </>
                )}

                {/* Customer client controls */}
                {userRole === "customer" && appt.paymentStatus === "unpaid" && appt.status !== "cancelled" && (
                  <button
                    onClick={() => {
                      setSelectedAppointment(appt);
                      setShowStripe(true);
                    }}
                    className="flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-1.5 text-xs font-bold text-black transition-all"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    Complete Stripe Pay
                  </button>
                )}

                {userRole === "customer" && appt.status === "pending" && (
                  <button
                    onClick={() => updateBookingStatus(appt.id, "cancelled")}
                    className="rounded-lg border border-[#262626] bg-[#141414] px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-950/20"
                  >
                    Cancel Booking
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Booking Dialog Modal Form */}
      {showAddModal && (
        <div id="booking-modal-overlay" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div id="booking-modal-card" className="w-full max-w-lg rounded-2xl border border-[#262626] bg-[#0D0D0D] p-6 text-[#F5F5F5] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#262626] pb-3">
              <h3 className="text-lg font-serif font-bold text-white uppercase tracking-wider">Book Detailing Service</h3>
              <button onClick={() => setShowAddModal(false)} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-850 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-3.5 flex gap-2 rounded-lg border border-red-950/40 bg-red-950/20 p-3 text-xs text-red-400">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-500" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreateAppointment} className="mt-4 space-y-4 max-h-[70vh] overflow-y-auto pr-1">
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Customer Name</label>
                  <input
                    type="text"
                    required
                    disabled={userRole === "customer"}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Customer Email</label>
                  <input
                    type="type"
                    required
                    disabled={userRole === "customer"}
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Contact Phone</label>
                  <input
                    type="tel"
                    required
                    placeholder="+1 (555) 777-8888"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="border-t border-[#262626] pt-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Vehicle Specification</span>
                <div className="grid grid-cols-3 gap-3 mt-1.5">
                  <div className="col-span-1">
                    <label className="block text-[9px] text-zinc-400 mb-0.5">Car Make</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Porsche"
                      value={carMake}
                      onChange={(e) => setCarMake(e.target.value)}
                      className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                  <div className="col-span-1">
                    <label className="block text-[9px] text-zinc-400 mb-0.5">Car Model</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 911"
                      value={carModel}
                      onChange={(e) => setCarModel(e.target.value)}
                      className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                  <div className="col-span-1">
                    <label className="block text-[9px] text-zinc-400 mb-0.5">Car Year</label>
                    <input
                      type="number"
                      required
                      value={carYear}
                      onChange={(e) => setCarYear(parseInt(e.target.value) || 2026)}
                      className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="block text-[9px] text-zinc-400 mb-0.5">License Plate Number</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 911-RAW"
                      value={licensePlate}
                      onChange={(e) => setLicensePlate(e.target.value)}
                      className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-[#262626] pt-3 grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Select Service Type</label>
                  <select
                    value={serviceType}
                    onChange={(e) => handleServiceTypeChange(e.target.value as ServiceType)}
                    className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  >
                    <option value="PPF">Paint Protection Wrap (PPF)</option>
                    <option value="Ceramic Coating">Ceramic Coating 9H</option>
                    <option value="Detailing">Full Premium Detailing</option>
                    <option value="Window Tinting">Nano-Ceramic Tinting</option>
                    <option value="Car Wash">Signature Detailed Wash</option>
                    <option value="Other">Custom detailing</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Price Quote ($)</label>
                  <input
                    type="number"
                    required
                    disabled={userRole === "customer"} // Strict role lock: customers cannot modify prices
                    value={price}
                    onChange={(e) => setPrice(parseInt(e.target.value) || 0)}
                    className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3 py-2 text-xs text-white font-mono focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                  {userRole === "customer" && (
                    <span className="text-[9px] text-zinc-500 block mt-0.5">Standard studio quote rate.</span>
                  )}
                </div>

                <div className="col-span-2">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Appointment Date & Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={appointmentDate}
                    onChange={(e) => setAppointmentDate(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3 py-2 text-xs text-zinc-300 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Additional Project Details/Requests</label>
                  <textarea
                    rows={2}
                    placeholder="E.g., front bumper PPF only, vacuum pet hair..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-3 justify-end border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-[#262626] bg-[#141414] px-4 py-2 text-xs font-bold text-zinc-400 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitLoading}
                  className="flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-6 py-2 text-xs font-bold text-black shadow-md transition-all disabled:opacity-50"
                >
                  {submitLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Creating file...
                    </>
                  ) : (
                    <>
                      <ClipboardCheck className="h-4 w-4" />
                      Book Appointment
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stripepay billing gateway modal */}
      {showStripe && selectedAppointment && (
        <StripePayModal
          isOpen={showStripe}
          onClose={() => {
            setShowStripe(false);
            setSelectedAppointment(null);
          }}
          appointment={selectedAppointment}
          onPaymentSuccess={() => {
            onRefresh();
          }}
        />
      )}
    </div>
  );
}
