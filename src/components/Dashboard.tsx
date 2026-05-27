import React, { useState, useEffect } from "react";
import { UserProfile, Appointment, ServiceRecord, InventoryItem } from "../types";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import { signOut } from "firebase/auth";
import { 
  collection, onSnapshot, getDocs, doc, writeBatch, setDoc, query, where, orderBy 
} from "firebase/firestore";
import { 
  initialAppointments, initialServiceRecords, initialInventory, initialNotifications 
} from "../utils/dummyData";

import AppointmentManager from "./AppointmentManager";
import ServiceRecords from "./ServiceRecords";
import InventoryManager from "./InventoryManager";
import Analytics from "./Analytics";
import NotificationPanel from "./NotificationPanel";

import { 
  Calendar, ClipboardList, Package, LineChart, LogOut, ShieldAlert,
  Menu, X, Sparkles, User, RefreshCw, Layers, Database, ChevronRight, CheckCircle2
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface DashboardProps {
  userProfile: UserProfile;
  onLogout: () => void;
}

type TabType = "appointments" | "records" | "inventory" | "analytics";

export default function Dashboard({ userProfile, onLogout }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<TabType>("appointments");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Live collections states
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [serviceRecords, setServiceRecords] = useState<ServiceRecord[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [seedSuccess, setSeedSuccess] = useState(false);

  // Firestore standard Real-time subscriptions or Local fallback mode
  const initializeLocalCache = () => {
    if (!localStorage.getItem("ss_appointments")) {
      localStorage.setItem("ss_appointments", JSON.stringify(initialAppointments));
    }
    if (!localStorage.getItem("ss_serviceRecords")) {
      localStorage.setItem("ss_serviceRecords", JSON.stringify(initialServiceRecords));
    }
    if (!localStorage.getItem("ss_inventory")) {
      localStorage.setItem("ss_inventory", JSON.stringify(initialInventory));
    }
    if (!localStorage.getItem("ss_notifications")) {
      localStorage.setItem("ss_notifications", JSON.stringify(initialNotifications));
    }
  };

  const refreshLocalData = () => {
    initializeLocalCache();
    const rawAppts = localStorage.getItem("ss_appointments");
    const rawRecs = localStorage.getItem("ss_serviceRecords");
    const rawInv = localStorage.getItem("ss_inventory");

    let appts: Appointment[] = rawAppts ? JSON.parse(rawAppts) : [];
    let recs: ServiceRecord[] = rawRecs ? JSON.parse(rawRecs) : [];
    let inv: InventoryItem[] = rawInv ? JSON.parse(rawInv) : [];

    // Filter appointments for non-admins if role is customer
    if (userProfile.role !== "admin") {
      appts = appts.filter(appt => appt.customerId === userProfile.id);
      recs = recs.filter(rec => rec.customerId === userProfile.id);
    }

    // Sort: Completed/Cancelled at bottom, upcoming on top
    appts.sort((a, b) => new Date(a.appointmentDate).getTime() - new Date(b.appointmentDate).getTime());
    recs.sort((a, b) => new Date(b.completedDate).getTime() - new Date(a.completedDate).getTime());

    setAppointments(appts);
    setServiceRecords(recs);
    setInventory(inv);
    setLoading(false);
  };

  useEffect(() => {
    initializeLocalCache();
    setLoading(true);

    if (userProfile.isOfflineFallback) {
      console.log("Profile is set to Offline Fallback. Booting with Local Cache.");
      refreshLocalData();
      return;
    }

    // 1. Appointments subscription
    const apptQuery = userProfile.role === "admin"
      ? collection(db, "appointments")
      : query(collection(db, "appointments"), where("customerId", "==", userProfile.id));

    const unsubAppts = onSnapshot(apptQuery, (snap) => {
      const items: Appointment[] = [];
      snap.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as Appointment);
      });
      // Sort: Completed/Cancelled at bottom, upcoming on top
      items.sort((a, b) => new Date(a.appointmentDate).getTime() - new Date(b.appointmentDate).getTime());
      setAppointments(items);
      
      // Update local storage backup
      const rawAll = localStorage.getItem("ss_appointments");
      const currentAll: Appointment[] = rawAll ? JSON.parse(rawAll) : [];
      // Merge live ones into backup
      const mergedMap = new Map<string, Appointment>();
      currentAll.forEach(a => mergedMap.set(a.id, a));
      items.forEach(a => mergedMap.set(a.id, a));
      localStorage.setItem("ss_appointments", JSON.stringify(Array.from(mergedMap.values())));
      setLoading(false);
    }, (err) => {
      console.warn("Appointments listen subscription failed - switching to localized cache: ", err.message);
      refreshLocalData();
    });

    // 2. Service Records subscription
    const recQuery = userProfile.role === "admin"
      ? collection(db, "serviceRecords")
      : query(collection(db, "serviceRecords"), where("customerId", "==", userProfile.id));

    const unsubRecs = onSnapshot(recQuery, (snap) => {
      const items: ServiceRecord[] = [];
      snap.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as ServiceRecord);
      });
      items.sort((a, b) => new Date(b.completedDate).getTime() - new Date(a.completedDate).getTime());
      setServiceRecords(items);

      // Update local storage backup
      const rawAll = localStorage.getItem("ss_serviceRecords");
      const currentAll: ServiceRecord[] = rawAll ? JSON.parse(rawAll) : [];
      const mergedMap = new Map<string, ServiceRecord>();
      currentAll.forEach(r => mergedMap.set(r.id, r));
      items.forEach(r => mergedMap.set(r.id, r));
      localStorage.setItem("ss_serviceRecords", JSON.stringify(Array.from(mergedMap.values())));
    }, (err) => {
      console.warn("Service records listen subscription failed: ", err.message);
      refreshLocalData();
    });

    // 3. Inventory subscription (Admin only)
    let unsubInv = () => {};
    if (userProfile.role === "admin") {
      unsubInv = onSnapshot(collection(db, "inventory"), (snap) => {
        const items: InventoryItem[] = [];
        snap.forEach((doc) => {
          items.push({ id: doc.id, ...doc.data() } as InventoryItem);
        });
        setInventory(items);

        localStorage.setItem("ss_inventory", JSON.stringify(items));
      }, (err) => {
        console.warn("Inventory listen subscription failed: ", err.message);
        refreshLocalData();
      });
    }

    return () => {
      unsubAppts();
      unsubRecs();
      unsubInv();
    };
  }, [userProfile]);

  // Handle Logout Action
  const handleLogoutClick = async () => {
    try {
      await signOut(auth);
      onLogout();
    } catch (err) {
      console.error(err);
    }
  };

  // Seed sample data to Firestore if the DB lists empty
  const handleBootstrapDemoData = async () => {
    setSeeding(true);
    try {
      const batch = writeBatch(db);

      // Bookings seed
      initialAppointments.forEach((appt) => {
        const docRef = doc(db, "appointments", appt.id);
        batch.set(docRef, appt);
      });

      // Recs seed
      initialServiceRecords.forEach((rec) => {
        const docRef = doc(db, "serviceRecords", rec.id);
        batch.set(docRef, rec);
      });

      // Inventory seed
      initialInventory.forEach((item) => {
        const docRef = doc(db, "inventory", item.id);
        batch.set(docRef, item);
      });

      // Notifs seed
      initialNotifications.forEach((not) => {
        const docRef = doc(db, "notifications", not.id);
        batch.set(docRef, not);
      });

      await batch.commit();
      setSeedSuccess(true);
      setTimeout(() => setSeedSuccess(false), 3000);
    } catch (err) {
      console.error("Failed to seed sample materials:", err);
    } finally {
      setSeeding(false);
    }
  };

  // Check if collections are totally empty on mount to prompt the developer
  const isEmptyDB = appointments.length === 0 && serviceRecords.length === 0;

  return (
    <div id="dashboard-root" className="flex min-h-screen bg-[#050505] text-[#F5F5F5] font-sans">
      
      {/* 1. SIDEBAR NAVIGATION - DESKTOP */}
      <aside className="hidden w-64 shrink-0 border-r border-[#262626] bg-[#0D0D0D] p-8 md:flex md:flex-col justify-between">
        <div className="space-y-6">
          <div className="p-0 pb-2">
            <h1 className="text-2xl font-serif tracking-widest text-amber-500 font-bold uppercase">SS <span className="text-white">Detailing</span></h1>
            <p className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase mt-1">Studio Management Pro</p>
          </div>

          <hr className="border-[#262626]" />

          {/* Nav Links */}
          <nav className="space-y-1">
            <button
              onClick={() => setActiveTab("appointments")}
              className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-xs font-bold transition-all ${
                activeTab === "appointments"
                  ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                  : "text-zinc-400 hover:text-white hover:bg-zinc-900/40"
              }`}
            >
              <Calendar className="h-4.5 w-4.5" />
              Bookings & Schedules
            </button>

            <button
              onClick={() => setActiveTab("records")}
              className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-xs font-bold transition-all ${
                activeTab === "records"
                  ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                  : "text-zinc-400 hover:text-white hover:bg-zinc-900/40"
              }`}
            >
              <ClipboardList className="h-4.5 w-4.5" />
              Service Records
            </button>

            {userProfile.role === "admin" && (
              <>
                <button
                  onClick={() => setActiveTab("inventory")}
                  className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-xs font-bold transition-all ${
                    activeTab === "inventory"
                      ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                      : "text-zinc-400 hover:text-white hover:bg-zinc-900/40"
                  }`}
                >
                  <Package className="h-4.5 w-4.5" />
                  Inventory Control
                </button>

                <button
                  onClick={() => setActiveTab("analytics")}
                  className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-xs font-bold transition-all ${
                    activeTab === "analytics"
                      ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                      : "text-zinc-400 hover:text-white hover:bg-zinc-900/40"
                  }`}
                >
                  <LineChart className="h-4.5 w-4.5" />
                  Studio Reports
                </button>
              </>
            )}
          </nav>
        </div>

        {/* User Card, seeding options, and Logout */}
        <div className="space-y-4">
          {userProfile.role === "admin" && (
            <div className="rounded-xl border border-[#262626] bg-[#141414] p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-500 font-mono">
                <Database className="h-3.5 w-3.5" />
                <span>Sandbox Tools</span>
              </div>
              <p className="text-[10px] text-zinc-500 leading-relaxed font-medium">To inspect detailed charts, click to seed complete sample data records.</p>
              <button
                onClick={handleBootstrapDemoData}
                disabled={seeding}
                className="flex w-full items-center justify-center gap-1 rounded-lg bg-amber-500/10 border border-amber-500/20 py-1.5 text-[10px] font-extrabold text-amber-500 hover:bg-amber-500/20"
              >
                {seeding ? "Importing..." : seedSuccess ? "Database Configured!" : "Populate Mock Data"}
              </button>
            </div>
          )}

          <div className="rounded-xl border border-[#262626] bg-[#141414] p-3 flex items-center justify-between">
            <div className="flex items-center gap-2 truncate">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-800 border border-zinc-700 text-amber-500 font-bold">
                {userProfile.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
              </div>
              <div className="truncate">
                <p className="text-xs font-bold text-white truncate leading-none">{userProfile.name}</p>
                <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wide font-mono mt-1 block">
                  {userProfile.role === "admin" ? "Studio Admin" : "Client Portal"}
                </span>
              </div>
            </div>
            
            <button
              onClick={handleLogoutClick}
              className="rounded-lg p-1 text-zinc-500 hover:text-white transition-colors"
              title="Logout Profile"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* 2. MAIN HUB SEGMENT */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        
        {/* TOP STATUS HEADER */}
        <header className="flex h-20 shrink-0 items-center justify-between border-b border-[#262626] px-8 bg-[#0D0D0D]/50 sticky top-0 z-30 backdrop-blur-md">
          
          <div className="flex items-center gap-3">
            {/* Mobile menu trigger */}
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white md:hidden"
            >
              <Menu className="h-5.5 w-5.5" />
            </button>

            <div className="flex items-center gap-2 md:hidden">
              <Sparkles className="h-4.5 w-4.5 text-amber-500" />
              <span className="text-lg font-serif font-black uppercase text-amber-500 tracking-wider">SS</span>
            </div>

            <div className="hidden md:flex md:items-center md:gap-2">
              {userProfile.isOfflineFallback ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                  <span className="text-[10px] uppercase tracking-wider text-amber-500 font-mono font-bold">Standalone Backup Active</span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                  <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-mono">System Live</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Notification alert widget */}
            {userProfile.role === "admin" && <NotificationPanel />}

            <div className="h-4 w-[1px] bg-[#262626] hidden md:block" />

            <div className="hidden md:block">
              <p className="text-right text-[11px] font-bold text-white">{new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</p>
              <p className="text-right text-[9px] font-mono text-zinc-500 uppercase tracking-widest text-[8px]">SS Detailing Studio</p>
            </div>
          </div>
        </header>

        {/* CONTAINER CONTENT VIEW */}
        <main className="flex-1 p-8 overflow-y-auto max-w-7xl w-full mx-auto space-y-6">
          
          {/* Default prompt banners for Empty Databases */}
          {isEmptyDB && userProfile.role === "admin" && (
            <div className="rounded-2xl border border-dashed border-amber-500/20 bg-amber-500/5 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white uppercase tracking-wider">
                  <Sparkles className="h-4.5 w-4.5 text-amber-500" />
                  <span className="font-serif tracking-wide text-amber-500">Welcome to SS Detailing Studio Dashboard</span>
                </div>
                <p className="text-xs text-zinc-400 max-w-2xl font-medium leading-relaxed">
                  Your Firestore database is online. To immediately visualize revenue analytics, customer retention insights, low stocks, and completed invoice records, click the bootstrap button on the right to auto-populate sample cars and assets.
                </p>
              </div>
              <button
                onClick={handleBootstrapDemoData}
                disabled={seeding}
                className="shrink-0 flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-6 py-2.5 text-xs font-bold text-black transition-all shadow-lg shadow-amber-500/10 uppercase tracking-tighter"
              >
                {seeding ? "Importing..." : seedSuccess ? "Seeded!" : "Seed Complete Demo Set"}
              </button>
            </div>
          )}

          {/* Active Title Banner */}
          <div className="space-y-1">
            <h2 className="text-2xl font-serif font-extrabold tracking-wide text-white capitalize">
              {activeTab === "appointments" ? "Bookings & Schedules Logs" :
               activeTab === "records" ? "Car Service History Records" :
               activeTab === "inventory" ? "Materials Locker Inventory" :
               "Business Performance, Revenue Reports & Insights"}
            </h2>
            <p className="text-xs text-zinc-400">
              {activeTab === "appointments" ? "Manage active detailing vehicle projects, set status transitions, and dispatch SMS alerts" :
               activeTab === "records" ? "Search comprehensive client histories of completed paint corrections, full washes, and PPFs" :
               activeTab === "inventory" ? "Audit rolls of wrap materials, detailing pad accessories, and chemical stock lines" :
               "Analyze month-over-month revenue, service type distributions, and returning customer metrics"}
            </p>
          </div>

          {/* Content tab switch dispatcher */}
          <div className="border-t border-[#262626] pt-3">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                {activeTab === "appointments" && (
                  <AppointmentManager
                    userRole={userProfile.role}
                    userProfile={userProfile}
                    appointments={appointments}
                    loading={loading}
                    onRefresh={refreshLocalData}
                  />
                )}

                {activeTab === "records" && (
                  <ServiceRecords
                    userRole={userProfile.role}
                    records={serviceRecords}
                    loading={loading}
                  />
                )}

                {userProfile.role === "admin" && activeTab === "inventory" && (
                  <InventoryManager
                    userRole={userProfile.role}
                    inventory={inventory}
                    loading={loading}
                    onRefresh={refreshLocalData}
                  />
                )}

                {userProfile.role === "admin" && activeTab === "analytics" && (
                  <Analytics
                    records={serviceRecords}
                    appointments={appointments}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* 3. SIDEBAR NAVIGATION - MOBILE DRAWER */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            {/* Dark Mask backdrop overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.7 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 z-40 bg-black md:hidden"
            />

            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", bounce: 0, duration: 0.3 }}
              className="fixed inset-y-0 left-0 z-50 w-64 bg-[#0D0D0D] p-6 flex flex-col justify-between border-r border-[#262626] md:hidden"
            >
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="h-5 w-5 text-amber-500" />
                    <div>
                      <h1 className="text-lg font-serif font-black uppercase text-amber-500 tracking-wider">SS Detailing</h1>
                      <span className="text-[10px] font-mono text-zinc-500 font-bold">Client Hub</span>
                    </div>
                  </div>
                  <button
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-lg p-1 text-zinc-400 hover:bg-[#141414] hover:text-white"
                  >
                    <X className="h-5.5 w-5.5" />
                  </button>
                </div>

                <hr className="border-[#262626]" />

                <nav className="space-y-1">
                  <button
                    onClick={() => {
                      setActiveTab("appointments");
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-xs font-bold transition-all ${
                      activeTab === "appointments"
                        ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                        : "text-zinc-400 hover:bg-[#141414]"
                    }`}
                  >
                    <Calendar className="h-4.5 w-4.5" />
                    Schedules Logs
                  </button>

                  <button
                    onClick={() => {
                      setActiveTab("records");
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-xs font-bold transition-all ${
                      activeTab === "records"
                        ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                        : "text-zinc-400 hover:bg-[#141414]"
                    }`}
                  >
                    <ClipboardList className="h-4.5 w-4.5" />
                    Service Records
                  </button>

                  {userProfile.role === "admin" && (
                    <>
                      <button
                        onClick={() => {
                          setActiveTab("inventory");
                          setMobileMenuOpen(false);
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-xs font-bold transition-all ${
                          activeTab === "inventory"
                            ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                            : "text-zinc-400 hover:bg-[#141414]"
                        }`}
                      >
                        <Package className="h-4.5 w-4.5" />
                        Inventory Stocks
                      </button>

                      <button
                        onClick={() => {
                          setActiveTab("analytics");
                          setMobileMenuOpen(false);
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-xs font-bold transition-all ${
                          activeTab === "analytics"
                            ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                            : "text-zinc-400 hover:bg-[#141414]"
                        }`}
                      >
                        <LineChart className="h-4.5 w-4.5" />
                        Studio Performance
                      </button>
                    </>
                  )}
                </nav>
              </div>

              <div className="space-y-4 pt-4 border-t border-[#262626]">
                <div className="flex items-center gap-2 truncate">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-800 border border-zinc-700 text-amber-500 font-bold">
                    {userProfile.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                  </div>
                  <div className="truncate">
                    <p className="text-[11px] font-bold text-white truncate leading-none">{userProfile.name}</p>
                    <span className="text-[9px] font-mono font-bold text-zinc-500 uppercase">
                      {userProfile.role} Team
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogoutClick();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-950/40 bg-red-950/15 py-2.5 text-xs font-bold text-red-400 hover:bg-red-950/35"
                >
                  <LogOut className="h-4 w-4" />
                  Log Out Hub
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
