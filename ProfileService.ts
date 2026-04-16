import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebaseConfig';

export type UserProfile = {
  displayName: string;
  age: number;
  sex: string;
  heightCm: number;
  weightKg: number;
  bodyFatPercent: number;
  skeletalMuscleKg: number;
  bmi: number;
  targetCalories: number;
  targetProtein: number;
  notes: string;
};

type ServiceResult<T> = {
  data: T | null;
  error: string | null;
};

const defaultProfile: UserProfile = {
  displayName: '',
  age: 0,
  sex: '',
  heightCm: 0,
  weightKg: 0,
  bodyFatPercent: 0,
  skeletalMuscleKg: 0,
  bmi: 0,
  targetCalories: 2500,
  targetProtein: 150,
  notes: '',
};

const normalizeNumber = (value: number): number => {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.round(value * 10) / 10;
};

const parseProfile = (raw: Record<string, unknown>): UserProfile => {
  return {
    displayName: String(raw.displayName ?? ''),
    age: Math.max(0, Math.round(Number(raw.age ?? 0))),
    sex: String(raw.sex ?? ''),
    heightCm: normalizeNumber(Number(raw.heightCm ?? 0)),
    weightKg: normalizeNumber(Number(raw.weightKg ?? 0)),
    bodyFatPercent: normalizeNumber(Number(raw.bodyFatPercent ?? 0)),
    skeletalMuscleKg: normalizeNumber(Number(raw.skeletalMuscleKg ?? 0)),
    bmi: normalizeNumber(Number(raw.bmi ?? 0)),
    targetCalories: Math.max(0, Math.round(Number(raw.targetCalories ?? 2500))),
    targetProtein: normalizeNumber(Number(raw.targetProtein ?? 150)),
    notes: String(raw.notes ?? ''),
  };
};

export const ProfileService = {
  getDefaultProfile: (): UserProfile => defaultProfile,

  subscribeToProfile: (
    uid: string,
    onNext: (profile: UserProfile) => void,
    onError: (message: string) => void
  ) => {
    const profileRef = doc(db, 'users', uid);

    return onSnapshot(
      profileRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          onNext(defaultProfile);
          return;
        }
        onNext(parseProfile(snapshot.data()));
      },
      () => {
        onError('Could not load your profile right now.');
      }
    );
  },

  updateProfile: async (
    uid: string,
    updates: Partial<UserProfile>
  ): Promise<ServiceResult<true>> => {
    try {
      await setDoc(
        doc(db, 'users', uid),
        {
          ...updates,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return { data: true, error: null };
    } catch {
      return { data: null, error: 'Could not save profile changes. Please try again.' };
    }
  },
};
