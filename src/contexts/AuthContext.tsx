import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, BOOTSTRAPPED_ADMIN_EMAIL, OperationType, handleFirestoreError } from '../lib/firebase';
import { apiPost } from '../lib/api';
import type { UserProfile } from '../types/mdrive';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  isStaffOrAdmin: boolean;
  canViewProfit: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<UserProfile | null>;
  signInWithEmail: (email: string, password: string) => Promise<UserProfile | null>;
  registerWithEmail: (displayName: string, email: string, password: string, phone?: string) => Promise<UserProfile | null>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user') return 'חלון ההתחברות נסגר לפני השלמת התהליך.';
  if (code === 'auth/operation-not-allowed') {
    return 'שיטת ההתחברות באימייל וסיסמה עדיין אינה מופעלת ב-Firebase Console. ניתן להתחבר מיידית באמצעות Google או להפעיל Email/Password בהגדרות Authentication.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'כתובת האימייל או הסיסמה שגויים.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'כתובת אימייל זו כבר רשומה במערכת.';
  }
  if (code === 'auth/weak-password') {
    return 'הסיסמה חייבת להכיל לפחות 6 תווים.';
  }
  if (code === 'auth/invalid-email') {
    return 'כתובת האימייל אינה תקינה.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return `הדומיין (${host}) עדיין אינו מאושר ב-Firebase. יש להוסיף אותו ב-Firebase Console תחת Authentication ← Settings ← Authorized domains.`;
  }
  if (code === 'auth/too-many-requests') {
    return 'בוצעו ניסיונות התחברות רבים מדי. נא להמתין מעט ולנסות שוב.';
  }
  return err instanceof Error ? err.message : 'שגיאה בתהליך ההתחברות.';
}

const inFlightProfilePromises = new Map<string, Promise<UserProfile>>();

async function ensureUserProfileInternal(
  firebaseUser: User,
  explicitName?: string,
  explicitPhone?: string
): Promise<UserProfile> {
  const userRef = doc(db, 'users', firebaseUser.uid);
  const isBootstrapped = Boolean(
    firebaseUser.emailVerified &&
      firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
  }

  if (snap.exists()) {
    const existing = snap.data() as Omit<UserProfile, 'id'>;
    if (isBootstrapped && existing.role !== 'admin') {
      try {
        await setDoc(
          userRef,
          {
            ...existing,
            role: 'admin',
            canViewProfit: true,
            isActive: true,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${firebaseUser.uid}`);
      }
    }
    if (isBootstrapped) {
      const adminMarkerRef = doc(db, 'admins', firebaseUser.uid);
      try {
        const markerSnap = await getDoc(adminMarkerRef);
        if (!markerSnap.exists()) {
          await setDoc(adminMarkerRef, {
            uid: firebaseUser.uid,
            email: firebaseUser.email || BOOTSTRAPPED_ADMIN_EMAIL,
            createdAt: serverTimestamp(),
          });
        }
      } catch {
        // Ignore if already exists or rule check handles it
      }
    }
    const refreshed = await getDoc(userRef);
    return { id: refreshed.id, ...(refreshed.data() as Omit<UserProfile, 'id'>) };
  }

  const displayName =
    (explicitName && explicitName.trim()) ||
    firebaseUser.displayName ||
    firebaseUser.email?.split('@')[0] ||
    'משתמש M DRIVE';

  const newProfileData: Record<string, unknown> = {
    uid: firebaseUser.uid,
    displayName: displayName.slice(0, 120),
    email: firebaseUser.email || '',
    role: isBootstrapped ? 'admin' : 'customer',
    canViewProfit: isBootstrapped,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (explicitPhone && explicitPhone.trim()) {
    newProfileData.phone = explicitPhone.trim().slice(0, 32);
  }

  try {
    await setDoc(userRef, newProfileData);
  } catch (error) {
    // Check if another concurrent tab/listener created the doc moments earlier
    const checkSnap = await getDoc(userRef).catch(() => null);
    if (checkSnap && checkSnap.exists()) {
      return { id: checkSnap.id, ...(checkSnap.data() as Omit<UserProfile, 'id'>) };
    }
    handleFirestoreError(error, OperationType.CREATE, `users/${firebaseUser.uid}`);
  }

  if (isBootstrapped) {
    const adminMarkerRef = doc(db, 'admins', firebaseUser.uid);
    try {
      const markerSnap = await getDoc(adminMarkerRef);
      if (!markerSnap.exists()) {
        await setDoc(adminMarkerRef, {
          uid: firebaseUser.uid,
          email: firebaseUser.email || BOOTSTRAPPED_ADMIN_EMAIL,
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `admins/${firebaseUser.uid}`);
    }
  }

  const createdSnap = await getDoc(userRef);
  return { id: createdSnap.id, ...(createdSnap.data() as Omit<UserProfile, 'id'>) };
}

function ensureUserProfile(
  firebaseUser: User,
  explicitName?: string,
  explicitPhone?: string
): Promise<UserProfile> {
  const existingPromise = inFlightProfilePromises.get(firebaseUser.uid);
  if (existingPromise) {
    return existingPromise;
  }
  const promise = ensureUserProfileInternal(firebaseUser, explicitName, explicitPhone).finally(() => {
    inFlightProfilePromises.delete(firebaseUser.uid);
  });
  inFlightProfilePromises.set(firebaseUser.uid, promise);
  return promise;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncUser = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setUser(null);
      setProfile(null);
      setAuthReady(true);
      return;
    }
    setUser(firebaseUser);
    try {
      const prof = await ensureUserProfile(firebaseUser);
      setProfile(prof);
      // Verify session token with Node.js Express backend
      void apiPost('/api/auth/verify-session', {}).catch(() => {});
    } catch (err) {
      console.error('Failed loading user profile:', err);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      void syncUser(firebaseUser);
    });
    return unsubscribe;
  }, [syncUser]);

  const signInWithGoogle = async (): Promise<UserProfile | null> => {
    setAuthError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const prof = await ensureUserProfile(result.user);
      setProfile(prof);
      return prof;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return null;
    }
  };

  const signInWithEmail = async (email: string, password: string): Promise<UserProfile | null> => {
    setAuthError(null);
    try {
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      const prof = await ensureUserProfile(result.user);
      setProfile(prof);
      return prof;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return null;
    }
  };

  const registerWithEmail = async (
    displayName: string,
    email: string,
    password: string,
    phone?: string
  ): Promise<UserProfile | null> => {
    setAuthError(null);
    try {
      const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(result.user, { displayName: displayName.trim() });
      const prof = await ensureUserProfile(result.user, displayName, phone);
      setProfile(prof);
      return prof;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return null;
    }
  };

  const signOutUser = async (): Promise<void> => {
    await signOut(auth);
    setUser(null);
    setProfile(null);
  };

  const refreshProfile = async (): Promise<void> => {
    if (!auth.currentUser) return;
    const prof = await ensureUserProfile(auth.currentUser);
    setProfile(prof);
  };

  const isAdmin = Boolean(
    profile?.isActive &&
      (profile.role === 'admin' ||
        (user?.emailVerified && user?.email === BOOTSTRAPPED_ADMIN_EMAIL))
  );
  const isStaffOrAdmin = Boolean(isAdmin || (profile?.isActive && profile?.role === 'staff'));
  const canViewProfit = Boolean(isAdmin || (isStaffOrAdmin && profile?.canViewProfit));

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isAdmin,
        isStaffOrAdmin,
        canViewProfit,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        signOutUser,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
