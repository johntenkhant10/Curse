import { httpsCallable } from 'firebase/functions';
import { functions } from './firebaseConfig';

type ServiceResult<T> = {
  data: T | null;
  error: string | null;
};

export type ProfilePrefill = {
  heightCm?: number;
  weightKg?: number;
  bodyFatPercent?: number;
  skeletalMuscleKg?: number;
  bmi?: number;
  age?: number;
  sex?: string;
  notes?: string;
};

export type NutritionEstimate = {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  confidence?: number;
  notes?: string;
};

export type FoodImageInput = {
  mimeType: string;
  base64Data: string;
  note?: string;
};

const toErrorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'AI request failed. Please try again.';
};

export const AIService = {
  analyzeProfileDocument: async (
    fileName: string,
    mimeType: string,
    base64Data: string
  ): Promise<ServiceResult<ProfilePrefill>> => {
    try {
      const callable = httpsCallable(functions, 'analyzeProfileDocument');
      const response = await callable({ fileName, mimeType, base64Data });
      const payload = response.data as { profile?: ProfilePrefill };
      return { data: payload.profile ?? null, error: null };
    } catch (error: unknown) {
      return { data: null, error: toErrorMessage(error) };
    }
  },

  analyzeFoodImage: async (
    images: FoodImageInput[]
  ): Promise<ServiceResult<NutritionEstimate>> => {
    try {
      const callable = httpsCallable(functions, 'analyzeFoodImage');
      const response = await callable({ images });
      const payload = response.data as { nutrition?: NutritionEstimate };
      return { data: payload.nutrition ?? null, error: null };
    } catch (error: unknown) {
      return { data: null, error: toErrorMessage(error) };
    }
  },
};
