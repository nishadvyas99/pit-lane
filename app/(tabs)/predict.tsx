import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import { Rajdhani_700Bold } from "@expo-google-fonts/rajdhani";
import { Inter_400Regular, Inter_600SemiBold } from "@expo-google-fonts/inter";
import { useAuthStore } from "../../stores/authStore";
import { useRaceStore } from "../../stores/raceStore";
import { usePredictionStore } from "../../stores/predictionStore";
import { PodiumPicker } from "../../components/PredictionForm/PodiumPicker";
import { PropBets } from "../../components/PredictionForm/PropBets";
import { HeadToHead } from "../../components/PredictionForm/HeadToHead";
import type { H2HMatchup } from "../../lib/supabase";

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const C = {
  bg:           "#0A0A0A",
  card:         "#111111",
  cardBorder:   "#1E1E1E",
  red:          "#E8002D",
  white:        "#FFFFFF",
  subtext:      "#888888",
  dim:          "#333333",
  lockedBg:     "#0F0F0F",
  progressBg:   "#1A1A1A",
  progressFill: "#E8002D",
  toastBg:      "#0D2B14",
  toastBorder:  "#1A6B2A",
  toastText:    "#4ADE80",
  warnText:     "#F59E0B",
};

const ONE_HOUR_MS  = 60 * 60 * 1000;
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

function msUntilRace(raceStart: string): number {
  return new Date(raceStart).getTime() - Date.now();
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return "Now";
  const totalSec = Math.floor(ms / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

/** Returns a completion score 0–5 based on which sections are filled */
function completionCount(pred: {
  podium: { p1: string | null; p2: string | null; p3: string | null };
  fastestLap: string | null;
  dnfPicks: string[];
  h2hPicks: { matchupId: string; pickedWinner: string }[];
}): number {
  let count = 0;
  if (pred.podium.p1) count++;
  if (pred.podium.p2) count++;
  if (pred.podium.p3) count++;
  if (pred.fastestLap) count++;
  if (pred.dnfPicks.length >= 1) count++;
  return count; // max 5 before H2H; H2H counted separately
}

function h2hCount(picks: { matchupId: string; pickedWinner: string }[]): number {
  return picks.filter((p) => p.pickedWinner !== "").length;
}

/** All 5 base categories + all 3 H2H = 8 total checkpoints */
function totalPicksMade(pred: {
  podium: { p1: string | null; p2: string | null; p3: string | null };
  fastestLap: string | null;
  dnfPicks: string[];
  h2hPicks: { matchupId: string; pickedWinner: string }[];
}): { made: number; total: number; ready: boolean } {
  const base = completionCount(pred);
  const h2h  = h2hCount(pred.h2hPicks);
  const made  = base + h2h;
  const total = 8; // p1+p2+p3+fl+dnf + 3×H2H
  const ready =
    !!pred.podium.p1 &&
    !!pred.podium.p2 &&
    !!pred.podium.p3 &&
    !!pred.fastestLap &&
    pred.dnfPicks.length >= 1 &&
    h2h === 3;
  return { made, total, ready };
}

// ─────────────────────────────────────────────
// LOCKED OVERLAY
// ─────────────────────────────────────────────

function LockedCard() {
  return (
    <View style={styles.lockedCard}>
      <Ionicons name="lock-closed" size={40} color={C.subtext} />
      <Text style={styles.lockedTitle}>PICKS LOCKED</Text>
      <Text style={styles.lockedSub}>Predictions closed for this race</Text>
    </View>
  );
}

// ─────────────────────────────────────────────
// TOAST
// ─────────────────────────────────────────────

interface ToastProps { message: string }

function Toast({ message }: ToastProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(opacity,     { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 0 }),
      Animated.spring(translateY,  { toValue: 0, useNativeDriver: true, speed: 20, bounciness: 4 }),
    ]).start();
  }, []);

  return (
    <Animated.View style={[styles.toast, { opacity, transform: [{ translateY }] }]}>
      <Text style={styles.toastText}>{message}</Text>
    </Animated.View>
  );
}

// ─────────────────────────────────────────────
// PREDICT SCREEN
// ─────────────────────────────────────────────

export default function PredictScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const { nextRace, isLoading: raceLoading } = useRaceStore();
  const {
    currentPrediction,
    isSubmitting,
    isLocked,
    fetchExistingPrediction,
    submitPrediction,
    clearPrediction,
  } = usePredictionStore();

  const [countdownMs, setCountdownMs] = useState(
    nextRace ? msUntilRace(nextRace.race_start) : Infinity
  );
  const [toast, setToast] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [fontsLoaded] = useFonts({ Rajdhani_700Bold, Inter_400Regular, Inter_600SemiBold });

  // ── Load existing prediction ───────────────

  useEffect(() => {
    if (!user?.id || !nextRace?.id) return;
    clearPrediction();
    fetchExistingPrediction(user.id, nextRace.id);
  }, [user?.id, nextRace?.id]);

  // ── Live countdown ─────────────────────────

  useEffect(() => {
    if (!nextRace) return;
    setCountdownMs(msUntilRace(nextRace.race_start));
    const id = setInterval(
      () => setCountdownMs(msUntilRace(nextRace.race_start)),
      1000
    );
    return () => clearInterval(id);
  }, [nextRace?.race_start]);

  // ── Toast auto-dismiss ─────────────────────

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(id);
  }, [toast]);

  // ── Submit ─────────────────────────────────

  const handleSubmit = useCallback(async () => {
    if (!user?.id || !nextRace?.id) return;
    setSubmitError(null);
    try {
      await submitPrediction(user.id, nextRace.id);
      setToast("Picks locked in! 🏁");
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : "Submission failed.");
    }
  }, [user?.id, nextRace?.id, submitPrediction]);

  // ── Font guard ─────────────────────────────

  if (!fontsLoaded) return null;

  // ── Derived state ──────────────────────────

  const raceLocked = isLocked || countdownMs < ONE_HOUR_MS;
  const { made, total, ready } = totalPicksMade(currentPrediction);
  const progressPct = made / total;
  const countdownSoon = countdownMs < SIX_HOURS_MS;
  const h2hMatchups = (nextRace?.h2h_matchups ?? []) as H2HMatchup[];

  // ── Empty / loading state ──────────────────

  if (raceLoading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.centerFill}>
          <ActivityIndicator color={C.red} />
        </View>
      </SafeAreaView>
    );
  }

  if (!nextRace) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.centerFill}>
          <Ionicons name="flag-outline" size={40} color={C.subtext} />
          <Text style={styles.emptyText}>No upcoming race to predict.</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ── Main render ────────────────────────────

  const roundLabel = `R${nextRace.f1_round} · ${nextRace.name.replace(" Grand Prix", " GP")}`;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Toast */}
      {toast && (
        <View style={styles.toastContainer}>
          <Toast message={toast} />
        </View>
      )}

      {/* Scrollable content */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 100 }, // space for sticky bar
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Race header ── */}
        <View style={styles.raceHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.roundLabel}>{roundLabel}</Text>
            <Text style={styles.circuitLabel}>{nextRace.circuit}</Text>
          </View>

          {/* Countdown chip */}
          <View style={[styles.countdownChip, countdownSoon && styles.countdownChipRed]}>
            <Ionicons
              name="time-outline"
              size={12}
              color={countdownSoon ? C.red : C.subtext}
              style={{ marginRight: 4 }}
            />
            <Text style={[styles.countdownChipText, countdownSoon && styles.countdownChipTextRed]}>
              {raceLocked ? "Locked" : `Closes in ${formatCountdown(countdownMs)}`}
            </Text>
          </View>
        </View>

        {/* ── Locked overlay card ── */}
        {raceLocked && <LockedCard />}

        {/* ── Prediction sections ── */}
        <View style={raceLocked ? styles.readonlyOverlay : undefined} pointerEvents={raceLocked ? "none" : "auto"}>
          <View style={styles.section}>
            <PodiumPicker />
          </View>

          <View style={styles.sectionDivider} />

          <View style={styles.section}>
            <PropBets />
          </View>

          <View style={styles.sectionDivider} />

          <View style={styles.section}>
            <HeadToHead matchups={h2hMatchups} />
          </View>
        </View>
      </ScrollView>

      {/* ── Sticky bottom bar ── */}
      {!raceLocked && (
        <View style={[styles.stickyBar, { paddingBottom: insets.bottom + 12 }]}>
          {/* Progress */}
          <View style={styles.progressRow}>
            <Text style={styles.progressLabel}>
              {made} / {total} picks made
            </Text>
            {ready && (
              <Text style={styles.progressReady}>Ready to submit ✓</Text>
            )}
          </View>

          <View style={styles.progressTrack}>
            <Animated.View
              style={[styles.progressFill, { width: `${progressPct * 100}%` }]}
            />
          </View>

          {/* Submit error */}
          {submitError && (
            <Text style={styles.submitError} numberOfLines={3}>
              {submitError}
            </Text>
          )}

          {/* Submit button */}
          <TouchableOpacity
            style={[styles.submitBtn, (!ready || isSubmitting) && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={!ready || isSubmitting}
            activeOpacity={0.85}
          >
            {isSubmitting ? (
              <ActivityIndicator color={C.white} />
            ) : (
              <Text style={styles.submitBtnText}>SUBMIT PICKS</Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

// ─────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: C.bg,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  centerFill: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  emptyText: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: C.subtext,
  },

  // Race header
  raceHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 20,
    gap: 12,
  },
  roundLabel: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 22,
    color: C.white,
    letterSpacing: 0.4,
  },
  circuitLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: C.subtext,
    marginTop: 2,
  },
  countdownChip: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.dim,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 2,
  },
  countdownChipRed: {
    borderColor: C.red,
    backgroundColor: "rgba(232,0,45,0.08)",
  },
  countdownChipText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: C.subtext,
    letterSpacing: 0.3,
  },
  countdownChipTextRed: {
    color: C.red,
  },

  // Locked
  lockedCard: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 12,
    padding: 28,
    alignItems: "center",
    gap: 10,
    marginBottom: 20,
  },
  lockedTitle: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 24,
    color: C.white,
    letterSpacing: 4,
    marginTop: 4,
  },
  lockedSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: C.subtext,
  },

  // Readonly dimming when locked
  readonlyOverlay: {
    opacity: 0.45,
  },

  // Sections
  section: {
    paddingVertical: 20,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: C.cardBorder,
  },

  // Sticky bar
  stickyBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.cardBorder,
    paddingTop: 14,
    paddingHorizontal: 16,
  },
  progressRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  progressLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: C.subtext,
  },
  progressReady: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: C.toastText,
  },
  progressTrack: {
    height: 3,
    backgroundColor: C.progressBg,
    borderRadius: 2,
    marginBottom: 14,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: C.progressFill,
    borderRadius: 2,
  },

  // Submit error
  submitError: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: C.warnText,
    marginBottom: 10,
    lineHeight: 18,
  },

  // Submit button
  submitBtn: {
    height: 52,
    backgroundColor: C.red,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  submitBtnDisabled: {
    opacity: 0.4,
  },
  submitBtnText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 18,
    color: C.white,
    letterSpacing: 2,
  },

  // Toast
  toastContainer: {
    position: "absolute",
    top: 60,
    left: 20,
    right: 20,
    zIndex: 999,
  },
  toast: {
    backgroundColor: C.toastBg,
    borderWidth: 1,
    borderColor: C.toastBorder,
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 18,
    alignItems: "center",
  },
  toastText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: C.toastText,
    letterSpacing: 0.2,
  },
});
