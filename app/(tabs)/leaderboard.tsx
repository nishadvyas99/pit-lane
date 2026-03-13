import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Clipboard,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import { Rajdhani_700Bold } from "@expo-google-fonts/rajdhani";
import { Inter_400Regular, Inter_600SemiBold } from "@expo-google-fonts/inter";
import { supabase } from "../../lib/supabase";
import { sortLeaderboard } from "../../lib/scoring";
import { useAuthStore } from "../../stores/authStore";
import { useToast } from "../../components/Toast";
import { ErrorCard } from "../../components/ErrorCard";
import * as Haptics from "expo-haptics";
import type { Profile, Score } from "../../lib/supabase";
import type { LeaderboardEntry } from "../../lib/scoring";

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
  gold:         "#FFD700",
  silver:       "#C0C0C0",
  bronze:       "#CD7F32",
  chipBg:       "#1A1A1A",
  chipBorder:   "#2A2A2A",
  updatedText:  "#4ADE80",
  codeBg:       "#1A1A1A",
  codeBorder:   "#2A2A2A",
};

const MEDAL: Record<number, string> = { 1: C.gold, 2: C.silver, 3: C.bronze };

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

function initials(username: string): string {
  return username.slice(0, 2).toUpperCase();
}

function profileToEntry(p: Profile, rank: number): LeaderboardEntry {
  return {
    userId: p.id,
    username: p.username,
    totalPoints: p.total_points,
    racesPlayed: p.races_played,
    perfectRaces: p.perfect_races,
    avgPointsPerRace:
      p.races_played > 0
        ? Math.round(p.total_points / p.races_played)
        : 0,
  };
}

// ─────────────────────────────────────────────
// SKELETON ROW
// ─────────────────────────────────────────────

function SkeletonRow() {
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
    <Animated.View style={[styles.skeletonRow, { opacity }]}>
      <View style={styles.skeletonRank} />
      <View style={styles.skeletonName} />
      <View style={styles.skeletonPoints} />
    </Animated.View>
  );
}

// ─────────────────────────────────────────────
// LEADERBOARD ROW
// ─────────────────────────────────────────────

interface LeaderRowProps {
  rank: number;
  entry: LeaderboardEntry;
  isCurrentUser: boolean;
  onPress: () => void;
}

function LeaderboardRow({ rank, entry, isCurrentUser, onPress }: LeaderRowProps) {
  const medalColor = MEDAL[rank];

  return (
    <TouchableOpacity
      style={[
        styles.row,
        isCurrentUser && styles.rowCurrentUser,
      ]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      {/* Red accent for current user */}
      {isCurrentUser && <View style={styles.rowAccent} />}

      {/* Rank */}
      {medalColor ? (
        <View style={[styles.medalBadge, { borderColor: medalColor }]}>
          <Text style={[styles.medalText, { color: medalColor }]}>{rank}</Text>
        </View>
      ) : (
        <Text style={styles.rankText}>{rank}</Text>
      )}

      {/* Name + meta */}
      <View style={styles.rowMiddle}>
        <Text
          style={[styles.rowUsername, isCurrentUser && styles.rowUsernameHighlight]}
          numberOfLines={1}
        >
          {entry.username}
          {isCurrentUser ? " (you)" : ""}
        </Text>
        <View style={styles.rowMeta}>
          <Text style={styles.rowMetaText}>{entry.racesPlayed} races</Text>
          {entry.perfectRaces > 0 && (
            <Text style={styles.rowMetaText}>  🏆 {entry.perfectRaces}</Text>
          )}
        </View>
      </View>

      {/* Points */}
      <Text style={styles.rowPoints}>{entry.totalPoints}</Text>
      <Text style={styles.rowPtsLabel}> pts</Text>

      <Ionicons name="chevron-forward" size={14} color={C.dim} style={{ marginLeft: 4 }} />
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────────
// USER DETAIL MODAL
// ─────────────────────────────────────────────

interface UserDetailModalProps {
  entry: LeaderboardEntry | null;
  visible: boolean;
  onClose: () => void;
}

function UserDetailModal({ entry, visible, onClose }: UserDetailModalProps) {
  const insets = useSafeAreaInsets();
  const slideY = useRef(new Animated.Value(600)).current;
  const [recentScores, setRecentScores] = useState<Score[]>([]);

  // Animate in/out
  const prevVisible = useRef(false);
  if (visible !== prevVisible.current) {
    prevVisible.current = visible;
    if (visible) {
      Animated.spring(slideY, { toValue: 0, useNativeDriver: true, damping: 22, stiffness: 200 }).start();
    } else {
      slideY.setValue(600);
    }
  }

  // Fetch last 5 scores when opened
  useEffect(() => {
    if (!visible || !entry) return;
    supabase
      .from("scores")
      .select("*")
      .eq("user_id", entry.userId)
      .order("scored_at", { ascending: false })
      .limit(5)
      .then(({ data }) => setRecentScores(data ?? []));
  }, [visible, entry?.userId]);

  function handleClose() {
    Animated.timing(slideY, { toValue: 600, duration: 220, useNativeDriver: true }).start(onClose);
  }

  if (!entry) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={handleClose} />
      <Animated.View style={[styles.sheet, { transform: [{ translateY: slideY }], paddingBottom: insets.bottom + 20 }]}>
        {/* Handle */}
        <View style={styles.sheetHandle} />

        {/* Header */}
        <View style={styles.sheetHeader}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarLargeText}>{initials(entry.username)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.sheetUsername}>{entry.username}</Text>
            {entry.perfectRaces > 0 && (
              <View style={styles.perfectBanner}>
                <Text style={styles.perfectBannerText}>🏆 Perfect race ×{entry.perfectRaces}</Text>
              </View>
            )}
          </View>
          <TouchableOpacity onPress={handleClose} hitSlop={12}>
            <Ionicons name="close" size={22} color={C.subtext} />
          </TouchableOpacity>
        </View>

        {/* Stats grid */}
        <View style={styles.statsGrid}>
          {[
            { label: "Total Pts",    value: String(entry.totalPoints) },
            { label: "Races",        value: String(entry.racesPlayed) },
            { label: "Perfect",      value: String(entry.perfectRaces) },
            { label: "Avg / Race",   value: String(entry.avgPointsPerRace) },
          ].map(({ label, value }) => (
            <View key={label} style={styles.statCell}>
              <Text style={styles.statValue}>{value}</Text>
              <Text style={styles.statLabel}>{label}</Text>
            </View>
          ))}
        </View>

        {/* Recent scores */}
        {recentScores.length > 0 && (
          <>
            <Text style={styles.recentHeading}>LAST {recentScores.length} RACES</Text>
            <View style={styles.recentRow}>
              {recentScores.map((s) => (
                <View
                  key={s.id}
                  style={[styles.scoreChip, s.is_perfect_race && styles.scoreChipPerfect]}
                >
                  <Text style={[styles.scoreChipText, s.is_perfect_race && styles.scoreChipTextPerfect]}>
                    {s.total_points}
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}
      </Animated.View>
    </Modal>
  );
}

// ─────────────────────────────────────────────
// LEADERBOARD SCREEN
// ─────────────────────────────────────────────

export default function LeaderboardScreen() {
  const { profile } = useAuthStore();

  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [groupCode, setGroupCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<LeaderboardEntry | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [updatedFlash, setUpdatedFlash] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const flashOpacity = useRef(new Animated.Value(0)).current;

  const { showToast } = useToast();
  const [fontsLoaded] = useFonts({ Rajdhani_700Bold, Inter_400Regular, Inter_600SemiBold });

  // ── Data fetch ─────────────────────────────

  const loadLeaderboard = useCallback(async () => {
    try {
      setFetchError(false);
      const [profilesRes, groupRes] = await Promise.all([
        supabase.from("profiles").select("*").order("total_points", { ascending: false }),
        profile?.id
          ? supabase
              .from("group_members")
              .select("groups(invite_code)")
              .eq("user_id", profile.id)
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      if (profilesRes.error) throw profilesRes.error;

      const rawProfiles: Profile[] = profilesRes.data ?? [];
      const sorted = sortLeaderboard(
        rawProfiles.map((p, i) => profileToEntry(p, i + 1))
      );
      setProfiles(rawProfiles);
      setEntries(sorted);

      const code = (groupRes.data as any)?.groups?.invite_code ?? null;
      setGroupCode(code);
      setLoading(false);
    } catch {
      setFetchError(true);
      setLoading(false);
    }
  }, [profile?.id]);

  useEffect(() => { loadLeaderboard(); }, [loadLeaderboard]);

  // ── Realtime subscription ──────────────────

  useEffect(() => {
    const channel = supabase
      .channel("scores-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "scores" },
        async () => {
          await loadLeaderboard();
          triggerUpdatedFlash();
          showToast("Leaderboard updated", "info");
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [loadLeaderboard]);

  // ── Updated flash animation ────────────────

  function triggerUpdatedFlash() {
    setUpdatedFlash(true);
    flashOpacity.setValue(1);
    Animated.sequence([
      Animated.delay(1500),
      Animated.timing(flashOpacity, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]).start(() => setUpdatedFlash(false));
  }

  // ── Copy invite code ───────────────────────

  function handleCopyCode() {
    if (!groupCode) return;
    Clipboard.setString(groupCode);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2000);
  }

  // ── Row press ──────────────────────────────

  function handleRowPress(entry: LeaderboardEntry) {
    setSelectedEntry(entry);
    setModalVisible(true);
  }

  // ── Current user rank ──────────────────────

  const currentUserRank = profile
    ? entries.findIndex((e) => e.userId === profile.id) + 1
    : 0;
  const currentUserEntry = profile
    ? entries.find((e) => e.userId === profile.id) ?? null
    : null;
  const entryAbove =
    currentUserRank > 1 ? entries[currentUserRank - 2] : null;
  const ptsGap = entryAbove && currentUserEntry
    ? entryAbove.totalPoints - currentUserEntry.totalPoints
    : 0;

  if (!fontsLoaded) return null;

  // ── Render ─────────────────────────────────

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>LEADERBOARD</Text>
          <Text style={styles.season}>2026 Season</Text>
        </View>

        {/* Group invite code */}
        {groupCode ? (
          <TouchableOpacity style={styles.codeChip} onPress={handleCopyCode} activeOpacity={0.75}>
            <Text style={styles.codeText}>{groupCode}</Text>
            <Ionicons
              name={codeCopied ? "checkmark" : "copy-outline"}
              size={14}
              color={codeCopied ? C.updatedText : C.subtext}
              style={{ marginLeft: 6 }}
            />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* ── "Updated" flash ── */}
      {updatedFlash && (
        <Animated.View style={[styles.updatedFlash, { opacity: flashOpacity }]}>
          <Text style={styles.updatedText}>Updated just now</Text>
        </Animated.View>
      )}

      {/* ── Your rank card ── */}
      {currentUserEntry && currentUserRank > 0 && (
        <View style={styles.yourRankCard}>
          <View style={styles.yourRankAccent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.yourRankLine}>
              <Text style={styles.yourRankNum}>#{currentUserRank}</Text>
              {"  "}
              <Text style={styles.yourRankName}>{currentUserEntry.username}</Text>
              {"  "}
              <Text style={styles.yourRankPts}>{currentUserEntry.totalPoints} pts</Text>
            </Text>
            {entryAbove && ptsGap > 0 && (
              <Text style={styles.yourRankGap}>
                {ptsGap} pts behind #{currentUserRank - 1}
              </Text>
            )}
            {currentUserRank === 1 && (
              <Text style={styles.yourRankGap}>You're leading 🔥</Text>
            )}
          </View>
        </View>
      )}

      {/* ── Error state ── */}
      {fetchError && (
        <ErrorCard
          message="Could not load leaderboard. Tap to retry."
          onRetry={loadLeaderboard}
        />
      )}

      {/* ── List ── */}
      {!fetchError && loading ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12 }}>
          {[...Array(5)].map((_, i) => <SkeletonRow key={i} />)}
        </ScrollView>
      ) : !fetchError ? (
        <FlatList
          data={entries}
          keyExtractor={(e) => e.userId}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item: entry, index }) => (
            <LeaderboardRow
              rank={index + 1}
              entry={entry}
              isCurrentUser={entry.userId === profile?.id}
              onPress={() => handleRowPress(entry)}
            />
          )}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No scores yet this season.</Text>
          }
        />
      )}

      {/* ── User detail modal ── */}
      <UserDetailModal
        entry={selectedEntry}
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
      />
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
    alignItems: "flex-start",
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
  season: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: C.subtext,
    marginTop: 2,
  },
  codeChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.codeBg,
    borderWidth: 1,
    borderColor: C.codeBorder,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 2,
  },
  codeText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 16,
    color: C.white,
    letterSpacing: 3,
  },

  // Updated flash
  updatedFlash: {
    alignItems: "center",
    paddingVertical: 4,
    backgroundColor: "rgba(74,222,128,0.08)",
  },
  updatedText: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: C.updatedText,
    letterSpacing: 0.3,
  },

  // Your rank card
  yourRankCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.card,
    borderBottomWidth: 1,
    borderBottomColor: C.cardBorder,
    paddingVertical: 12,
    paddingRight: 16,
  },
  yourRankAccent: {
    width: 3,
    alignSelf: "stretch",
    backgroundColor: C.red,
    marginRight: 14,
    borderRadius: 2,
  },
  yourRankLine: {
    lineHeight: 22,
  },
  yourRankNum: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 20,
    color: C.red,
  },
  yourRankName: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 20,
    color: C.white,
  },
  yourRankPts: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 20,
    color: C.subtext,
  },
  yourRankGap: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: C.subtext,
    marginTop: 2,
  },

  // List
  list: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
  },

  // Row
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 13,
    paddingRight: 4,
    borderBottomWidth: 1,
    borderBottomColor: C.cardBorder,
    gap: 10,
  },
  rowCurrentUser: {
    backgroundColor: "rgba(232,0,45,0.04)",
    marginHorizontal: -16,
    paddingHorizontal: 16,
  },
  rowAccent: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: C.red,
    borderRadius: 2,
  },
  medalBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  medalText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 14,
  },
  rankText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 15,
    color: C.subtext,
    width: 32,
    textAlign: "center",
  },
  rowMiddle: {
    flex: 1,
  },
  rowUsername: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: C.white,
  },
  rowUsernameHighlight: {
    color: C.white,
  },
  rowMeta: {
    flexDirection: "row",
    marginTop: 2,
  },
  rowMetaText: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: C.subtext,
  },
  rowPoints: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 18,
    color: C.white,
  },
  rowPtsLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: C.subtext,
    alignSelf: "flex-end",
    marginBottom: 2,
  },

  // Skeleton
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.cardBorder,
    gap: 12,
  },
  skeletonRank: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.cardBorder,
  },
  skeletonName: {
    flex: 1,
    height: 16,
    borderRadius: 6,
    backgroundColor: C.cardBorder,
  },
  skeletonPoints: {
    width: 52,
    height: 16,
    borderRadius: 6,
    backgroundColor: C.cardBorder,
  },

  // Empty
  emptyText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: C.subtext,
    textAlign: "center",
    paddingTop: 40,
  },

  // Modal / sheet
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.65)",
  },
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: C.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "80%",
  },
  sheetHandle: {
    width: 36,
    height: 4,
    backgroundColor: C.dim,
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: C.cardBorder,
    gap: 14,
  },
  avatarLarge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.red,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarLargeText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 20,
    color: C.white,
    letterSpacing: 1,
  },
  sheetUsername: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 22,
    color: C.white,
    letterSpacing: 0.5,
  },
  perfectBanner: {
    marginTop: 4,
  },
  perfectBannerText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: C.gold,
  },

  // Stats grid
  statsGrid: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 2,
  },
  statCell: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    backgroundColor: C.chipBg,
    borderWidth: 1,
    borderColor: C.chipBorder,
    borderRadius: 6,
    marginHorizontal: 3,
  },
  statValue: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 22,
    color: C.white,
  },
  statLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    color: C.subtext,
    marginTop: 2,
    textAlign: "center",
  },

  // Recent scores
  recentHeading: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: C.subtext,
    letterSpacing: 1.5,
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  recentRow: {
    flexDirection: "row",
    paddingHorizontal: 20,
    gap: 8,
    flexWrap: "wrap",
  },
  scoreChip: {
    backgroundColor: C.chipBg,
    borderWidth: 1,
    borderColor: C.chipBorder,
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 48,
    alignItems: "center",
  },
  scoreChipPerfect: {
    borderColor: C.gold,
    backgroundColor: "rgba(255,215,0,0.08)",
  },
  scoreChipText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 18,
    color: C.white,
  },
  scoreChipTextPerfect: {
    color: C.gold,
  },
});
