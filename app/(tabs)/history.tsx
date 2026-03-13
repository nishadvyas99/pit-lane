import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import { Rajdhani_700Bold } from "@expo-google-fonts/rajdhani";
import { Inter_400Regular, Inter_600SemiBold } from "@expo-google-fonts/inter";
import { supabase } from "../../lib/supabase";
import { ErrorCard } from "../../components/ErrorCard";
import { useAuthStore } from "../../stores/authStore";
import { DRIVERS_2026 } from "../../components/DriverCard";
import type { ScoreBreakdown } from "../../lib/scoring";
import type { Race, Score } from "../../lib/supabase";

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const C = {
  bg:         "#0A0A0A",
  card:       "#111111",
  cardBorder: "#1E1E1E",
  red:        "#E8002D",
  white:      "#FFFFFF",
  subtext:    "#888888",
  dim:        "#333333",
  green:      "#4ADE80",
  yellow:     "#F59E0B",
  chipBg:     "#1A1A1A",
  chipBorder: "#2A2A2A",
  exact:      "#4ADE80",
  wrongPos:   "#F59E0B",
  miss:       "#EF4444",
};

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────

interface PredictionRow {
  podium_p1: string;
  podium_p2: string;
  podium_p3: string;
  fastest_lap: string;
  dnf_picks: string[];
  h2h_picks: { matchupId: string; pickedWinner: string }[];
}

interface RaceResultRow {
  p1: string;
  p2: string;
  p3: string;
  fastest_lap: string;
  dnf_drivers: string[];
  h2h_winners: { matchupId: string; winner: string }[];
}

interface HistoryItem {
  race: Race;
  score: Score | null;
  prediction: PredictionRow | null;
  result: RaceResultRow | null;
}

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

function driverName(id: string): string {
  return DRIVERS_2026[id]?.name ?? id;
}

function pointsColor(pts: number): string {
  if (pts > 50) return C.green;
  if (pts >= 25) return C.yellow;
  return C.red;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// ─────────────────────────────────────────────
// SKELETON CARD
// ─────────────────────────────────────────────

function SkeletonCard() {
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.65, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.3,  duration: 700, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, []);

  return (
    <Animated.View style={[styles.skeletonCard, { opacity }]}>
      <View style={styles.skeletonTitle} />
      <View style={styles.skeletonPts} />
    </Animated.View>
  );
}

// ─────────────────────────────────────────────
// PODIUM BREAKDOWN
// ─────────────────────────────────────────────

interface PodiumBreakdownProps {
  prediction: PredictionRow;
  result: RaceResultRow;
  breakdown: ScoreBreakdown;
}

function PodiumBreakdown({ prediction, result, breakdown }: PodiumBreakdownProps) {
  const rows: { pos: string; pick: string; actual: string; pts: number }[] = [
    { pos: "P1", pick: prediction.podium_p1, actual: result.p1, pts: breakdown.podium.p1Points },
    { pos: "P2", pick: prediction.podium_p2, actual: result.p2, pts: breakdown.podium.p2Points },
    { pos: "P3", pick: prediction.podium_p3, actual: result.p3, pts: breakdown.podium.p3Points },
  ];

  const actualSet = new Set([result.p1, result.p2, result.p3]);

  function rowColor(pick: string, actual: string): string {
    if (pick === actual) return C.exact;
    if (actualSet.has(pick)) return C.wrongPos;
    return C.miss;
  }

  return (
    <View style={styles.breakdownSection}>
      <View style={styles.breakdownHeader}>
        <Text style={styles.breakdownTitle}>PODIUM</Text>
        <Text style={styles.breakdownSubtotal}>{breakdown.podium.subtotal} pts</Text>
      </View>

      {rows.map(({ pos, pick, actual, pts }) => (
        <View key={pos} style={styles.breakdownRow}>
          <Text style={styles.breakdownPos}>{pos}</Text>
          <Text style={[styles.breakdownPick, { color: rowColor(pick, actual) }]}>
            {driverName(pick)}
          </Text>
          <Text style={styles.breakdownArrow}>→</Text>
          <Text style={styles.breakdownActual}>{driverName(actual)}</Text>
          <Text style={[styles.breakdownPts, { color: pts > 0 ? C.green : C.subtext }]}>
            +{pts}
          </Text>
        </View>
      ))}

      {breakdown.podium.perfectPodiumBonus > 0 && (
        <Text style={styles.bonusLine}>
          +{breakdown.podium.perfectPodiumBonus} perfect podium bonus
        </Text>
      )}
    </View>
  );
}

// ─────────────────────────────────────────────
// FASTEST LAP BREAKDOWN
// ─────────────────────────────────────────────

function FastestLapBreakdown({
  prediction,
  result,
  breakdown,
}: {
  prediction: PredictionRow;
  result: RaceResultRow;
  breakdown: ScoreBreakdown;
}) {
  const correct = prediction.fastest_lap === result.fastest_lap;

  return (
    <View style={styles.breakdownSection}>
      <View style={styles.breakdownHeader}>
        <Text style={styles.breakdownTitle}>FASTEST LAP</Text>
        <Text style={styles.breakdownSubtotal}>{breakdown.fastestLap.points} pts</Text>
      </View>
      <View style={styles.breakdownRow}>
        <Text style={[styles.breakdownPick, { color: correct ? C.exact : C.miss }]}>
          {driverName(prediction.fastest_lap)}
        </Text>
        <Text style={styles.breakdownArrow}>→</Text>
        <Text style={styles.breakdownActual}>{driverName(result.fastest_lap)}</Text>
        <Text style={[styles.breakdownPts, { color: correct ? C.green : C.subtext }]}>
          +{breakdown.fastestLap.points}
        </Text>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────
// DNF BREAKDOWN
// ─────────────────────────────────────────────

function DnfBreakdown({
  prediction,
  breakdown,
}: {
  prediction: PredictionRow;
  breakdown: ScoreBreakdown;
}) {
  const hitSet = new Set(breakdown.dnf.hits);

  return (
    <View style={styles.breakdownSection}>
      <View style={styles.breakdownHeader}>
        <Text style={styles.breakdownTitle}>DNF</Text>
        <Text style={styles.breakdownSubtotal}>{breakdown.dnf.subtotal} pts</Text>
      </View>
      <Text style={styles.dnfTierNote}>
        {breakdown.dnf.picksCount} pick{breakdown.dnf.picksCount !== 1 ? "s" : ""} · {breakdown.dnf.pointsPerHit} pts each
      </Text>

      <View style={styles.dnfChipRow}>
        {prediction.dnf_picks.map((dId) => {
          const hit = hitSet.has(dId);
          return (
            <View
              key={dId}
              style={[styles.dnfChip, { borderColor: hit ? C.exact : C.chipBorder }]}
            >
              <Text style={[styles.dnfChipText, { color: hit ? C.exact : C.miss }]}>
                {driverName(dId)}
              </Text>
              <Text style={[styles.dnfChipResult, { color: hit ? C.exact : C.miss }]}>
                {hit ? "✓" : "✗"}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────
// H2H BREAKDOWN
// ─────────────────────────────────────────────

function H2hBreakdown({
  prediction,
  result,
  breakdown,
}: {
  prediction: PredictionRow;
  result: RaceResultRow;
  breakdown: ScoreBreakdown;
}) {
  const winnerMap = Object.fromEntries(
    result.h2h_winners.map((w) => [w.matchupId, w.winner])
  );

  return (
    <View style={styles.breakdownSection}>
      <View style={styles.breakdownHeader}>
        <Text style={styles.breakdownTitle}>HEAD TO HEAD</Text>
        <Text style={styles.breakdownSubtotal}>{breakdown.h2h.subtotal} pts</Text>
      </View>

      {prediction.h2h_picks.map((pick) => {
        const resultRow = breakdown.h2h.results.find((r) => r.matchupId === pick.matchupId);
        const correct = resultRow?.correct ?? false;
        const actualWinner = winnerMap[pick.matchupId];

        return (
          <View key={pick.matchupId} style={styles.breakdownRow}>
            <Text style={[styles.breakdownPick, { color: correct ? C.exact : C.miss, flex: 1 }]}>
              {driverName(pick.pickedWinner)}
            </Text>
            <Text style={styles.breakdownArrow}>→</Text>
            <Text style={[styles.breakdownActual, { flex: 1 }]}>
              {actualWinner ? driverName(actualWinner) : "—"}
            </Text>
            <Text style={[styles.breakdownPts, { color: correct ? C.green : C.subtext }]}>
              +{resultRow?.points ?? 0}
            </Text>
          </View>
        );
      })}

      {breakdown.h2h.allCorrectBonus > 0 && (
        <Text style={styles.bonusLine}>+{breakdown.h2h.allCorrectBonus} all-correct bonus</Text>
      )}
    </View>
  );
}

// ─────────────────────────────────────────────
// PENDING PICKS (pre-race card)
// ─────────────────────────────────────────────

function PendingPicks({ prediction }: { prediction: PredictionRow }) {
  return (
    <View style={styles.pendingBlock}>
      <View style={styles.pendingHeader}>
        <Ionicons name="checkmark-circle" size={15} color={C.green} />
        <Text style={styles.pendingTitle}>Picks submitted ✓</Text>
      </View>

      <Text style={styles.pendingPick}>
        P1 {driverName(prediction.podium_p1)}  ·  P2 {driverName(prediction.podium_p2)}  ·  P3 {driverName(prediction.podium_p3)}
      </Text>
      <Text style={styles.pendingPick}>
        Fastest Lap: {driverName(prediction.fastest_lap)}
      </Text>
      <Text style={styles.pendingPick}>
        DNF: {prediction.dnf_picks.map(driverName).join(", ")}
      </Text>
    </View>
  );
}

// ─────────────────────────────────────────────
// RACE CARD
// ─────────────────────────────────────────────

function RaceHistoryCard({ item }: { item: HistoryItem }) {
  const [expanded, setExpanded] = useState(false);
  const { race, score, prediction, result } = item;

  const isCompleted = race.status === "completed";
  const breakdown = score?.breakdown as ScoreBreakdown | undefined;
  const pts = score?.total_points ?? null;

  return (
    <View style={styles.raceCard}>
      {/* ── Card header (always visible) ── */}
      <TouchableOpacity
        style={styles.raceCardHeader}
        onPress={() => setExpanded((v) => !v)}
        activeOpacity={0.75}
        disabled={!isCompleted && !prediction}
      >
        <View style={{ flex: 1 }}>
          <View style={styles.raceNameRow}>
            <Text style={styles.raceName} numberOfLines={1}>{race.name}</Text>
            <Text style={styles.raceRound}>R{race.f1_round}</Text>
          </View>
          <Text style={styles.raceDate}>{formatDate(race.race_start)}</Text>
        </View>

        {isCompleted && pts !== null ? (
          <View style={styles.ptsBlock}>
            <Text style={[styles.ptsValue, { color: pointsColor(pts) }]}>{pts}</Text>
            <Text style={styles.ptsLabel}>pts</Text>
            {score?.is_perfect_race && <Text style={styles.perfectBadge}>🏆</Text>}
          </View>
        ) : race.status === "upcoming" && prediction ? (
          <View style={styles.awaitingChip}>
            <Text style={styles.awaitingText}>Awaiting</Text>
          </View>
        ) : (
          <View style={styles.awaitingChip}>
            <Text style={styles.awaitingText}>No picks</Text>
          </View>
        )}

        {(isCompleted || prediction) && (
          <Ionicons
            name={expanded ? "chevron-up" : "chevron-down"}
            size={16}
            color={C.subtext}
            style={{ marginLeft: 8 }}
          />
        )}
      </TouchableOpacity>

      {/* ── Expanded detail ── */}
      {expanded && (
        <View style={styles.expandedBlock}>
          <View style={styles.expandDivider} />

          {isCompleted && prediction && result && breakdown ? (
            <>
              <PodiumBreakdown prediction={prediction} result={result} breakdown={breakdown} />
              <FastestLapBreakdown prediction={prediction} result={result} breakdown={breakdown} />
              <DnfBreakdown prediction={prediction} breakdown={breakdown} />
              <H2hBreakdown prediction={prediction} result={result} breakdown={breakdown} />
              {breakdown.perfectRaceBonus > 0 && (
                <View style={styles.perfectRaceBanner}>
                  <Text style={styles.perfectRaceBannerText}>
                    🏆 Perfect race! +{breakdown.perfectRaceBonus} bonus
                  </Text>
                </View>
              )}
            </>
          ) : prediction ? (
            <PendingPicks prediction={prediction} />
          ) : (
            <Text style={styles.noPicksText}>No prediction submitted for this race.</Text>
          )}
        </View>
      )}
    </View>
  );
}

// ─────────────────────────────────────────────
// HISTORY SCREEN
// ─────────────────────────────────────────────

export default function HistoryScreen() {
  const { profile } = useAuthStore();

  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);

  const [fontsLoaded] = useFonts({ Rajdhani_700Bold, Inter_400Regular, Inter_600SemiBold });

  // ── Data fetch ─────────────────────────────

  const loadHistory = useCallback(async () => {
    if (!profile?.id) return;
    try {
      setFetchError(false);
      const [racesRes, scoresRes, predsRes, resultsRes] = await Promise.all([
        supabase
          .from("races")
          .select("*")
          .eq("season", 2026)
          .order("race_start", { ascending: false }),
        supabase
          .from("scores")
          .select("*")
          .eq("user_id", profile.id),
        supabase
          .from("predictions")
          .select("*")
          .eq("user_id", profile.id),
        supabase
          .from("race_results")
          .select("*"),
      ]);

      if (racesRes.error) throw racesRes.error;
      if (scoresRes.error) throw scoresRes.error;
      if (predsRes.error) throw predsRes.error;
      if (resultsRes.error) throw resultsRes.error;

      const races: Race[]   = racesRes.data   ?? [];
      const scores: Score[] = scoresRes.data  ?? [];
      const predictions     = predsRes.data   ?? [];
      const raceResults     = resultsRes.data ?? [];

      const scoreMap  = Object.fromEntries(scores.map((s) => [s.race_id, s]));
      const predMap   = Object.fromEntries(predictions.map((p) => [p.race_id, p]));
      const resultMap = Object.fromEntries(raceResults.map((r) => [r.race_id, r]));

      const history: HistoryItem[] = races.map((race) => ({
        race,
        score:      scoreMap[race.id]  ?? null,
        prediction: predMap[race.id]   ?? null,
        result:     resultMap[race.id] ?? null,
      }));

      setItems(history);
      setLoading(false);
    } catch {
      setFetchError(true);
      setLoading(false);
    }
  }, [profile?.id]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  if (!fontsLoaded) return null;

  // ── Season stats ───────────────────────────

  const completedItems = items.filter((i) => i.race.status === "completed" && i.score);
  const totalPts       = completedItems.reduce((s, i) => s + (i.score?.total_points ?? 0), 0);
  const bestPts        = completedItems.reduce((m, i) => Math.max(m, i.score?.total_points ?? 0), 0);
  const perfectCount   = completedItems.filter((i) => i.score?.is_perfect_race).length;
  const avgPts         = completedItems.length > 0 ? Math.round(totalPts / completedItems.length) : 0;
  const racesPlayed    = completedItems.length;

  const statChips = [
    { icon: "🏎️", label: `${racesPlayed} race${racesPlayed !== 1 ? "s" : ""}` },
    { icon: "⚡", label: `${bestPts} pts best` },
    { icon: "🏆", label: `${perfectCount} perfect` },
    { icon: "📊", label: `${avgPts} avg` },
  ];

  // ── Render ─────────────────────────────────

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <Text style={styles.title}>MY HISTORY</Text>
        <View style={styles.seasonChip}>
          <Text style={styles.seasonChipText}>2026 · {totalPts} pts</Text>
        </View>
      </View>

      {/* ── Season stats bar ── */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.statsBar}
        contentContainerStyle={styles.statsBarContent}
      >
        {statChips.map((chip) => (
          <View key={chip.label} style={styles.statChip}>
            <Text style={styles.statChipText}>{chip.icon} {chip.label}</Text>
          </View>
        ))}
      </ScrollView>

      {/* ── Race history ── */}
      {fetchError ? (
        <ErrorCard
          message="Could not load history. Tap to retry."
          onRetry={loadHistory}
        />
      ) : loading ? (
        <FlatList
          data={[1, 2, 3, 4, 5]}
          keyExtractor={(i) => String(i)}
          contentContainerStyle={styles.listContent}
          renderItem={() => <SkeletonCard />}
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.race.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => <RaceHistoryCard item={item} />}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              Season hasn't started yet. Make your picks for the first race!
            </Text>
          }
        />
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

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.cardBorder,
  },
  title: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 28,
    color: C.white,
    letterSpacing: 3,
  },
  seasonChip: {
    backgroundColor: C.chipBg,
    borderWidth: 1,
    borderColor: C.chipBorder,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  seasonChipText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 14,
    color: C.white,
    letterSpacing: 1,
  },

  // Stats bar
  statsBar: {
    borderBottomWidth: 1,
    borderBottomColor: C.cardBorder,
  },
  statsBarContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  statChip: {
    backgroundColor: C.chipBg,
    borderWidth: 1,
    borderColor: C.chipBorder,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  statChipText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: C.white,
  },

  // List
  listContent: {
    padding: 16,
    gap: 10,
    paddingBottom: 32,
  },

  // Race card
  raceCard: {
    backgroundColor: C.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.cardBorder,
    overflow: "hidden",
    marginBottom: 10,
  },
  raceCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 10,
  },
  raceNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 2,
  },
  raceName: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 17,
    color: C.white,
    flex: 1,
  },
  raceRound: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: C.subtext,
    letterSpacing: 0.5,
  },
  raceDate: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: C.subtext,
  },
  ptsBlock: {
    alignItems: "flex-end",
    minWidth: 52,
  },
  ptsValue: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 28,
    lineHeight: 30,
  },
  ptsLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    color: C.subtext,
  },
  perfectBadge: {
    fontSize: 14,
    marginTop: 1,
  },
  awaitingChip: {
    borderWidth: 1,
    borderColor: C.dim,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  awaitingText: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: C.subtext,
  },

  // Expanded block
  expandedBlock: {
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  expandDivider: {
    height: 1,
    backgroundColor: C.cardBorder,
    marginBottom: 14,
  },

  // Breakdown sections
  breakdownSection: {
    marginBottom: 14,
  },
  breakdownHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  breakdownTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    color: C.subtext,
    letterSpacing: 1.5,
  },
  breakdownSubtotal: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 14,
    color: C.white,
  },
  breakdownRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 5,
  },
  breakdownPos: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: C.subtext,
    width: 20,
  },
  breakdownPick: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    flex: 1,
  },
  breakdownArrow: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: C.dim,
  },
  breakdownActual: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: C.subtext,
    flex: 1,
  },
  breakdownPts: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 14,
    width: 32,
    textAlign: "right",
  },
  bonusLine: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: C.yellow,
    marginTop: 4,
    marginLeft: 2,
  },

  // DNF chips
  dnfTierNote: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: C.subtext,
    marginBottom: 8,
  },
  dnfChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  dnfChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.chipBg,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 5,
  },
  dnfChipText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
  },
  dnfChipResult: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 14,
  },

  // Perfect race banner
  perfectRaceBanner: {
    backgroundColor: "rgba(255,215,0,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,215,0,0.3)",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: "center",
    marginTop: 4,
  },
  perfectRaceBannerText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: "#FFD700",
    letterSpacing: 0.3,
  },

  // Pending picks
  pendingBlock: {
    gap: 6,
  },
  pendingHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  pendingTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: C.green,
  },
  pendingPick: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: C.subtext,
    lineHeight: 18,
  },

  // Skeleton
  skeletonCard: {
    backgroundColor: C.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.cardBorder,
    padding: 14,
    marginBottom: 10,
    height: 72,
    gap: 10,
  },
  skeletonTitle: {
    height: 18,
    width: "60%",
    backgroundColor: C.cardBorder,
    borderRadius: 6,
  },
  skeletonPts: {
    height: 14,
    width: "30%",
    backgroundColor: C.cardBorder,
    borderRadius: 6,
  },

  // No picks / empty
  noPicksText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: C.subtext,
    textAlign: "center",
    paddingVertical: 8,
  },
  emptyText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: C.subtext,
    textAlign: "center",
    paddingTop: 40,
  },
});
