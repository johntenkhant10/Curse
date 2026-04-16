import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from './firebaseConfig';

type ServiceResult<T> = {
  data: T | null;
  error: string | null;
};

const toErrorMessage = (error: unknown): string => {
  if (error instanceof FirebaseError) {
    const authErrorMap: Record<string, string> = {
      'auth/email-already-in-use': 'This email is already registered. Try signing in instead.',
      'auth/invalid-email': 'Please enter a valid email address.',
      'auth/invalid-credential': 'Invalid email or password.',
      'auth/wrong-password': 'Invalid email or password.',
      'auth/user-not-found': 'No account found for this email.',
      'auth/weak-password': 'Password must be at least 6 characters long.',
      'auth/too-many-requests': 'Too many attempts. Please wait and try again.',
      'auth/network-request-failed': 'Network error. Check your internet connection and try again.',
      'auth/missing-email': 'Please enter your email address first.',
    };
    return authErrorMap[error.code] ?? 'Something went wrong. Please try again.';
  }

  if (error instanceof Error) {
    return 'Something went wrong. Please try again.';
  }

  return 'Something went wrong. Please try again.';
};

export const AuthService = {
  signUp: async (email: string, pass: string, name: string): Promise<ServiceResult<User>> => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), pass);
      const user = userCredential.user;

      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        email: user.email,
        displayName: name.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return { data: user, error: null };
    } catch (error: unknown) {
      return { data: null, error: toErrorMessage(error) };
    }
  },

  signIn: async (email: string, pass: string): Promise<ServiceResult<User>> => {
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email.trim(), pass);
      return { data: userCredential.user, error: null };
    } catch (error: unknown) {
      return { data: null, error: toErrorMessage(error) };
    }
  },

  logOut: async (): Promise<ServiceResult<true>> => {
    try {
      await signOut(auth);
      return { data: true, error: null };
    } catch (error: unknown) {
      return { data: null, error: toErrorMessage(error) };
    }
  },

  subscribeToAuthChanges: (callback: (user: User | null) => void) => {
    return onAuthStateChanged(auth, callback);
  },

  sendPasswordReset: async (email: string): Promise<ServiceResult<true>> => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { data: true, error: null };
    } catch (error: unknown) {
      return { data: null, error: toErrorMessage(error) };
    }
  },

  getProfile: async (uid: string): Promise<ServiceResult<Record<string, unknown>>> => {
    try {
      const snapshot = await getDoc(doc(db, 'users', uid));
      if (!snapshot.exists()) {
        return { data: null, error: 'Profile not found.' };
      }
      return { data: snapshot.data(), error: null };
    } catch (error: unknown) {
      return { data: null, error: toErrorMessage(error) };
    }
  },
};
