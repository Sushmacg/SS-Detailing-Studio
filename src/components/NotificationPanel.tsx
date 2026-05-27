import React, { useEffect, useState } from "react";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { collection, onSnapshot, query, orderBy, limit, doc, updateDoc, writeBatch } from "firebase/firestore";
import { NotificationItem } from "../types";
import { Bell, BellRing, Sparkles, CheckCheck, Landmark, ShieldCheck, Box } from "lucide-react";

interface NotificationPanelProps {
  onNotifyCountChange?: (count: number) => void;
}

export default function NotificationPanel({ onNotifyCountChange }: NotificationPanelProps) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  // Subscribe to real-time notification records in Firestore
  useEffect(() => {
    const notifQuery = query(
      collection(db, "notifications"),
      orderBy("createdAt", "desc"),
      limit(25)
    );

    const unsubscribe = onSnapshot(
      notifQuery,
      (snapshot) => {
        const items: NotificationItem[] = [];
        snapshot.forEach((doc) => {
          items.push({ id: doc.id, ...doc.data() } as NotificationItem);
        });
        setNotifications(items);

        // Count unread records
        const unreadCount = items.filter((n) => !n.read).length;
        if (onNotifyCountChange) {
          onNotifyCountChange(unreadCount);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, "notifications");
      }
    );

    return unsubscribe;
  }, [onNotifyCountChange]);

  const markAllAsRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;

    try {
      const batch = writeBatch(db);
      unread.forEach((n) => {
        const docRef = doc(db, "notifications", n.id);
        batch.update(docRef, { read: true });
      });
      await batch.commit();
    } catch (err) {
      console.error(err);
    }
  };

  const getIcon = (type: NotificationItem["type"]) => {
    switch (type) {
      case "booking":
        return <BellRing className="h-4 w-4 text-cyan-400" />;
      case "inventory":
        return <Box className="h-4 w-4 text-amber-500 animate-pulse" />;
      case "payment":
        return <Landmark className="h-4 w-4 text-emerald-400" />;
      default:
        return <ShieldCheck className="h-4 w-4 text-indigo-400" />;
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div id="notification-bell-container" className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 transition-all hover:bg-slate-800 hover:text-white"
      >
        {unreadCount > 0 ? (
          <>
            <BellRing className="h-5 w-5 text-cyan-400 animate-bounce" />
            <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-cyan-500 text-[10px] font-black leading-none text-slate-950">
              {unreadCount}
            </span>
          </>
        ) : (
          <Bell className="h-5 w-5" />
        )}
      </button>

      {isOpen && (
        <>
          {/* Overlay mask to close */}
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />

          <div 
            id="notifications-dropdown-menu" 
            className="absolute right-0 mt-2.5 z-50 w-80 rounded-2xl border border-slate-800 bg-slate-950/95 p-4 shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2 mb-3">
              <span className="text-xs font-black uppercase tracking-wider text-slate-300">STUDIO NOTIFICATIONS</span>
              {unreadCount > 0 && (
                <button
                  onClick={markAllAsRead}
                  className="flex items-center gap-1 text-[10px] font-bold text-cyan-400 hover:underline"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark Read
                </button>
              )}
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2 pointer-events-auto pr-1">
              {notifications.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 font-mono">
                  No notifications recorded.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`flex gap-3 rounded-xl border p-3 transition-colors ${
                      n.read
                        ? "border-slate-900 bg-slate-900/40 text-slate-400"
                        : "border-cyan-900/40 bg-cyan-950/10 text-slate-200"
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">{getIcon(n.type)}</div>
                    <div className="flex-1 space-y-1">
                      <p className="text-xs leading-relaxed font-medium">{n.message}</p>
                      <p className="text-[9px] font-mono text-slate-500">
                        {new Date(n.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="mt-3 border-t border-slate-900 pt-2 text-center text-[9px] text-slate-500 font-mono">
              Filtered items logged under /notifications
            </div>
          </div>
        </>
      )}
    </div>
  );
}
