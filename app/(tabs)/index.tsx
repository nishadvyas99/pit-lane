import { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Animated,
  RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import { useFonts } from "expo-font";
import { Rajdhani_700Bold } from "@expo-google-fonts/rajdhani";
import { Inter_400Regular, Inter_600SemiBold } from "@expo-google-fonts/inter";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../lib/supabase";
import { ErrorCard } from "../../components/ErrorCard";
import { useAuthStore } from "../../stores/authStore";
import { useRaceStore } from "../../stores/raceStore";
import type { ScoreBreakdown } from "../../lib/scoring";
import type { Score, Profile } from "../../lib/supabase";

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const C = {
  bg: "#0A0A0A",
  card: "#111111",
  cardBorder: "#1E1E1E",
  red: "#E8002D",
  white: "#FFFFFF",
  subtext: "#888888",
  dim: "#444444",
  locked: "#2A2A2A",
  lockedText: "#666666",
  chipBg: "#1A1A1A",
  chipBorder: "#2A2A2A",
  gold: "#FFD700",
  silver: "#C0C0C0",
  bronze: "#CD7F32",
};

const ONE_HOUR_MS = 60 * 60 * 1000;

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

function getCountdown(raceStart: string) {
  const diff = new Date(raceStart).getTime() - Date.now();
  if (diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  const days    = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours   = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);
  return { days, hours, minutes, seconds, expired: false };
}

function isLocked(raceStart: string) {
  return new Date(raceStart).getTime() - Date.now() < ONE_HOUR_MS;
}

function initials(username: string) {
  return username.slice(0, 2).toUpperCase();
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

const MEDAL_COLORS = [C.gold, C.silver, C.bronze];

// ─────────────────────────────────────────────
// SKELETON BLOCK
// ─────────────────────────────────────────────

function Skeleton({ width, height, style }: { width: number | string; height: number; style?: object }) {
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.7, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.3, duration: 700, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, []);

  return (
    <Animated.View
      style={[
        { width, height, backgroundColor: C.cardBorder, borderRadius: 6, opacity },
        style,
      ]}
    />
  );
}

// ─────────────────────────────────────────────
// COUNTDOWN UNIT
// ─────────────────────────────────────────────

function CountdownUnit({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.countdownUnit}>
      <Text style={styles.countdownValue}>{pad(value)}</Text>
      <Text style={styles.countdownLabel}>{label}</Text>
    </View>
  );
}

// ─────────────────────────────────────────────
// SCORE CHIP
// ─────────────────────────────────────────────

function ScoreChip({ label, points }: { label: string; points: number }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipLabel}>{label}</Text>
      <Text style={[styles.chipPoints, points > 0 && styles.chipPointsActive]}>
        {points > 0 ? `+${points}` : "0"}
      </Text>
    </View>
  );
}

// ─────────────────────────────────────────────
// LEADERBOARD ROW
// ─────────────────────────────────────────────

function LeaderRow({ rank, username, points }: { rank: number; username: string; points: number }) {
  const medalColor = MEDAL_COLORS[rank - 1];
  return (
    <View style={styles.leaderRow}>
      <Text style={[styles.leaderRank, { color: medalColor ?? C.subtext }]}>
        {rank}
      </Text>
      <Text style={styles.leaderUsername} numberOfLines={1}>{username}</Text>
      <Text style={styles.leaderPoints}>{points} pts</Text>
    </View>
  );
}

// ─────────────────────────────────────────────
// HOME SCREEN
// ─────────────────────────────────────────────

export default function HomeScreen() {
  const router = useRouter();
  const { profile } = useAuthStore();
  const { nextRace, fetchNextRace, isLoading: raceLoading } = useRaceStore();

  const [countdown, setCountdown] = useState(
    nextRace ? getCountdown(nextRace.race_start) : null
  );
  const [lastScore, setLastScore] = useState<Score | null>(null);
  const [topProfiles, setTopProfiles] = useState<Profile[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRaceOpen, setLastRaceOpen] = useState(true);

  const [fontsLoaded] = useFonts({ Rajdhani_700Bold, Inter_400Regular, Inter_600SemiBold });

  // ── Live countdown ─────────────────────────

  useEffect(() => {
    if (!nextRace) return;
    setCountdown(getCountdown(nextRace.race_start));
    const id = setInterval(() => setCountdown(getCountdown(nextRace.race_start)), 1000);
    return () => clearInterval(id);
  }, [nextRace]);

  // ── Data fetching ──────────────────────────

  const loadData = useCallback(async () => {
    try {
      setFetchError(false);
      await fetchNextRace();

      if (!profile?.id) { setDataLoading(false); return; }

      const [scoreRes, leaderRes] = await Promise.all([
        supabase
          .from("scores")
          .select("*")
          .eq("user_id", profile.id)
          .order("scored_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("profiles")
          .select("*")
          .order("total_points", { ascending: false })
          .limit(3),
      ]);

      if (scoreRes.error) throw scoreRes.error;
      if (leaderRes.error) throw leaderRes.error;

      setLastScore(scoreRes.data ?? null);
      setTopProfiles(leaderRes.data ?? []);
      setDataLoading(false);
    } catch {
      setFetchError(true);
      setDataLoading(false);
    }
  }, [profile?.id]);

  useEffect(() => { loadData(); }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setFetchError(false);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  if (!fontsLoaded) return null;

  const locked = nextRace ? isLocked(nextRace.race_start) : false;
  const breakdown = lastScore?.breakdown as ScoreBreakdown | null;

  // ── Render ────────────────────────────────

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.red}
          />
        }
      >
        {/* ── 1. HEADER ── */}
        <View style={styles.header}>
          <Text style={styles.greeting}>
            Hey {profile?.username ?? "Racer"} 👋
          </Text>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {initials(profile?.username ?? "?")}
            </Text>
          </View>
        </View>

        {/* ── Error state ── */}
        {fetchError && (
          <ErrorCard
            message="Could not load data. Pull down to retry."
            onRetry={loadData}
          />
        )}

        {/* ── 2. NEXT RACE CARD ── */}
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Text style={styles.sectionLabel}>NEXT RACE</Text>
            {!raceLoading && nextRace && (
              <View style={[styles.badge, locked ? styles.badgeLocked : styles.badgeOpen]}>
                <Text style={[styles.badgeText, locked ? styles.badgeTextLocked : styles.badgeTextOpen]}>
                  {locked ? "LOCKED" : "OPEN"}
                </Text>
              </View>
            )}
          </View>

          {raceLoading || dataLoading ? (
            <View style={{ gap: 10 }}>
              <Skeleton width="70%" height={28} />
              <Skeleton width="50%" height={18} />
              <View style={[styles.countdownRow, { gap: 12, marginTop: 20 }]}>
                {[0,1,2,3].map(i => <Skeleton key={i} width={60} height={56} />)}
              </View>
              <Skeleton width="100%" height={50} style={{ marginTop: 16 }} />
            </View>
          ) : nextRace ? (
            <>
              <Text style={styles.raceName}>{nextRace.name}</Text>
              <Text style={styles.raceCircuit}>
                {nextRace.circuit} · {nextRace.country}
              </Text>

              {/* Countdown */}
              {countdown && !countdown.expired ? (
                <View style={styles.countdownRow}>
                  <CountdownUnit value={countdown.days}    label="DAYS" />
                  <Text style={styles.countdownSep}>:</Text>
                  <CountdownUnit value={countdown.hours}   label="HRS" />
                  <Text style={styles.countdownSep}>:</Text>
                  <CountdownUnit value={countdown.minutes} label="MIN" />
                  <Text style={styles.countdownSep}>:</Text>
                  <CountdownUnit value={countdown.seconds} label="SEC" />
                </View>
              ) : (
                <Text style={styles.raceUnderway}>Race underway</Text>
              )}

              {/* CTA */}
              <TouchableOpacity
                style={[styles.picksButton, locked && styles.picksButtonLocked]}
                onPress={() => router.push("/(tabs)/predict")}
                disabled={locked}
                activeOpacity={0.85}
              >
                <Text style={[styles.picksButtonText, locked && styles.picksButtonTextLocked]}>
                  {locked ? "Picks Locked" : "Make Your Picks →"}
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <Text style={styles.emptyText}>No upcoming races scheduled.</Text>
          )}
        </View>

        {/* ── 3. YOUR LAST RACE ── */}
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.cardTitleRow}
            onPress={() => setLastRaceOpen((v) => !v)}
            activeOpacity={0.7}
          >
            <Text style={styles.sectionLabel}>YOUR LAST RACE</Text>
            <Text style={styles.collapseChevron}>{lastRaceOpen ? "▲" : "▼"}</Text>
          </TouchableOpacity>

          {lastRaceOpen && (
            dataLoading ? (
              <View style={{ gap: 10 }}>
                <Skeleton width="50%" height={36} />
                <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                  {[0,1,2,3].map(i => <Skeleton key={i} width={80} height={36} />)}
                </View>
              </View>
            ) : lastScore && breakdown ? (
              <>
                <Text style={styles.lastScoreTotal}>
                  {lastScore.is_perfect_race ? "🏆 " : ""}
                  {lastScore.total_points} pts
                </Text>

                <View style={styles.chipRow}>
                  <ScoreChip label="Podium"       points={breakdown.podium.subtotal} />
                  <ScoreChip label="Fastest Lap"  points={breakdown.fastestLap.points} />
                  <ScoreChip label="DNF"          points={breakdown.dnf.subtotal} />
                  <ScoreChip label="H2H"          points={breakdown.h2h.subtotal} />
                  {breakdown.perfectRaceBonus > 0 && (
                    <ScoreChip label="Perfect 🏆"  points={breakdown.perfectRaceBonus} />
                  )}
                </View>

                <TouchableOpacity
                  onPress={() => router.push("/(tabs)/history")}
                  activeOpacity={0.7}
                >
                  <Text style={styles.seeMoreLink}>See full history →</Text>
                </TouchableOpacity>
              </>
            ) : (
              <Text style={styles.emptyText}>
                No scores yet — make your first prediction!
              </Text>
            )
          )}
        </View>

        {/* ── 4. LEADERBOARD SNAPSHOT ── */}
        <View style={[styles.card, { marginBottom: 32 }]}>
          <View style={styles.cardTitleRow}>
            <Text style={styles.sectionLabel}>LEADERBOARD</Text>
          </View>

          {dataLoading ? (
            <View style={{ gap: 12 }}>
              {[0,1,2].map(i => <Skeleton key={i} width="100%" height={32} />)}
            </View>
          ) : topProfiles.length > 0 ? (
            <>
              {topProfiles.map((p, i) => (
                <LeaderRow
                  key={p.id}
                  rank={i + 1}
                  username={p.username}
                  points={p.total_points}
                />
              ))}

              <View style={styles.divider} />

              <TouchableOpacity
                onPress={() => router.push("/(tabs)/leaderboard")}
                activeOpacity={0.7}
              >
                <Text style={styles.seeMoreLink}>See full leaderboard →</Text>
              </TouchableOpacity>
            </>
          ) : (
            <Text style={styles.emptyText}>No scores yet this season.</Text>
          )}
        </View>
      </ScrollView>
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
    backgroundColor: C.bg,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },

  // Header
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
    paddingVertical: 4,
  },
  greeting: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 26,
    color: C.white,
    letterSpacing: 0.5,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.red,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 15,
    color: C.white,
    letterSpacing: 1,
  },

  // Card
  card: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 12,
    padding: 18,
    marginBottom: 16,
  },
  cardTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  sectionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: C.subtext,
    letterSpacing: 1.5,
  },
  collapseChevron: {
    color: C.dim,
    fontSize: 11,
  },

  // Badge
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 4,
  },
  badgeOpen: {
    backgroundColor: "#0D2B14",
    borderWidth: 1,
    borderColor: "#1A6B2A",
  },
  badgeLocked: {
    backgroundColor: "#1A1A1A",
    borderWidth: 1,
    borderColor: C.dim,
  },
  badgeText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 1,
  },
  badgeTextOpen: { color: "#4ADE80" },
  badgeTextLocked: { color: C.lockedText },

  // Race card
  raceName: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 24,
    color: C.white,
    letterSpacing: 0.3,
    marginBottom: 4,
  },
  raceCircuit: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: C.subtext,
    marginBottom: 20,
  },
  raceUnderway: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: C.red,
    marginBottom: 16,
  },

  // Countdown
  countdownRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginBottom: 20,
  },
  countdownUnit: {
    alignItems: "center",
    minWidth: 56,
    backgroundColor: "#0A0A0A",
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: C.cardBorder,
  },
  countdownValue: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 28,
    color: C.white,
    letterSpacing: 1,
  },
  countdownLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 9,
    color: C.subtext,
    letterSpacing: 1.5,
    marginTop: 2,
  },
  countdownSep: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 24,
    color: C.dim,
    marginBottom: 12,
  },

  // Picks button
  picksButton: {
    height: 50,
    backgroundColor: C.red,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  picksButtonLocked: {
    backgroundColor: C.locked,
  },
  picksButtonText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 17,
    color: C.white,
    letterSpacing: 1,
  },
  picksButtonTextLocked: {
    color: C.lockedText,
  },

  // Last race
  lastScoreTotal: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 40,
    color: C.white,
    marginBottom: 14,
    letterSpacing: 0.5,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    backgroundColor: C.chipBg,
    borderWidth: 1,
    borderColor: C.chipBorder,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: "center",
  },
  chipLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    color: C.subtext,
    letterSpacing: 0.5,
  },
  chipPoints: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 16,
    color: C.dim,
    marginTop: 1,
  },
  chipPointsActive: {
    color: C.white,
  },

  // Leaderboard
  leaderRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.cardBorder,
    gap: 12,
  },
  leaderRank: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 18,
    width: 24,
    textAlign: "center",
  },
  leaderUsername: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: C.white,
    flex: 1,
  },
  leaderPoints: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 16,
    color: C.subtext,
  },

  // Shared
  divider: {
    height: 1,
    backgroundColor: C.cardBorder,
    marginVertical: 12,
  },
  seeMoreLink: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: C.red,
    textAlign: "right",
  },
  emptyText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: C.subtext,
    textAlign: "center",
    paddingVertical: 8,
  },
});
