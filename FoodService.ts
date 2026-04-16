import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from './firebaseConfig';

export type FoodEntry = {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

export type FoodPreset = {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

type ServiceResult<T> = {
  data: T | null;
  error: string | null;
};

const normalizeNumber = (value: number): number => {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.round(value * 10) / 10;
};

const toFoodEntry = (id: string, data: Record<string, unknown>): FoodEntry => ({
  id,
  name: String(data.name ?? ''),
  calories: normalizeNumber(Number(data.calories ?? 0)),
  protein: normalizeNumber(Number(data.protein ?? 0)),
  carbs: normalizeNumber(Number(data.carbs ?? 0)),
  fat: normalizeNumber(Number(data.fat ?? 0)),
});

export const FoodService = {
  subscribeToFoodLogs: (
    uid: string,
    onNext: (entries: FoodEntry[]) => void,
    onError: (message: string) => void
  ) => {
    const foodRef = collection(db, 'users', uid, 'foods');
    const orderedQuery = query(foodRef, orderBy('createdAt', 'desc'));

    return onSnapshot(
      orderedQuery,
      (snapshot) => {
        const entries = snapshot.docs.map((item) => toFoodEntry(item.id, item.data()));
        onNext(entries);
      },
      () => {
        onError('Could not load your food logs right now.');
      }
    );
  },

  addFoodLog: async (
    uid: string,
    payload: Omit<FoodEntry, 'id'>
  ): Promise<ServiceResult<true>> => {
    try {
      await addDoc(collection(db, 'users', uid, 'foods'), {
        name: payload.name.trim(),
        calories: normalizeNumber(payload.calories),
        protein: normalizeNumber(payload.protein),
        carbs: normalizeNumber(payload.carbs),
        fat: normalizeNumber(payload.fat),
        createdAt: serverTimestamp(),
      });
      return { data: true, error: null };
    } catch {
      return { data: null, error: 'Could not save your food entry. Please try again.' };
    }
  },

  subscribeToFoodPresets: (
    uid: string,
    onNext: (entries: FoodPreset[]) => void,
    onError: (message: string) => void
  ) => {
    const presetRef = collection(db, 'users', uid, 'presets');
    const orderedQuery = query(presetRef, orderBy('name', 'asc'));

    return onSnapshot(
      orderedQuery,
      (snapshot) => {
        const entries = snapshot.docs.map((item) => toFoodEntry(item.id, item.data()));
        onNext(entries);
      },
      () => {
        onError('Could not load your presets right now.');
      }
    );
  },

  addFoodPreset: async (
    uid: string,
    payload: Omit<FoodPreset, 'id'>
  ): Promise<ServiceResult<true>> => {
    try {
      await addDoc(collection(db, 'users', uid, 'presets'), {
        name: payload.name.trim(),
        calories: normalizeNumber(payload.calories),
        protein: normalizeNumber(payload.protein),
        carbs: normalizeNumber(payload.carbs),
        fat: normalizeNumber(payload.fat),
        createdAt: serverTimestamp(),
      });
      return { data: true, error: null };
    } catch {
      return { data: null, error: 'Could not save this preset. Please try again.' };
    }
  },

  deleteFoodPreset: async (uid: string, presetId: string): Promise<ServiceResult<true>> => {
    try {
      await deleteDoc(doc(db, 'users', uid, 'presets', presetId));
      return { data: true, error: null };
    } catch {
      return { data: null, error: 'Could not delete this preset. Please try again.' };
    }
  },

  deleteFoodLog: async (uid: string, foodId: string): Promise<ServiceResult<true>> => {
    try {
      await deleteDoc(doc(db, 'users', uid, 'foods', foodId));
      return { data: true, error: null };
    } catch {
      return { data: null, error: 'Could not delete this food entry. Please try again.' };
    }
  },

  updateFoodLog: async (
    uid: string,
    foodId: string,
    payload: Omit<FoodEntry, 'id'>
  ): Promise<ServiceResult<true>> => {
    try {
      await updateDoc(doc(db, 'users', uid, 'foods', foodId), {
        name: payload.name.trim(),
        calories: normalizeNumber(payload.calories),
        protein: normalizeNumber(payload.protein),
        carbs: normalizeNumber(payload.carbs),
        fat: normalizeNumber(payload.fat),
      });
      return { data: true, error: null };
    } catch {
      return { data: null, error: 'Could not update this food entry. Please try again.' };
    }
  },
};
