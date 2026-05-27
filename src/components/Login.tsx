import React, { useState } from "react";
import { auth, db, getDocWithTimeout, setDocWithTimeout } from "../firebase";
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile 
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { ShieldCheck, Sparkles, LogIn, Key, HelpCircle, AlertCircle, User, Phone, Mail, Lock } from "lucide-react";
import { motion } from "motion/react";

interface LoginProps {
  onLoginSuccess: (userProfile: { id: string; name: string; email: string; role: "admin" | "customer"; phone?: string }) => void;
}

export default function Login({ onLoginSuccess }: LoginProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showDemoHelp, setShowDemoHelp] = useState(false);

  // Authenticate with Email & Password
  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError("Please enter both email and password.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (authMode === "signup") {
        if (!name) {
          setError("Name is required to sign up.");
          setLoading(false);
          return;
        }
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        const user = credential.user;

        // Set name in auth profile
        await updateProfile(user, { displayName: name });

        // Save profile in Firestore
        const isDefaultAdminEmail = email.toLowerCase() === "sushmacg07@gmail.com";
        const userProfile = {
          id: user.uid,
          name: name,
          email: email.toLowerCase(),
          role: (isDefaultAdminEmail ? "admin" : "customer") as "admin" | "customer",
          phone: phone,
          createdAt: new Date().toISOString(),
          isOfflineFallback: false,
        };

        try {
          await setDocWithTimeout(doc(db, "users", user.uid), userProfile, 3000);

          if (isDefaultAdminEmail) {
            await setDocWithTimeout(doc(db, "admins", user.uid), {
              email: email.toLowerCase(),
              assignedAt: new Date().toISOString(),
            }, 3000);
          }
        } catch (dbErr) {
          console.warn("Could not save profile details in Firestore on registration (timed out or offline). Launching session locally:", dbErr);
          userProfile.isOfflineFallback = true;
        }

        onLoginSuccess(userProfile);
      } else {
        const credential = await signInWithEmailAndPassword(auth, email, password);
        const user = credential.user;

        const isDefaultAdminEmail = user.email?.toLowerCase() === "sushmacg07@gmail.com";
        let userProfile = {
          id: user.uid,
          name: user.displayName || "Studio Guest",
          email: user.email || "",
          role: (isDefaultAdminEmail ? "admin" : "customer") as "admin" | "customer",
          phone: user.phoneNumber || "",
          createdAt: new Date().toISOString(),
          isOfflineFallback: false,
        };

        try {
          // Fetch user profile
          const userRef = doc(db, "users", user.uid);
          const userSnap = await getDocWithTimeout(userRef, 3000);

          if (userSnap.exists()) {
            userProfile = { ...(userSnap.data() as any), isOfflineFallback: false };
          } else {
            // Document doesn't exist, create it
            await setDocWithTimeout(userRef, userProfile, 3000);
          }
        } catch (dbErr) {
          console.warn("Could not retrieve profile record from Firestore on signin (timed out or offline). Continuing with auth login fallback:", dbErr);
          userProfile.isOfflineFallback = true;
        }

        onLoginSuccess(userProfile);
      }
    } catch (err: any) {
      console.error("Authentication error details:", err);
      const rawErrorDetail = `[Auth Code: ${err.code || "unknown"}] [Error Msg: ${err.message || "none"}]`;
      if (err.code === "auth/operation-not-allowed") {
        setError(
          "Email & Password Sign-In is not enabled! To fix this: \n" +
          "1. Go to your Firebase Console (https://console.firebase.google.com/)\n" +
          "2. Select your 'ss-detailing-studio' project.\n" +
          "3. Navigate to 'Build' -> 'Authentication' -> 'Sign-in method'.\n" +
          "4. Click 'Add new provider' and enable 'Email/Password'.\n" +
          "Once enabled, user registration and sign-in will work immediately!"
        );
      } else if (err.code === "auth/user-not-found" || err.code === "auth/wrong-password" || err.code === "auth/invalid-credential") {
        setError(`Invalid credentials. Please verify your email & password or switch to the "Register" tab if you don't have an account yet.\n\nRaw Error details: ${rawErrorDetail}`);
      } else if (err.code === "auth/email-already-in-use") {
        setError(`This email address is already registered. If you forgot your password, please check your Firebase Auth dashboard or try logging in.\n\nRaw Error details: ${rawErrorDetail}`);
      } else if (err.code === "auth/weak-password") {
        setError(`Your password is too weak. Please use at least 6 characters.\n\nRaw Error details: ${rawErrorDetail}`);
      } else if (err.code === "auth/invalid-email") {
        setError(`The email address format is invalid.\n\nRaw Error details: ${rawErrorDetail}`);
      } else {
        setError(`An authentication or database error occurred: ${err.message || "details unknown"}.\n\nRaw Error details: ${rawErrorDetail}`);
      }
    } finally {
      setLoading(false);
    }
  };

  // Authenticate with Google (Popup)
  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      if (!user) throw new Error("Google login cancelled or failed.");

      const isDefaultAdminEmail = user.email?.toLowerCase() === "sushmacg07@gmail.com";
      let userProfile = {
        id: user.uid,
        name: user.displayName || "New Detailing Customer",
        email: user.email || "",
        role: (isDefaultAdminEmail ? "admin" : "customer") as "admin" | "customer",
        phone: user.phoneNumber || "",
        createdAt: new Date().toISOString(),
        isOfflineFallback: false,
      };

      try {
        // Check Firestore user profile
        const userRef = doc(db, "users", user.uid);
        const userSnap = await getDocWithTimeout(userRef, 3000);

        if (userSnap.exists()) {
          userProfile = { ...(userSnap.data() as any), isOfflineFallback: false };
        } else {
          // Register new user profile in Firestore
          await setDocWithTimeout(userRef, userProfile, 3000);

          // If sushmacg07@gmail.com, also ensure they exist in admins
          if (isDefaultAdminEmail) {
            await setDocWithTimeout(doc(db, "admins", user.uid), {
              email: user.email,
              assignedAt: new Date().toISOString(),
            }, 3000);
          }
        }
      } catch (dbErr) {
        console.warn("Could not synchronize profile document in Firestore (timed out or offline). Continuing with fallback state:", dbErr);
        userProfile.isOfflineFallback = true;
      }

      onLoginSuccess(userProfile);
    } catch (err: any) {
      console.error("Google login error details:", err);
      if (err.code === "auth/operation-not-allowed") {
        setError(
          "Google Sign-In is not enabled! To fix this: \n" +
          "1. Go to your Firebase Console (https://console.firebase.google.com/)\n" +
          "2. Navigate to 'Build' -> 'Authentication' -> 'Sign-in method'.\n" +
          "3. Enable the 'Google' provider.\n" +
          "Once completed, Google authentication will be allowed."
        );
      } else {
        setError(
          `Google Login was blocked or failed: ${err.message || "Details unavailable"}. ` +
          `(Note: standard browser settings inside iframes can prevent popups. Please use the Quick Demo Bypass below in this case).`
        );
      }
    } finally {
      setLoading(false);
    }
  };

  // Demo Login Quick-Access Bypass
  const handleDemoSignIn = async (role: "admin" | "customer") => {
    setLoading(true);
    setError(null);
    try {
      // Return a simulated user session to satisfy the application state
      // This is safe, and lets testing proceed seamlessly in sandbox modes
      const demoUser = role === "admin" 
        ? {
            id: "uid_admin_demo",
            name: "Sushma CG (SS Studio Owner)",
            email: "sushmacg07@gmail.com",
            role: "admin" as const,
            phone: "+1 (555) 777-8888",
            createdAt: new Date().toISOString()
          }
        : {
            id: "uid_customer_demo",
            name: "Marcus Vance (Audi/Porsche Owner)",
            email: "marcus@vanceauto.com",
            role: "customer" as const,
            phone: "+1 (555) 381-0294",
            createdAt: new Date().toISOString()
          };

      // Ensure mock user is logged to Firestore for rules compliance
      const userRef = doc(db, "users", demoUser.id);
      await setDoc(userRef, demoUser);

      if (role === "admin") {
        await setDoc(doc(db, "admins", demoUser.id), {
          email: demoUser.email,
          assignedAt: new Date().toISOString(),
        });
      }

      onLoginSuccess(demoUser);
    } catch (err: any) {
      console.error(err);
      setError("Error setting up demo sandbox session. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="login-container" className="flex min-h-screen items-center justify-center bg-[#050505] px-4 py-12 text-[#F5F5F5]">
      {/* Background decoration elements */}
      <div className="absolute top-1/4 left-1/4 h-72 w-72 rounded-full bg-amber-500/5 blur-3xl" />
      <div className="absolute bottom-1/4 right-1/4 h-80 w-80 rounded-full bg-amber-500/10 blur-3xl" />

      <motion.div 
        initial={{ opacity: 0, y: 15 }} 
        animate={{ opacity: 1, y: 0 }} 
        transition={{ duration: 0.5 }}
        className="relative w-full max-w-md rounded-2xl border border-[#262626] bg-[#0D0D0D] p-8 shadow-2xl"
      >
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-600 to-amber-500 shadow-lg shadow-amber-500/20">
            <ShieldCheck className="h-8 w-8 text-[#0D0D0D]" />
          </div>
          <h1 className="text-3xl font-serif font-bold tracking-widest text-amber-500 uppercase">SS <span className="text-white">Detailing</span></h1>
          <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-zinc-500">Studio Management Pro</p>
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-2 rounded-lg border border-red-950/40 bg-red-950/20 p-3 text-xs text-red-400">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
        )}

        {/* Auth Mode Tabs to toggle between Sign In & Sign Up */}
        <div className="mb-6 grid grid-cols-2 rounded-xl bg-[#141414] p-1 border border-[#262626]">
          <button
            type="button"
            onClick={() => { setAuthMode("signin"); setError(null); }}
            className={`rounded-lg py-2.5 text-xs font-bold uppercase tracking-wider transition-all duration-200 ${
              authMode === "signin"
                ? "bg-amber-500 text-black shadow-lg"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setAuthMode("signup"); setError(null); }}
            className={`rounded-lg py-2.5 text-xs font-bold uppercase tracking-wider transition-all duration-200 ${
              authMode === "signup"
                ? "bg-amber-500 text-black shadow-lg"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Register
          </button>
        </div>

        {/* Email/Password Main credentials Form */}
        <form onSubmit={handleEmailAuth} className="mb-6 space-y-4">
          {authMode === "signup" && (
            <>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    required
                    placeholder="e.g., Sushma CG"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#141414] py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-650 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5">Phone Number</label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="tel"
                    placeholder="e.g., +1 (555) 123-4567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#141414] py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-650 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-all"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="email"
                required
                placeholder="e.g., sushmacg07@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#262626] bg-[#141414] py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-650 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#262626] bg-[#141414] py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-650 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 py-3 text-xs font-black uppercase tracking-widest text-[#0D0D0D] transition-all shadow-lg shadow-amber-500/10 disabled:opacity-50"
          >
            {loading ? "Processing credentials..." : authMode === "signin" ? "Sign In" : "Register Profile"}
          </button>
        </form>

        <div className="space-y-4">
          <div className="relative my-6 flex items-center justify-center">
            <span className="absolute inset-x-0 h-[1px] bg-[#262626]" />
            <span className="relative bg-[#0D0D0D] px-3 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              OR CONTINUE WITH GOOGLE
            </span>
          </div>

          {/* Main Google Auth Button */}
          <button
            onClick={handleGoogleLogin}
            disabled={loading}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#262626] bg-[#141414] px-4 py-3 text-sm font-semibold text-white shadow-md transition-all hover:bg-zinc-800 disabled:opacity-50"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" width="24" height="24">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                fill="#EA4335"
              />
            </svg>
            Sign in with Google
          </button>

          <div className="relative my-6 flex items-center justify-center">
            <span className="absolute inset-x-0 h-[1px] bg-[#262626]" />
            <span className="relative bg-[#0D0D0D] px-3 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              OR DEVELOPER QUICK-BYPASS
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => handleDemoSignIn("admin")}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2.5 text-xs font-bold text-amber-500 transition-all hover:bg-amber-500/20"
            >
              <ShieldCheck className="h-4 w-4" />
              Demo Staff (Admin)
            </button>
            <button
              onClick={() => handleDemoSignIn("customer")}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 py-2.5 text-xs font-bold text-zinc-300 transition-all hover:bg-zinc-800"
            >
              <LogIn className="h-4 w-4" />
              Demo Customer
            </button>
          </div>
        </div>

        <div className="mt-8 text-center text-[10px] text-zinc-500">
          <p>© 2026 SS Detailing Studio. Standard REST & Firestore encrypted security.</p>
          <button 
            onClick={() => setShowDemoHelp(!showDemoHelp)}
            className="mt-2 inline-flex items-center gap-1 text-amber-500/80 hover:text-amber-400 hover:underline"
          >
            <HelpCircle className="h-3 w-3" />
            What is the quick bypass?
          </button>

          {showDemoHelp && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              className="mt-2 text-left bg-[#141414] p-2.5 rounded border border-[#262626] text-zinc-400"
            >
              Since standard browsers render this app inside an iframe that often blocks Google authentication popup scripts, the <strong className="text-white">Developer Quick-Bypass</strong> simulates authentication and creates live verified profiles in Firebase Firestore. This allows complete exploration of both client forms, payments, and admin dashboard systems.
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
