import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { type User } from 'firebase/auth';
import { AIService } from './AIService';
import { AuthService } from './AuthService';
import { FoodService, type FoodEntry, type FoodPreset } from './FoodService';
import { ProfileService, type UserProfile } from './ProfileService';

type TabKey = 'log' | 'camera' | 'profile';

type PendingFoodImage = {
  id: string;
  source: 'camera' | 'library';
  mimeType: string;
  base64Data: string;
  note: string;
};

const STATIC_TARGETS = {
  carbs: 260,
  fat: 80,
};

const cloneDefaultProfile = (): UserProfile => ({
  ...ProfileService.getDefaultProfile(),
});

const parseNumber = (value: string): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return Math.round(parsed * 10) / 10;
};

const toInput = (value: number): string => {
  if (!Number.isFinite(value) || value <= 0) {
    return '';
  }
  return String(value);
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('log');

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [isSignUpMode, setIsSignUpMode] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  const [foods, setFoods] = useState<FoodEntry[]>([]);
  const [presets, setPresets] = useState<FoodPreset[]>([]);
  const [foodName, setFoodName] = useState('');
  const [foodCalories, setFoodCalories] = useState('');
  const [foodProtein, setFoodProtein] = useState('');
  const [foodCarbs, setFoodCarbs] = useState('');
  const [foodFat, setFoodFat] = useState('');
  const [foodBusy, setFoodBusy] = useState(false);
  const [foodError, setFoodError] = useState<string | null>(null);
  const [foodInfo, setFoodInfo] = useState<string | null>(null);
  const [pendingImages, setPendingImages] = useState<PendingFoodImage[]>([]);

  const [profile, setProfile] = useState<UserProfile>(cloneDefaultProfile());
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileInfo, setProfileInfo] = useState<string | null>(null);
  const [profileInputs, setProfileInputs] = useState({
    displayName: '',
    age: '',
    sex: '',
    heightCm: '',
    weightKg: '',
    bodyFatPercent: '',
    skeletalMuscleKg: '',
    bmi: '',
    targetCalories: '',
    targetProtein: '',
    notes: '',
  });

  useEffect(() => {
    const unsubscribe = AuthService.subscribeToAuthChanges((nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) {
      setFoods([]);
      setPresets([]);
      setProfile(cloneDefaultProfile());
      setFoodError(null);
      setProfileError(null);
      return;
    }

    const unsubscribeFoods = FoodService.subscribeToFoodLogs(
      user.uid,
      (entries) => {
        setFoods(entries);
        setFoodError(null);
      },
      (message) => {
        setFoodError(message);
      }
    );

    const unsubscribePresets = FoodService.subscribeToFoodPresets(
      user.uid,
      (entries) => {
        setPresets(entries);
      },
      (message) => {
        setFoodError(message);
      }
    );

    const unsubscribeProfile = ProfileService.subscribeToProfile(
      user.uid,
      (nextProfile) => {
        setProfile(nextProfile);
        setProfileInputs({
          displayName: nextProfile.displayName,
          age: toInput(nextProfile.age),
          sex: nextProfile.sex,
          heightCm: toInput(nextProfile.heightCm),
          weightKg: toInput(nextProfile.weightKg),
          bodyFatPercent: toInput(nextProfile.bodyFatPercent),
          skeletalMuscleKg: toInput(nextProfile.skeletalMuscleKg),
          bmi: toInput(nextProfile.bmi),
          targetCalories: toInput(nextProfile.targetCalories),
          targetProtein: toInput(nextProfile.targetProtein),
          notes: nextProfile.notes,
        });
        setProfileError(null);
      },
      (message) => {
        setProfileError(message);
      }
    );

    return () => {
      unsubscribeFoods();
      unsubscribePresets();
      unsubscribeProfile();
    };
  }, [user]);

  const targets = useMemo(
    () => ({
      calories: profile.targetCalories > 0 ? profile.targetCalories : 2500,
      protein: profile.targetProtein > 0 ? profile.targetProtein : 150,
      carbs: STATIC_TARGETS.carbs,
      fat: STATIC_TARGETS.fat,
    }),
    [profile.targetCalories, profile.targetProtein]
  );

  const totals = useMemo(
    () =>
      foods.reduce(
        (acc, item) => {
          acc.calories += item.calories;
          acc.protein += item.protein;
          acc.carbs += item.carbs;
          acc.fat += item.fat;
          return acc;
        },
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
      ),
    [foods]
  );

  const [editingFoodId, setEditingFoodId] = useState<string | null>(null);

  const clearFoodInputs = () => {
    setFoodName('');
    setFoodCalories('');
    setFoodProtein('');
    setFoodCarbs('');
    setFoodFat('');
  };

  const fillFoodInputs = (payload: {
    name: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }) => {
    setFoodName(payload.name);
    setFoodCalories(toInput(payload.calories));
    setFoodProtein(toInput(payload.protein));
    setFoodCarbs(toInput(payload.carbs));
    setFoodFat(toInput(payload.fat));
  };

  const handleSubmitAuth = async () => {
    if (!email.trim() || !password.trim()) {
      setAuthError('Email and password are required.');
      return;
    }

    if (isSignUpMode && !displayName.trim()) {
      setAuthError('Please enter your name.');
      return;
    }

    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);

    const response = isSignUpMode
      ? await AuthService.signUp(email, password, displayName)
      : await AuthService.signIn(email, password);

    if (response.error) {
      setAuthError(response.error);
    } else {
      setPassword('');
      setDisplayName('');
    }

    setAuthBusy(false);
  };

  const handlePasswordReset = async () => {
    if (!email.trim()) {
      setAuthError('Enter your email first, then tap reset password.');
      return;
    }

    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);

    const response = await AuthService.sendPasswordReset(email);
    if (response.error) {
      setAuthError(response.error);
    } else {
      setAuthInfo('Password reset email sent. Check your inbox.');
    }

    setAuthBusy(false);
  };

  const handleLogOut = async () => {
    setAuthBusy(true);
    setFoodError(null);
    const response = await AuthService.logOut();
    if (response.error) {
      setAuthError(response.error);
    }
    setAuthBusy(false);
  };

  const addFood = async () => {
    if (!user) return;
    if (!foodName.trim()) {
      setFoodError('Please enter a food name.');
      return;
    }

    setFoodBusy(true);
    setFoodError(null);
    setFoodInfo(null);

    const payload = {
      name: foodName,
      calories: parseNumber(foodCalories),
      protein: parseNumber(foodProtein),
      carbs: parseNumber(foodCarbs),
      fat: parseNumber(foodFat),
    };

    const response = editingFoodId
      ? await FoodService.updateFoodLog(user.uid, editingFoodId, payload)
      : await FoodService.addFoodLog(user.uid, payload);

    if (response.error) {
      setFoodError(response.error);
    } else {
      clearFoodInputs();
      if (editingFoodId) {
        setFoodInfo('Food entry updated.');
      }
      setEditingFoodId(null);
    }

    setFoodBusy(false);
  };

  const saveCurrentAsPreset = async () => {
    if (!user) return;
    if (!foodName.trim()) {
      setFoodError('Add a name first before saving as a preset.');
      return;
    }

    setFoodBusy(true);
    setFoodError(null);
    setFoodInfo(null);

    const response = await FoodService.addFoodPreset(user.uid, {
      name: foodName,
      calories: parseNumber(foodCalories),
      protein: parseNumber(foodProtein),
      carbs: parseNumber(foodCarbs),
      fat: parseNumber(foodFat),
    });

    if (response.error) {
      setFoodError(response.error);
    } else {
      setFoodInfo('Saved as preset. Tap it any time to re-use this meal.');
    }

    setFoodBusy(false);
  };

  const applyPresetToLog = async (preset: FoodPreset) => {
    if (!user) return;

    setFoodBusy(true);
    setFoodError(null);
    setFoodInfo(null);

    const response = await FoodService.addFoodLog(user.uid, {
      name: preset.name,
      calories: preset.calories,
      protein: preset.protein,
      carbs: preset.carbs,
      fat: preset.fat,
    });

    if (response.error) {
      setFoodError(response.error);
    } else {
      fillFoodInputs(preset);
    }

    setFoodBusy(false);
  };

  const deletePreset = async (presetId: string) => {
    if (!user) return;

    setFoodBusy(true);
    setFoodError(null);

    const response = await FoodService.deleteFoodPreset(user.uid, presetId);
    if (response.error) {
      setFoodError(response.error);
    }

    setFoodBusy(false);
  };

  const deleteFood = async (foodId: string) => {
    if (!user) return;

    setFoodBusy(true);
    const response = await FoodService.deleteFoodLog(user.uid, foodId);
    if (response.error) {
      setFoodError(response.error);
    } else if (editingFoodId === foodId) {
      setEditingFoodId(null);
      clearFoodInputs();
    }
    setFoodBusy(false);
  };

  const beginEditFood = (item: FoodEntry) => {
    fillFoodInputs({
      name: item.name,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
    });
    setEditingFoodId(item.id);
    setFoodError(null);
    setFoodInfo('Editing selected entry. Update fields and tap Save Changes.');
  };

  const cancelEditFood = () => {
    setEditingFoodId(null);
    clearFoodInputs();
    setFoodError(null);
    setFoodInfo(null);
  };

  const addImageFromSource = async (source: 'camera' | 'library') => {
    if (!user) return;

    setFoodBusy(true);
    setFoodError(null);

    try {
      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        setFoodError('Permission is required to pick an image.');
        return;
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ImagePicker.MediaTypeOptions.Images,
              quality: 0.7,
              base64: true,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ImagePicker.MediaTypeOptions.Images,
              quality: 0.7,
              base64: true,
            });

      const asset = result.assets?.[0];
      if (result.canceled || !asset?.base64) {
        return;
      }

      const imageId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const mimeType = asset.mimeType ?? 'image/jpeg';
      const base64Data = asset.base64;

      setPendingImages((prev) => [
        ...prev,
        {
          id: imageId,
          source,
          mimeType,
          base64Data,
          note: '',
        },
      ]);

      setFoodInfo('Image added. You can add more photos and optional notes before AI analysis.');
    } finally {
      setFoodBusy(false);
    }
  };

  const updatePendingImageNote = (imageId: string, note: string) => {
    setPendingImages((prev) =>
      prev.map((image) =>
        image.id === imageId
          ? {
              ...image,
              note,
            }
          : image
      )
    );
  };

  const removePendingImage = (imageId: string) => {
    setPendingImages((prev) => prev.filter((image) => image.id !== imageId));
  };

  const clearPendingImages = () => {
    setPendingImages([]);
    setFoodError(null);
    setFoodInfo(null);
  };

  const analyzePendingImages = async () => {
    if (!user) return;

    if (pendingImages.length === 0) {
      setFoodError('Add at least one photo first.');
      return;
    }

    setFoodBusy(true);
    setFoodError(null);
    setFoodInfo(null);

    try {
      const response = await AIService.analyzeFoodImage(
        pendingImages.map((image) => ({
          mimeType: image.mimeType,
          base64Data: image.base64Data,
          note: image.note.trim() || undefined,
        }))
      );

      if (response.error || !response.data) {
        setFoodError(response.error ?? 'Could not analyze these images.');
        return;
      }

      fillFoodInputs(response.data);
      setFoodInfo(
        response.data.notes
          ? `AI estimate ready from ${pendingImages.length} photo(s). ${response.data.notes}`
          : `AI estimate ready from ${pendingImages.length} photo(s). Review values before saving.`
      );
      setPendingImages([]);
      setActiveTab('log');
    } finally {
      setFoodBusy(false);
    }
  };

  const applyProfilePatch = (patch: Partial<UserProfile>) => {
    setProfileInputs((prev) => ({
      ...prev,
      displayName: patch.displayName ?? prev.displayName,
      age: patch.age !== undefined ? toInput(patch.age) : prev.age,
      sex: patch.sex ?? prev.sex,
      heightCm: patch.heightCm !== undefined ? toInput(patch.heightCm) : prev.heightCm,
      weightKg: patch.weightKg !== undefined ? toInput(patch.weightKg) : prev.weightKg,
      bodyFatPercent:
        patch.bodyFatPercent !== undefined ? toInput(patch.bodyFatPercent) : prev.bodyFatPercent,
      skeletalMuscleKg:
        patch.skeletalMuscleKg !== undefined
          ? toInput(patch.skeletalMuscleKg)
          : prev.skeletalMuscleKg,
      bmi: patch.bmi !== undefined ? toInput(patch.bmi) : prev.bmi,
      targetCalories:
        patch.targetCalories !== undefined ? toInput(patch.targetCalories) : prev.targetCalories,
      targetProtein:
        patch.targetProtein !== undefined ? toInput(patch.targetProtein) : prev.targetProtein,
      notes: patch.notes ?? prev.notes,
    }));
  };

  const importProfileDocument = async () => {
    if (!user) return;

    setProfileBusy(true);
    setProfileError(null);
    setProfileInfo(null);

    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        type: ['application/pdf', 'image/*'],
      });

      if (result.canceled) {
        return;
      }

      const file = result.assets[0];
      const base64Data = await FileSystem.readAsStringAsync(file.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const response = await AIService.analyzeProfileDocument(
        file.name,
        file.mimeType ?? 'application/octet-stream',
        base64Data
      );

      if (response.error || !response.data) {
        setProfileError(response.error ?? 'Could not parse this document.');
        return;
      }

      applyProfilePatch({
        age: response.data.age,
        sex: response.data.sex,
        heightCm: response.data.heightCm,
        weightKg: response.data.weightKg,
        bodyFatPercent: response.data.bodyFatPercent,
        skeletalMuscleKg: response.data.skeletalMuscleKg,
        bmi: response.data.bmi,
        notes: response.data.notes,
      });
      setProfileInfo('Profile fields were prefilled from your document. Review and tap Save Profile.');
    } finally {
      setProfileBusy(false);
    }
  };

  const saveProfile = async () => {
    if (!user) return;

    setProfileBusy(true);
    setProfileError(null);
    setProfileInfo(null);

    const payload: Partial<UserProfile> = {
      displayName: profileInputs.displayName.trim(),
      age: Math.round(parseNumber(profileInputs.age)),
      sex: profileInputs.sex.trim(),
      heightCm: parseNumber(profileInputs.heightCm),
      weightKg: parseNumber(profileInputs.weightKg),
      bodyFatPercent: parseNumber(profileInputs.bodyFatPercent),
      skeletalMuscleKg: parseNumber(profileInputs.skeletalMuscleKg),
      bmi: parseNumber(profileInputs.bmi),
      targetCalories: Math.round(parseNumber(profileInputs.targetCalories) || 2500),
      targetProtein: parseNumber(profileInputs.targetProtein) || 150,
      notes: profileInputs.notes.trim(),
    };

    const response = await ProfileService.updateProfile(user.uid, payload);
    if (response.error) {
      setProfileError(response.error);
    } else {
      setProfileInfo('Profile updated.');
    }
    setProfileBusy(false);
  };

  if (authLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.authLoadingWrap}>
          <ActivityIndicator color="#E0E0E0" size="large" />
          <Text style={styles.authLoadingText}>Connecting to Firebase...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="light" />
        <View style={styles.backgroundGlowOne} />
        <View style={styles.backgroundGlowTwo} />

        <View style={styles.headerWrap}>
          <Text style={styles.kicker}>JUJUTSU NUTRITION PROTOCOL</Text>
          <Text style={styles.title}>CURSED TRACKER</Text>
          <Text style={styles.subtitle}>Sign in to save your food logs to the cloud.</Text>
        </View>

        <View style={styles.authCard}>
          <Text style={styles.cardTitle}>{isSignUpMode ? 'Create Account' : 'Sign In'}</Text>

          {isSignUpMode && (
            <TextInput
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Name"
              placeholderTextColor="#E0E0E066"
              style={styles.input}
            />
          )}

          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            placeholderTextColor="#E0E0E066"
            style={styles.input}
          />

          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            secureTextEntry
            placeholderTextColor="#E0E0E066"
            style={styles.input}
          />

          {authError ? <Text style={styles.authErrorText}>{authError}</Text> : null}
          {authInfo ? <Text style={styles.authInfoText}>{authInfo}</Text> : null}

          <Pressable
            style={[styles.primaryButton, authBusy && styles.disabledButton]}
            onPress={handleSubmitAuth}
            disabled={authBusy}
          >
            <Text style={styles.primaryButtonLabel}>
              {authBusy ? 'Please wait...' : isSignUpMode ? 'Create Account' : 'Sign In'}
            </Text>
          </Pressable>

          <Pressable
            style={styles.ghostButton}
            onPress={() => {
              setIsSignUpMode((prev) => !prev);
              setAuthError(null);
              setAuthInfo(null);
            }}
          >
            <Text style={styles.ghostButtonLabel}>
              {isSignUpMode ? 'Already have an account? Sign In' : 'Need an account? Create one'}
            </Text>
          </Pressable>

          {!isSignUpMode && (
            <Pressable style={styles.resetButton} onPress={handlePasswordReset} disabled={authBusy}>
              <Text style={styles.resetButtonLabel}>Forgot password? Send reset email</Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={styles.backgroundGlowOne} />
      <View style={styles.backgroundGlowTwo} />

      <ScrollView
        style={styles.mainScroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'log' && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Daily Output</Text>
              <View style={styles.metricsRow}>
                <Metric label="Calories" value={`${totals.calories}`} sub={`/${targets.calories}`} />
                <Metric label="Protein" value={`${totals.protein}g`} sub={`/${targets.protein}g`} />
                <Metric label="Carbs" value={`${totals.carbs}g`} sub={`/${targets.carbs}g`} />
                <Metric label="Fat" value={`${totals.fat}g`} sub={`/${targets.fat}g`} />
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Quick Presets</Text>
              <Text style={styles.hintText}>
                Save items like protein shake once, then tap to log instantly.
              </Text>

              {presets.length === 0 ? (
                <Text style={styles.emptyText}>No presets yet. Save one from the form below.</Text>
              ) : (
                presets.map((item) => (
                  <View key={item.id} style={styles.listRow}>
                    <Text style={styles.listMain}>{item.name}</Text>
                    <Text style={styles.listSub}>
                      {item.calories} kcal | {item.protein}P / {item.carbs}C / {item.fat}F
                    </Text>
                    <View style={styles.inlineButtons}>
                      <Pressable
                        style={[styles.secondaryButton, foodBusy && styles.disabledButton]}
                        onPress={() => applyPresetToLog(item)}
                        disabled={foodBusy}
                      >
                        <Text style={styles.secondaryButtonText}>Log This</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.ghostDangerButton, foodBusy && styles.disabledButton]}
                        onPress={() => deletePreset(item.id)}
                        disabled={foodBusy}
                      >
                        <Text style={styles.ghostDangerText}>Remove</Text>
                      </Pressable>
                    </View>
                  </View>
                ))
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Log Food</Text>
              {editingFoodId ? (
                <Text style={styles.hintText}>Editing mode is active for this food entry.</Text>
              ) : null}
              <TextInput
                value={foodName}
                onChangeText={setFoodName}
                placeholder="Food name"
                placeholderTextColor="#E0E0E066"
                style={styles.input}
              />
              <View style={styles.inlineInputs}>
                <SmallInput value={foodCalories} onChangeText={setFoodCalories} placeholder="kcal" />
                <SmallInput value={foodProtein} onChangeText={setFoodProtein} placeholder="P" />
                <SmallInput value={foodCarbs} onChangeText={setFoodCarbs} placeholder="C" />
                <SmallInput value={foodFat} onChangeText={setFoodFat} placeholder="F" />
              </View>

              {foodError ? <Text style={styles.authErrorText}>{foodError}</Text> : null}
              {foodInfo ? <Text style={styles.authInfoText}>{foodInfo}</Text> : null}

              <View style={styles.inlineButtons}>
                <Pressable
                  style={[styles.primaryButton, styles.flexButton, foodBusy && styles.disabledButton]}
                  onPress={addFood}
                  disabled={foodBusy}
                >
                  <Text style={styles.primaryButtonLabel}>
                    {foodBusy ? 'Saving...' : editingFoodId ? 'Save Changes' : 'Add Food Entry'}
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.secondaryButton, styles.flexButton, foodBusy && styles.disabledButton]}
                  onPress={saveCurrentAsPreset}
                  disabled={foodBusy}
                >
                  <Text style={styles.secondaryButtonText}>Save as Preset</Text>
                </Pressable>
              </View>

              {editingFoodId ? (
                <Pressable style={styles.ghostButton} onPress={cancelEditFood} disabled={foodBusy}>
                  <Text style={styles.ghostButtonLabel}>Cancel Editing</Text>
                </Pressable>
              ) : null}

              <View style={styles.listWrap}>
                {foods.length === 0 ? (
                  <Text style={styles.emptyText}>No food entries yet.</Text>
                ) : (
                  foods.map((item) => (
                    <View key={item.id} style={styles.listRow}>
                      <Text style={styles.listMain}>{item.name}</Text>
                      <Text style={styles.listSub}>
                        {item.calories} kcal | {item.protein}P / {item.carbs}C / {item.fat}F
                      </Text>
                      <View style={styles.rowActionGroup}>
                        <Pressable
                          style={[styles.rowEditButton, foodBusy && styles.disabledButton]}
                          onPress={() => beginEditFood(item)}
                          disabled={foodBusy}
                        >
                          <Text style={styles.rowEditText}>Edit</Text>
                        </Pressable>
                        <Pressable
                          style={[styles.rowDeleteButton, foodBusy && styles.disabledButton]}
                          onPress={() => deleteFood(item.id)}
                          disabled={foodBusy}
                        >
                          <Text style={styles.rowDeleteText}>Delete</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))
                )}
              </View>
            </View>
          </>
        )}

        {activeTab === 'camera' && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Camera</Text>
              <Text style={styles.hintText}>
                Add one or more photos. You can attach an optional note per photo before AI analysis.
              </Text>
              <View style={styles.inlineButtons}>
                <Pressable
                  style={[styles.secondaryButton, foodBusy && styles.disabledButton]}
                  onPress={() => addImageFromSource('camera')}
                  disabled={foodBusy}
                >
                  <Text style={styles.secondaryButtonText}>Take Photo</Text>
                </Pressable>
                <Pressable
                  style={[styles.secondaryButton, foodBusy && styles.disabledButton]}
                  onPress={() => addImageFromSource('library')}
                  disabled={foodBusy}
                >
                  <Text style={styles.secondaryButtonText}>From Library</Text>
                </Pressable>
              </View>

              {pendingImages.length === 0 ? (
                <Text style={styles.emptyText}>No photos added yet.</Text>
              ) : (
                <View style={styles.listWrap}>
                  {pendingImages.map((image, index) => (
                    <View key={image.id} style={styles.scanItemCard}>
                      <View style={styles.scanItemHeader}>
                        <Text style={styles.listMain}>Photo {index + 1}</Text>
                        <Text style={styles.scanItemSource}>
                          {image.source === 'camera' ? 'Camera' : 'Library'}
                        </Text>
                      </View>
                      <TextInput
                        value={image.note}
                        onChangeText={(value) => updatePendingImageNote(image.id, value)}
                        placeholder="Optional description"
                        placeholderTextColor="#E0E0E066"
                        multiline
                        style={[styles.input, styles.scanNoteInput]}
                      />
                      <Pressable
                        style={[styles.ghostDangerButton, foodBusy && styles.disabledButton]}
                        onPress={() => removePendingImage(image.id)}
                        disabled={foodBusy}
                      >
                        <Text style={styles.ghostDangerText}>Remove Photo</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}

              <View style={styles.inlineButtons}>
                <Pressable
                  style={[styles.primaryButton, styles.flexButton, foodBusy && styles.disabledButton]}
                  onPress={analyzePendingImages}
                  disabled={foodBusy || pendingImages.length === 0}
                >
                  <Text style={styles.primaryButtonLabel}>
                    {foodBusy ? 'Analyzing...' : 'Analyze Added Photos'}
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.secondaryButton, styles.flexButton, foodBusy && styles.disabledButton]}
                  onPress={clearPendingImages}
                  disabled={foodBusy || pendingImages.length === 0}
                >
                  <Text style={styles.secondaryButtonText}>Clear All</Text>
                </Pressable>
              </View>

              {foodError ? <Text style={styles.authErrorText}>{foodError}</Text> : null}
              {foodInfo ? <Text style={styles.authInfoText}>{foodInfo}</Text> : null}
            </View>
          </>
        )}

        {activeTab === 'profile' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Profile</Text>
            <InfoRow label="Signed In" value={user.email ?? 'No email'} />
            <InfoRow label="Entries Logged" value={`${foods.length}`} />

            <View style={styles.sectionGap}>
              <Text style={styles.sectionTitle}>AI Prefill</Text>
              <Text style={styles.hintText}>
                Upload your InBody scan or nutrition document to prefill fields.
              </Text>
              <Pressable
                style={[styles.secondaryButton, profileBusy && styles.disabledButton]}
                onPress={importProfileDocument}
                disabled={profileBusy}
              >
                <Text style={styles.secondaryButtonText}>Upload Doc / Scan</Text>
              </Pressable>
            </View>

            <View style={styles.sectionGap}>
              <Text style={styles.sectionTitle}>Manual Fields</Text>
              <TextInput
                value={profileInputs.displayName}
                onChangeText={(value) =>
                  setProfileInputs((prev) => ({
                    ...prev,
                    displayName: value,
                  }))
                }
                placeholder="Display name"
                placeholderTextColor="#E0E0E066"
                style={styles.input}
              />
              <View style={styles.inlineInputs}>
                <SmallInput
                  value={profileInputs.age}
                  onChangeText={(value) =>
                    setProfileInputs((prev) => ({
                      ...prev,
                      age: value,
                    }))
                  }
                  placeholder="Age"
                />
                <TextInput
                  value={profileInputs.sex}
                  onChangeText={(value) =>
                    setProfileInputs((prev) => ({
                      ...prev,
                      sex: value,
                    }))
                  }
                  placeholder="Sex"
                  placeholderTextColor="#E0E0E066"
                  style={[styles.smallInput, styles.sexInput]}
                />
              </View>

              <View style={styles.inlineInputs}>
                <SmallInput
                  value={profileInputs.heightCm}
                  onChangeText={(value) =>
                    setProfileInputs((prev) => ({
                      ...prev,
                      heightCm: value,
                    }))
                  }
                  placeholder="Height cm"
                />
                <SmallInput
                  value={profileInputs.weightKg}
                  onChangeText={(value) =>
                    setProfileInputs((prev) => ({
                      ...prev,
                      weightKg: value,
                    }))
                  }
                  placeholder="Weight kg"
                />
              </View>

              <View style={styles.inlineInputs}>
                <SmallInput
                  value={profileInputs.bodyFatPercent}
                  onChangeText={(value) =>
                    setProfileInputs((prev) => ({
                      ...prev,
                      bodyFatPercent: value,
                    }))
                  }
                  placeholder="Body fat %"
                />
                <SmallInput
                  value={profileInputs.skeletalMuscleKg}
                  onChangeText={(value) =>
                    setProfileInputs((prev) => ({
                      ...prev,
                      skeletalMuscleKg: value,
                    }))
                  }
                  placeholder="Muscle kg"
                />
              </View>

              <View style={styles.inlineInputs}>
                <SmallInput
                  value={profileInputs.bmi}
                  onChangeText={(value) =>
                    setProfileInputs((prev) => ({
                      ...prev,
                      bmi: value,
                    }))
                  }
                  placeholder="BMI"
                />
                <SmallInput
                  value={profileInputs.targetCalories}
                  onChangeText={(value) =>
                    setProfileInputs((prev) => ({
                      ...prev,
                      targetCalories: value,
                    }))
                  }
                  placeholder="Target kcal"
                />
              </View>

              <SmallInput
                value={profileInputs.targetProtein}
                onChangeText={(value) =>
                  setProfileInputs((prev) => ({
                    ...prev,
                    targetProtein: value,
                  }))
                }
                placeholder="Target protein g"
              />

              <TextInput
                value={profileInputs.notes}
                onChangeText={(value) =>
                  setProfileInputs((prev) => ({
                    ...prev,
                    notes: value,
                  }))
                }
                placeholder="Notes"
                placeholderTextColor="#E0E0E066"
                multiline
                style={[styles.input, styles.notesInput]}
              />

              {profileError ? <Text style={styles.authErrorText}>{profileError}</Text> : null}
              {profileInfo ? <Text style={styles.authInfoText}>{profileInfo}</Text> : null}

              <Pressable
                style={[styles.primaryButton, profileBusy && styles.disabledButton]}
                onPress={saveProfile}
                disabled={profileBusy}
              >
                <Text style={styles.primaryButtonLabel}>
                  {profileBusy ? 'Saving...' : 'Save Profile'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.profileActionWrap}>
              <Pressable
                style={[styles.dangerButton, authBusy && styles.disabledButton]}
                onPress={handleLogOut}
                disabled={authBusy}
              >
                <Text style={styles.secondaryButtonLabel}>{authBusy ? 'Signing Out...' : 'Sign Out'}</Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.bottomTabBar}>
        <TabButton
          label="Log"
          active={activeTab === 'log'}
          onPress={() => setActiveTab('log')}
          symbol="house.fill"
        />
        <TabButton
          label="Camera"
          active={activeTab === 'camera'}
          onPress={() => setActiveTab('camera')}
          symbol="camera.fill"
        />
        <TabButton
          label="Profile"
          active={activeTab === 'profile'}
          onPress={() => setActiveTab('profile')}
          symbol="person.crop.circle.fill"
        />
      </View>
    </SafeAreaView>
  );
}

function TabButton({
  label,
  active,
  symbol,
  onPress,
}: {
  label: string;
  active: boolean;
  symbol: SFSymbol;
  onPress: () => void;
}) {
  return (
    <Pressable style={[styles.tabButton, active && styles.tabButtonActive]} onPress={onPress}>
      <SymbolView name={symbol} size={20} tintColor={active ? '#FFFFFF' : '#E0E0E099'} />
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
    </Pressable>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <View style={styles.metricItem}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricSub}>{sub}</Text>
    </View>
  );
}

function SmallInput({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      keyboardType="numeric"
      placeholder={placeholder}
      placeholderTextColor="#E0E0E066"
      style={styles.smallInput}
    />
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#050505',
  },
  authLoadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  authLoadingText: {
    color: '#E0E0E0AA',
    fontSize: 14,
  },
  backgroundGlowOne: {
    position: 'absolute',
    top: -80,
    right: -120,
    width: 260,
    height: 260,
    borderRadius: 999,
    backgroundColor: '#8B000033',
  },
  backgroundGlowTwo: {
    position: 'absolute',
    bottom: 30,
    left: -90,
    width: 220,
    height: 220,
    borderRadius: 999,
    backgroundColor: '#4B008233',
  },
  headerWrap: {
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 8,
  },
  kicker: {
    color: '#E0E0E099',
    fontSize: 11,
    letterSpacing: 2,
    marginBottom: 6,
  },
  title: {
    color: '#E0E0E0',
    fontSize: 33,
    fontWeight: '900',
    letterSpacing: -0.7,
  },
  subtitle: {
    color: '#E0E0E0AA',
    marginTop: 3,
  },
  mainScroll: {
    flex: 1,
  },
  bottomTabBar: {
    position: 'absolute',
    left: 18,
    right: 18,
    bottom: 12,
    backgroundColor: '#111111',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 14,
    flexDirection: 'row',
    padding: 6,
    gap: 6,
    zIndex: 10,
  },
  tabButton: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    gap: 2,
  },
  tabButtonActive: {
    backgroundColor: '#8B0000',
  },
  tabLabel: {
    color: '#E0E0E099',
    fontWeight: '600',
  },
  tabLabelActive: {
    color: '#FFFFFF',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 120,
    gap: 14,
  },
  card: {
    backgroundColor: '#111111EE',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 16,
    padding: 14,
  },
  authCard: {
    marginTop: 16,
    marginHorizontal: 18,
    backgroundColor: '#111111EE',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 16,
    padding: 14,
  },
  cardTitle: {
    color: '#E0E0E0',
    fontWeight: '800',
    fontSize: 17,
    marginBottom: 8,
  },
  sectionTitle: {
    color: '#E0E0E0',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 6,
  },
  hintText: {
    color: '#E0E0E088',
    marginBottom: 10,
    fontSize: 12,
  },
  sectionGap: {
    marginTop: 14,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricItem: {
    flexBasis: '47%',
    backgroundColor: '#171717',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2A2A2A',
    padding: 10,
  },
  metricLabel: {
    color: '#E0E0E099',
    fontSize: 12,
  },
  metricValue: {
    color: '#E0E0E0',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 3,
  },
  metricSub: {
    color: '#E0E0E066',
    marginTop: 2,
    fontSize: 12,
  },
  input: {
    backgroundColor: '#181818',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 10,
    color: '#E0E0E0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  notesInput: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  inlineInputs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  smallInput: {
    flex: 1,
    backgroundColor: '#181818',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 10,
    color: '#E0E0E0',
    paddingHorizontal: 10,
    paddingVertical: 10,
    marginBottom: 10,
  },
  sexInput: {
    flex: 1,
  },
  inlineButtons: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  primaryButton: {
    backgroundColor: '#8B0000',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  flexButton: {
    flex: 1,
  },
  secondaryButton: {
    backgroundColor: '#1A1A1A',
    borderWidth: 1,
    borderColor: '#3A3A3A',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  secondaryButtonText: {
    color: '#E0E0E0',
    fontWeight: '700',
    fontSize: 12,
  },
  ghostDangerButton: {
    borderWidth: 1,
    borderColor: '#6D2222',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  ghostDangerText: {
    color: '#FFB0B0',
    fontWeight: '700',
    fontSize: 12,
  },
  disabledButton: {
    opacity: 0.55,
  },
  primaryButtonLabel: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  authErrorText: {
    color: '#FF7E7E',
    marginBottom: 10,
    fontSize: 12,
  },
  authInfoText: {
    color: '#84D7A8',
    marginBottom: 10,
    fontSize: 12,
  },
  ghostButton: {
    borderWidth: 1,
    borderColor: '#3A3A3A',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  ghostButtonLabel: {
    color: '#E0E0E0AA',
    fontWeight: '600',
  },
  resetButton: {
    paddingTop: 12,
    alignItems: 'center',
  },
  resetButtonLabel: {
    color: '#B6C9FF',
    fontWeight: '600',
    fontSize: 13,
  },
  listWrap: {
    gap: 8,
  },
  listRow: {
    backgroundColor: '#171717',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 10,
    padding: 10,
  },
  listMain: {
    color: '#E0E0E0',
    fontWeight: '700',
  },
  listSub: {
    color: '#E0E0E099',
    marginTop: 3,
    fontSize: 12,
    marginBottom: 8,
  },
  rowDeleteButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#2A2A2A',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  rowActionGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  rowEditButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#1F2632',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  rowEditText: {
    color: '#A7C6FF',
    fontWeight: '700',
    fontSize: 12,
  },
  rowDeleteText: {
    color: '#FFB0B0',
    fontWeight: '700',
    fontSize: 12,
  },
  emptyText: {
    color: '#E0E0E080',
    fontSize: 13,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
    paddingVertical: 10,
  },
  profileActionWrap: {
    marginTop: 14,
  },
  dangerButton: {
    backgroundColor: '#7A1111',
    borderRadius: 10,
    alignItems: 'center',
    paddingVertical: 11,
  },
  secondaryButtonLabel: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  infoLabel: {
    color: '#E0E0E099',
  },
  infoValue: {
    color: '#E0E0E0',
    fontWeight: '600',
    maxWidth: '65%',
    textAlign: 'right',
  },
  scanItemCard: {
    backgroundColor: '#171717',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 10,
    padding: 10,
  },
  scanItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  scanItemSource: {
    color: '#E0E0E088',
    fontSize: 12,
  },
  scanNoteInput: {
    minHeight: 72,
    textAlignVertical: 'top',
    marginBottom: 8,
  },
});
