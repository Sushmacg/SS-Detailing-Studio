import React, { useState, useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db, getDocWithTimeout, setDocWithTimeout } from "./firebase";
import { UserProfile } from "./types";
import Login from "./components/Login";
import Dashboard from "./components/Dashboard";
import { Sparkles, Loader2 } from "lucide-react";

export default function App() {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Monitor Auth lifecycle updates
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthLoading(true);
      if (user) {
        try {
          // Check if profile exists in Firestore (timeout-protected)
          const userRef = doc(db, "users", user.uid);
          const userSnap = await getDocWithTimeout(userRef, 3000);

          if (userSnap.exists()) {
            setUserProfile(userSnap.data() as UserProfile);
          } else {
            // New user signed in! Register profile
            const isOwnerEmail = user.email?.toLowerCase() === "sushmacg07@gmail.com";
            
            const newProfile: UserProfile = {
              id: user.uid,
              name: user.displayName || "Studio Guest",
              email: user.email || "",
              role: isOwnerEmail ? "admin" : "customer",
              phone: user.phoneNumber || "",
              createdAt: new Date().toISOString(),
            };

            await setDocWithTimeout(userRef, newProfile, 3000);

            // Register owner under /admins block
            if (isOwnerEmail) {
              await setDocWithTimeout(doc(db, "admins", user.uid), {
                email: user.email,
                assignedAt: new Date().toISOString()
              }, 3000);
            }

            setUserProfile(newProfile);
          }
        } catch (err) {
          console.warn("Firestore connect failed or database not provisioned. Activating fallback session:", err);
          const isOwnerEmail = user.email?.toLowerCase() === "sushmacg07@gmail.com";
          const fallbackProfile: UserProfile = {
            id: user.uid,
            name: user.displayName || "Studio Guest",
            email: user.email || "",
            role: isOwnerEmail ? "admin" : "customer",
            phone: user.phoneNumber || "",
            createdAt: new Date().toISOString(),
            isOfflineFallback: true,
          };
          setUserProfile(fallbackProfile);
        }
      } else {
        setUserProfile(null);
      }
      setAuthLoading(false);
    });

    return unsubscribe;
  }, []);

  // Auth watch screen
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-slate-100">
        <div className="text-center space-y-4">
          <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-cyan-600 to-indigo-600 shadow shadow-cyan-500/20">
            <Sparkles className="h-8 w-8 text-cyan-200 animate-pulse" />
          </div>
          <p className="text-xs font-mono font-bold tracking-widest text-slate-500 uppercase animate-pulse">
            Connecting Studio Feed...
          </p>
          <div className="flex justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-cyan-500/70" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div id="application-body" className="min-h-screen bg-slate-950 font-sans text-slate-100 selection:bg-cyan-500 selection:text-slate-950">
      {userProfile ? (
        <Dashboard 
          userProfile={userProfile} 
          onLogout={() => setUserProfile(null)} 
        />
      ) : (
        <Login 
          onLoginSuccess={(profile) => setUserProfile(profile as UserProfile)} 
        />
      )}
    </div>
  );
}
