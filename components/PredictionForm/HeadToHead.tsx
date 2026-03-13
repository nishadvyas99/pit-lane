import { useRef } from "react";
import { Animated, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { usePredictionStore } from "../../stores/predictionStore";
import { DRIVERS_2026 } from "../DriverCard";
import type { H2HMatchup } from "../../lib/supabase";

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const C = {
  bg:        "#0A0A0A",
  card:      "#111111",
  border:    "#1E1E1E",
  red:       "#E8002D",
  white:     "#FFFFFF",
  subtext:   "#888888",
  vs:        "#1A1A1A",
  vsBorder:  "#333333",
  bonusBg:   "#0D2B14",
  bonusBorder:"#1A6B2A",
  bonusText: "#4ADE80",
};

// ─────────────────────────────────────────────
// ANIMATED MATCHUP CARD
// ─────────────────────────────────────────────

interface MatchupCardProps {
  matchup: H2HMatchup;
  pickedWinner: string | undefined;
  onPick: (matchupId: string, driverId: string) => void;
}

function MatchupCard({ matchup, pickedWinner, onPick }: MatchupCardProps) {
  const { matchupId, driverA, driverB } = matchup;

  const driverAInfo = DRIVERS_2026[driverA];
  const driverBInfo = DRIVERS_2026[driverB];

  // Animated opacity for each side
  const opacityA = useRef(new Animated.Value(1)).current;
  const opacityB = useRef(new Animated.Value(1)).current;

  function animatePick(picked: "a" | "b") {
    const [winner, loser] =
      picked === "a" ? [opacityA, opacityB] : [opacityB, opacityA];

    Animated.parallel([
      Animated.spring(winner, { toValue: 1,    useNativeDriver: true, speed: 40, bounciness: 0 }),
      Animated.spring(loser,  { toValue: 0.28, useNativeDriver: true, speed: 40, bounciness: 0 }),
    ]).start();
  }

  function handlePress(driverId: string, side: "a" | "b") {
    // Tapping the already-picked side deselects
    if (pickedWinner === driverId) {
      Animated.parallel([
        Animated.spring(opacityA, { toValue: 1, useNativeDriver: true, speed: 40, bounciness: 0 }),
        Animated.spring(opacityB, { toValue: 1, useNativeDriver: true, speed: 40, bounciness: 0 }),
      ]).start();
      onPick(matchupId, "");
    } else {
      animatePick(side);
      onPick(matchupId, driverId);
    }
  }

  // Sync opacity to existing store state on first render
  const syncedRef = useRef(false);
  if (!syncedRef.current && pickedWinner) {
    syncedRef.current = true;
    if (pickedWinner === driverA) {
      opacityA.setValue(1);
      opacityB.setValue(0.28);
    } else if (pickedWinner === driverB) {
      opacityA.setValue(0.28);
      opacityB.setValue(1);
    }
  }

  const pickedA = pickedWinner === driverA;
  const pickedB = pickedWinner === driverB;

  return (
    <View style={styles.card}>
      {/* Driver A */}
      <Animated.View style={[styles.side, { opacity: opacityA }]}>
        <TouchableOpacity
          style={[
            styles.sideInner,
            styles.sideLeft,
            pickedA && { backgroundColor: withAlpha(driverAInfo?.color ?? C.red, 0.25) },
          ]}
          onPress={() => handlePress(driverA, "a")}
          activeOpacity={0.8}
        >
          {/* Team colour strip */}
          <View style={[styles.stripLeft, { backgroundColor: driverAInfo?.color ?? C.red }]} />
          <View style={styles.driverInfo}>
            <Text style={styles.driverName} numberOfLines={1}>
              {driverAInfo?.name ?? driverA}
            </Text>
            <Text style={styles.teamName} numberOfLines={1}>
              {driverAInfo?.team ?? ""}
            </Text>
          </View>
          {pickedA && <View style={[styles.pickedDot, { backgroundColor: driverAInfo?.color ?? C.red }]} />}
        </TouchableOpacity>
      </Animated.View>

      {/* VS badge */}
      <View style={styles.vsBadge}>
        <Text style={styles.vsText}>VS</Text>
      </View>

      {/* Driver B */}
      <Animated.View style={[styles.side, { opacity: opacityB }]}>
        <TouchableOpacity
          style={[
            styles.sideInner,
            styles.sideRight,
            pickedB && { backgroundColor: withAlpha(driverBInfo?.color ?? C.red, 0.25) },
          ]}
          onPress={() => handlePress(driverB, "b")}
          activeOpacity={0.8}
        >
          {pickedB && <View style={[styles.pickedDot, { backgroundColor: driverBInfo?.color ?? C.red }]} />}
          <View style={[styles.driverInfo, styles.driverInfoRight]}>
            <Text style={[styles.driverName, styles.driverNameRight]} numberOfLines={1}>
              {driverBInfo?.name ?? driverB}
            </Text>
            <Text style={[styles.teamName, styles.teamNameRight]} numberOfLines={1}>
              {driverBInfo?.team ?? ""}
            </Text>
          </View>
          {/* Team colour strip */}
          <View style={[styles.stripRight, { backgroundColor: driverBInfo?.color ?? C.red }]} />
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

// ─────────────────────────────────────────────
// HEAD TO HEAD
// ─────────────────────────────────────────────

interface HeadToHeadProps {
  matchups: H2HMatchup[];
}

export function HeadToHead({ matchups }: HeadToHeadProps) {
  const { currentPrediction, setH2hPick } = usePredictionStore();
  const { h2hPicks } = currentPrediction;

  const pickMap = Object.fromEntries(h2hPicks.map((p) => [p.matchupId, p.pickedWinner]));
  const pickedCount = h2hPicks.filter((p) => p.pickedWinner !== "").length;
  const allPicked = matchups.length > 0 && pickedCount === matchups.length;

  function handlePick(matchupId: string, driverId: string) {
    setH2hPick(matchupId, driverId);
  }

  return (
    <View>
      {/* Section heading */}
      <Text style={styles.sectionHeading}>HEAD TO HEAD</Text>
      <Text style={styles.subheading}>
        App picks the battles. You pick the winner.
      </Text>

      {/* All-picked bonus banner */}
      {allPicked && (
        <View style={styles.bonusBanner}>
          <Text style={styles.bonusText}>
            All picked! +5 bonus in play 🎯
          </Text>
        </View>
      )}

      {/* Matchup cards */}
      {matchups.map((matchup) => (
        <View key={matchup.matchupId} style={styles.cardWrap}>
          <MatchupCard
            matchup={matchup}
            pickedWinner={pickMap[matchup.matchupId]}
            onPick={handlePick}
          />
          <Text style={styles.pointsHint}>
            4 pts each · +5 bonus if all 3 correct
          </Text>
        </View>
      ))}

      {matchups.length === 0 && (
        <Text style={styles.emptyText}>
          Matchups will appear once the race is configured.
        </Text>
      )}
    </View>
  );
}

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

/** Converts a 6-digit hex + alpha 0–1 to rgba() string */
function withAlpha(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// ─────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────

const styles = StyleSheet.create({
  // Section
  sectionHeading: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 13,
    color: C.red,
    letterSpacing: 2,
    marginBottom: 6,
  },
  subheading: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: C.subtext,
    marginBottom: 16,
  },

  // Bonus banner
  bonusBanner: {
    backgroundColor: C.bonusBg,
    borderWidth: 1,
    borderColor: C.bonusBorder,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  bonusText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: C.bonusText,
    textAlign: "center",
    letterSpacing: 0.2,
  },

  // Card wrap
  cardWrap: {
    marginBottom: 20,
  },
  card: {
    flexDirection: "row",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    overflow: "hidden",
    backgroundColor: C.card,
    height: 80,
  },

  // Sides
  side: {
    flex: 1,
  },
  sideInner: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  sideLeft: {
    justifyContent: "flex-start",
  },
  sideRight: {
    justifyContent: "flex-end",
  },

  // Team colour strip
  stripLeft: {
    width: 4,
    alignSelf: "stretch",
  },
  stripRight: {
    width: 4,
    alignSelf: "stretch",
  },

  // Driver info block
  driverInfo: {
    flex: 1,
    paddingHorizontal: 10,
    justifyContent: "center",
  },
  driverInfoRight: {
    alignItems: "flex-end",
  },
  driverName: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 15,
    color: C.white,
    letterSpacing: 0.2,
  },
  driverNameRight: {
    textAlign: "right",
  },
  teamName: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    color: C.subtext,
    marginTop: 2,
  },
  teamNameRight: {
    textAlign: "right",
  },

  // Picked indicator dot
  pickedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginHorizontal: 8,
  },

  // VS badge
  vsBadge: {
    width: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.vs,
    zIndex: 1,
  },
  vsText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 11,
    color: C.subtext,
    letterSpacing: 1.5,
  },

  // Points hint
  pointsHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: C.subtext,
    marginTop: 6,
    textAlign: "center",
  },

  // Empty state
  emptyText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: C.subtext,
    textAlign: "center",
    paddingVertical: 16,
  },
});
