import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, doc, getDocFromServer, getDoc, setDoc } from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";

// Initialize Firebase SDK
const app = initializeApp(firebaseConfig);

// CRITICAL: Must use the config's databaseId if available and NOT '(default)', otherwise use standard default initialization to avoid breaking
export const db = (firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== "(default)")
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);
export const auth = getAuth(app);

/**
 * Timeout-safeguarded getDoc helper to prevent hanging on connection failure / offline database states.
 */
export async function getDocWithTimeout(docRef: any, timeoutMs = 3500) {
  let timeoutId: any;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error("Firestore operation timed out (database offline or unreachable)"));
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([getDoc(docRef), timeoutPromise]);
    clearTimeout(timeoutId);
    return result;
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

/**
 * Timeout-safeguarded setDoc helper to prevent hanging on writes.
 */
export async function setDocWithTimeout(docRef: any, data: any, timeoutMs = 3500, options?: any) {
  let timeoutId: any;
  const timeoutPromise = new Promise<void>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error("Firestore write timed out (database offline or unreachable)"));
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([
      options ? setDoc(docRef, data, options) : setDoc(docRef, data),
      timeoutPromise
    ]);
    clearTimeout(timeoutId);
    return result;
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

// Custom Error Handling Types for Firestore Rules diagnostics
export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

/**
 * Custom Firebase-to-Server error gateway
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
    },
    operationType,
    path,
  };
  console.error("Firestore Error Diagnosis: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * CRITICAL CONSTRAINT: Connect test to Firestore on boot
 */
async function testFirestoreConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes("the client is offline")) {
        console.warn(
          "Firestore connection diagnostic: Client is offline. Please verify your Internet connection or network state."
        );
      } else if (error.message.includes("permission-denied")) {
        // Safe to ignore or note - Rules are secured to protect sensitive customer records
        console.log("Firestore connection diagnostic: Rules active and secure (non-public test access restricted).");
      } else {
        console.warn("Firestore connection check info:", error.message);
      }
    }
  }
}

testFirestoreConnection();
export default app;
