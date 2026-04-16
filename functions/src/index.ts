import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';

const geminiApiKey = defineSecret('GEMINI_API_KEY');

type GeminiPart =
  | { text: string }
  | {
      inlineData: {
        mimeType: string;
        data: string;
      };
    };

const systemInstruction =
  'Return only valid JSON. Do not add markdown or explanation text.';

const MAX_BASE64_SIZE = 8_000_000;
const allowedProfileMimeTypes = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/heic',
  'image/heif',
  'image/webp',
]);
const allowedFoodMimeTypes = new Set(['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp']);

type FoodImageInput = {
  mimeType?: string;
  base64Data?: string;
  note?: string;
};

async function callGemini(parts: GeminiPart[]): Promise<string> {
  const apiKey = geminiApiKey.value();
  if (!apiKey) {
    throw new HttpsError('failed-precondition', 'Gemini API key is not configured on server.');
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }],
        },
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
        contents: [
          {
            role: 'user',
            parts,
          },
        ],
      }),
    }
  );

  if (!response.ok) {
    throw new HttpsError('internal', `Gemini request failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new HttpsError('internal', 'Gemini response did not contain text.');
  }

  return text;
}

export const analyzeProfileDocument = onCall(
  {
    region: 'us-central1',
    secrets: [geminiApiKey],
    cors: true,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Please sign in first.');
    }

    const { fileName, mimeType, base64Data } = request.data as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
    };

    if (!base64Data || !mimeType || !fileName) {
      throw new HttpsError('invalid-argument', 'Missing document payload.');
    }
    if (!allowedProfileMimeTypes.has(mimeType)) {
      throw new HttpsError('invalid-argument', 'Unsupported document format.');
    }
    if (base64Data.length > MAX_BASE64_SIZE) {
      throw new HttpsError('invalid-argument', 'Document is too large.');
    }

    const prompt =
      'Extract profile metrics from this scan/document. Return JSON with keys: ' +
      'heightCm, weightKg, bodyFatPercent, skeletalMuscleKg, bmi, age, sex, notes. ' +
      'Use numbers when possible. If a value is unavailable, omit it.';

    const text = await callGemini([
      { text: `${prompt} File: ${fileName}` },
      {
        inlineData: {
          mimeType,
          data: base64Data,
        },
      },
    ]);

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new HttpsError('internal', 'Could not parse AI profile output.');
    }

    return {
      profile: {
        heightCm: Number(parsed.heightCm ?? 0) || undefined,
        weightKg: Number(parsed.weightKg ?? 0) || undefined,
        bodyFatPercent: Number(parsed.bodyFatPercent ?? 0) || undefined,
        skeletalMuscleKg: Number(parsed.skeletalMuscleKg ?? 0) || undefined,
        bmi: Number(parsed.bmi ?? 0) || undefined,
        age: Math.round(Number(parsed.age ?? 0)) || undefined,
        sex: typeof parsed.sex === 'string' ? parsed.sex : undefined,
        notes: typeof parsed.notes === 'string' ? parsed.notes : undefined,
      },
    };
  }
);

export const analyzeFoodImage = onCall(
  {
    region: 'us-central1',
    secrets: [geminiApiKey],
    cors: true,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Please sign in first.');
    }

    const payload = request.data as {
      images?: FoodImageInput[];
      mimeType?: string;
      base64Data?: string;
      note?: string;
    };

    const images: FoodImageInput[] = Array.isArray(payload.images)
      ? payload.images
      : payload.mimeType && payload.base64Data
        ? [
            {
              mimeType: payload.mimeType,
              base64Data: payload.base64Data,
              note: payload.note,
            },
          ]
        : [];

    if (images.length === 0) {
      throw new HttpsError('invalid-argument', 'Missing image payload.');
    }

    if (images.length > 6) {
      throw new HttpsError('invalid-argument', 'Too many images. Maximum is 6.');
    }

    const textParts: GeminiPart[] = [
      {
        text:
          'Analyze these food images as one meal and estimate nutrition for one serving. ' +
          'Use optional notes for each image as context when provided. ' +
          'Return JSON with keys: name, calories, protein, carbs, fat, confidence, notes.',
      },
    ];

    images.forEach((image, index) => {
      if (!image.mimeType || !image.base64Data) {
        throw new HttpsError('invalid-argument', `Image ${index + 1} is missing required fields.`);
      }
      if (!allowedFoodMimeTypes.has(image.mimeType)) {
        throw new HttpsError('invalid-argument', `Image ${index + 1} has unsupported format.`);
      }
      if (image.base64Data.length > MAX_BASE64_SIZE) {
        throw new HttpsError('invalid-argument', `Image ${index + 1} is too large.`);
      }

      textParts.push({ text: `Image ${index + 1} note: ${image.note?.trim() || 'None provided.'}` });
      textParts.push({
        inlineData: {
          mimeType: image.mimeType,
          data: image.base64Data,
        },
      });
    });

    const text = await callGemini(textParts);

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new HttpsError('internal', 'Could not parse AI nutrition output.');
    }

    const numberOrZero = (value: unknown): number => {
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) {
        return 0;
      }
      return Math.round(n * 10) / 10;
    };

    return {
      nutrition: {
        name: typeof parsed.name === 'string' ? parsed.name : 'Food item',
        calories: numberOrZero(parsed.calories),
        protein: numberOrZero(parsed.protein),
        carbs: numberOrZero(parsed.carbs),
        fat: numberOrZero(parsed.fat),
        confidence: numberOrZero(parsed.confidence),
        notes: typeof parsed.notes === 'string' ? parsed.notes : 'Estimated from image.',
      },
    };
  }
);
