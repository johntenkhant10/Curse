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
import { type User } from 'firebase/auth';
import { AuthService } from './AuthService';
import { FoodService, type FoodEntry } from './FoodService';

type TabKey = 'log' | 'stats' | 'profile';

const DAILY_TARGETS = {
  calories: 2500,
  protein: 150,
  carbs: 260,
  fat: 80,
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
  const [foodName, setFoodName] = useState('');
  const [foodCalories, setFoodCalories] = useState('');
  const [foodProtein, setFoodProtein] = useState('');
  const [foodCarbs, setFoodCarbs] = useState('');
  const [foodFat, setFoodFat] = useState('');
  const [foodBusy, setFoodBusy] = useState(false);
  const [foodError, setFoodError] = useState<string | null>(null);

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
      setFoodError(null);
      return;
    }

    const unsubscribe = FoodService.subscribeToFoodLogs(
      user.uid,
      (entries) => {
        setFoods(entries);
        setFoodError(null);
      },
      (message) => {
        setFoodError(message);
      }
    );

    return unsubscribe;
  }, [user]);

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

  const nutritionScore = useMemo(() => {
    const proteinHit = Math.min(totals.protein / DAILY_TARGETS.protein, 1);
    const caloriesHit = Math.min(totals.calories / DAILY_TARGETS.calories, 1);
    const carbHit = Math.min(totals.carbs / DAILY_TARGETS.carbs, 1);
    const fatHit = Math.min(totals.fat / DAILY_TARGETS.fat, 1);
    return Math.round((proteinHit * 40 + caloriesHit * 30 + carbHit * 15 + fatHit * 15) * 100);
  }, [totals]);

  const nutritionNote = useMemo(() => {
    if (foods.length === 0) {
      return 'No food logs yet. Start by adding your first meal.';
    }
    if (totals.protein < 120) {
      return 'Protein is behind target. Add one more high-protein meal today.';
    }
    if (totals.calories < 1800) {
      return 'Calories are low for your target. Add a balanced snack or meal.';
    }
    return 'Great consistency. Keep logging and stay close to your daily targets.';
  }, [foods.length, totals.calories, totals.protein]);

  const clearFoodInputs = () => {
    setFoodName('');
    setFoodCalories('');
    setFoodProtein('');
    setFoodCarbs('');
    setFoodFat('');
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

    const response = await FoodService.addFoodLog(user.uid, {
      name: foodName,
      calories: Number(foodCalories) || 0,
      protein: Number(foodProtein) || 0,
      carbs: Number(foodCarbs) || 0,
      fat: Number(foodFat) || 0,
    });

    if (response.error) {
      setFoodError(response.error);
    } else {
      clearFoodInputs();
    }

    setFoodBusy(false);
  };

  const deleteFood = async (foodId: string) => {
    if (!user) return;

    setFoodBusy(true);
    const response = await FoodService.deleteFoodLog(user.uid, foodId);
    if (response.error) {
      setFoodError(response.error);
    }
    setFoodBusy(false);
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

      <View style={styles.headerWrap}>
        <Text style={styles.kicker}>JUJUTSU NUTRITION PROTOCOL</Text>
        <Text style={styles.title}>CURSED TRACKER</Text>
        <Text style={styles.subtitle}>Cloud synced food logging for {user.email ?? 'your account'}</Text>
      </View>

      <View style={styles.tabBar}>
        <TabButton label="Log" active={activeTab === 'log'} onPress={() => setActiveTab('log')} />
        <TabButton label="Stats" active={activeTab === 'stats'} onPress={() => setActiveTab('stats')} />
        <TabButton
          label="Profile"
          active={activeTab === 'profile'}
          onPress={() => setActiveTab('profile')}
        />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {activeTab === 'log' && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Daily Output</Text>
              <View style={styles.metricsRow}>
                <Metric label="Calories" value={`${totals.calories}`} sub={`/${DAILY_TARGETS.calories}`} />
                <Metric label="Protein" value={`${totals.protein}g`} sub={`/${DAILY_TARGETS.protein}g`} />
                <Metric label="Carbs" value={`${totals.carbs}g`} sub={`/${DAILY_TARGETS.carbs}g`} />
                <Metric label="Fat" value={`${totals.fat}g`} sub={`/${DAILY_TARGETS.fat}g`} />
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Log Food</Text>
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

              <Pressable
                style={[styles.primaryButton, foodBusy && styles.disabledButton]}
                onPress={addFood}
                disabled={foodBusy}
              >
                <Text style={styles.primaryButtonLabel}>{foodBusy ? 'Saving...' : 'Add Food Entry'}</Text>
              </Pressable>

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
                      <Pressable
                        style={[styles.rowDeleteButton, foodBusy && styles.disabledButton]}
                        onPress={() => deleteFood(item.id)}
                        disabled={foodBusy}
                      >
                        <Text style={styles.rowDeleteText}>Delete</Text>
                      </Pressable>
                    </View>
                  ))
                )}
              </View>
            </View>
          </>
        )}

        {activeTab === 'stats' && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Nutrition Consistency Score</Text>
              <Text style={styles.scoreValue}>{nutritionScore}</Text>
              <Text style={styles.scoreSub}>out of 100</Text>
              <Progress label="Calories" value={totals.calories} goal={DAILY_TARGETS.calories} />
              <Progress label="Protein" value={totals.protein} goal={DAILY_TARGETS.protein} />
              <Progress label="Carbs" value={totals.carbs} goal={DAILY_TARGETS.carbs} />
              <Progress label="Fat" value={totals.fat} goal={DAILY_TARGETS.fat} />
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Daily Assessment</Text>
              <Text style={styles.noteText}>{nutritionNote}</Text>
            </View>
          </>
        )}

        {activeTab === 'profile' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Profile</Text>
            <InfoRow label="Signed In" value={user.email ?? 'No email'} />
            <InfoRow label="Entries Logged" value={`${foods.length}`} />
            <InfoRow label="Target Calories" value={`${DAILY_TARGETS.calories}`} />
            <InfoRow label="Target Protein" value={`${DAILY_TARGETS.protein}g`} />
            <View style={styles.profileActionWrap}>
              <Pressable
                style={[styles.dangerButton, authBusy && styles.disabledButton]}
                onPress={handleLogOut}
                disabled={authBusy}
              >
                <Text style={styles.secondaryButtonLabel}>
                  {authBusy ? 'Signing Out...' : 'Sign Out'}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function TabButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={[styles.tabButton, active && styles.tabButtonActive]} onPress={onPress}>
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

function Progress({ label, value, goal }: { label: string; value: number; goal: number }) {
  const ratio = Math.max(0, Math.min(value / goal, 1));

  return (
    <View style={styles.progressWrap}>
      <View style={styles.progressLabels}>
        <Text style={styles.progressLabel}>{label}</Text>
        <Text style={styles.progressLabel}>
          {Math.round(value * 10) / 10} / {goal}
        </Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${ratio * 100}%` }]} />
      </View>
    </View>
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
  tabBar: {
    marginTop: 8,
    marginHorizontal: 18,
    backgroundColor: '#111111',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 14,
    flexDirection: 'row',
    padding: 4,
    gap: 6,
  },
  tabButton: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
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
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 30,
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
    marginBottom: 12,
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
  },
  primaryButton: {
    backgroundColor: '#8B0000',
    borderRadius: 10,
    alignItems: 'center',
    paddingVertical: 11,
    marginBottom: 12,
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
  rowDeleteText: {
    color: '#FFB0B0',
    fontWeight: '700',
    fontSize: 12,
  },
  emptyText: {
    color: '#E0E0E080',
    fontSize: 13,
  },
  scoreValue: {
    color: '#E0E0E0',
    fontSize: 50,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 56,
  },
  scoreSub: {
    color: '#E0E0E088',
    textAlign: 'center',
    marginBottom: 14,
  },
  progressWrap: {
    marginTop: 10,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  progressLabel: {
    color: '#E0E0E0AA',
    fontSize: 12,
  },
  progressTrack: {
    height: 9,
    borderRadius: 999,
    backgroundColor: '#2A2A2A',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#8B0000',
  },
  noteText: {
    color: '#E0E0E0CC',
    lineHeight: 21,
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
  },
});
