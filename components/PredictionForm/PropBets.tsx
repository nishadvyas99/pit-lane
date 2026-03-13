import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { usePredictionStore } from "../../stores/predictionStore";
import { DriverCard, DRIVERS_2026 } from "../DriverCard";

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const C = {
  red:     "#E8002D",
  white:   "#FFFFFF",
  subtext: "#888888",
  dim:     "#555555",
  border:  "#2A2A2A",
};

const ALL_DRIVER_IDS = Object.keys(DRIVERS_2026);

// ─────────────────────────────────────────────
// DNF TIER COPY
// ─────────────────────────────────────────────

function dnfSubheading(count: number): string {
  switch (count) {
    case 0: return "Pick 1–3 drivers. Fewer picks = more points.";
    case 1: return "1 pick selected — 8 pts if correct";
    case 2: return "2 picks selected — 4 pts each if correct";
    case 3: return "3 picks selected — 2 pts each if correct (max)";
    default: return "";
  }
}

// ─────────────────────────────────────────────
// PROP BETS
// ─────────────────────────────────────────────

export function PropBets() {
  const { currentPrediction, setFastestLap, setDnfPick } = usePredictionStore();
  const { fastestLap, dnfPicks, podium } = currentPrediction;

  const podiumSet = new Set(
    [podium.p1, podium.p2, podium.p3].filter((d): d is string => d !== null)
  );
  const atDnfMax = dnfPicks.length >= 3;

  // ── Render ──────────────────────────────────

  return (
    <View>
      {/* ─── FASTEST LAP ─── */}
      <Text style={styles.sectionHeading}>FASTEST LAP</Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.hScrollContent}
      >
        {ALL_DRIVER_IDS.map((driverId) => {
          const driver = DRIVERS_2026[driverId];
          const isSelected = fastestLap === driverId;
          return (
            <View key={driverId} style={styles.hCardWrap}>
              <DriverCard
                driverId={driverId}
                driverName={driver.name}
                teamName={driver.team}
                teamColor={driver.color}
                isSelected={isSelected}
                isDisabled={false}
                size="sm"
                onPress={() =>
                  // Tap selected card to deselect
                  setFastestLap(isSelected ? "" : driverId)
                }
              />
            </View>
          );
        })}
      </ScrollView>

      <Text style={styles.pointsHint}>7 pts if correct</Text>

      {/* ─── DNF ─── */}
      <Text style={[styles.sectionHeading, { marginTop: 28 }]}>DNF PICKS</Text>
      <Text style={styles.dnfSubheading}>{dnfSubheading(dnfPicks.length)}</Text>

      {atDnfMax && (
        <View style={styles.maxBanner}>
          <Text style={styles.maxBannerText}>Max 3 picks reached</Text>
        </View>
      )}

      <View style={styles.grid}>
        {ALL_DRIVER_IDS.map((driverId) => {
          const driver = DRIVERS_2026[driverId];
          const isSelected = dnfPicks.includes(driverId);
          const inPodium = podiumSet.has(driverId);
          // Non-selected cards dim further when max is reached
          const isDisabled = inPodium || (atDnfMax && !isSelected);

          return (
            <View key={driverId} style={styles.gridCell}>
              <DriverCard
                driverId={driverId}
                driverName={driver.name}
                teamName={driver.team}
                teamColor={driver.color}
                isSelected={isSelected}
                isDisabled={isDisabled}
                size="sm"
                onPress={() => setDnfPick(driverId)}
              />
              {/* "In podium" tooltip */}
              {inPodium && (
                <Text style={styles.podiumTooltip}>In podium</Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────

const styles = StyleSheet.create({
  // Headings
  sectionHeading: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 13,
    color: C.red,
    letterSpacing: 2,
    marginBottom: 12,
  },
  pointsHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: C.subtext,
    marginTop: 8,
  },

  // Fastest lap horizontal scroll
  hScrollContent: {
    gap: 8,
    paddingRight: 16,
  },
  hCardWrap: {
    width: 140,
  },

  // DNF subheading
  dnfSubheading: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: C.subtext,
    marginBottom: 14,
    lineHeight: 18,
  },

  // Max picks banner
  maxBanner: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginBottom: 12,
    alignSelf: "flex-start",
  },
  maxBannerText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: C.dim,
  },

  // 2-column grid
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  gridCell: {
    width: "48.5%",
  },

  // "In podium" tooltip
  podiumTooltip: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    color: C.dim,
    marginTop: 3,
    marginLeft: 4,
  },
});
