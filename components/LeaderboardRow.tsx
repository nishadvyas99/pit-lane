import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const C = {
  bg:           "#111111",
  bgCurrentUser:"#161111",  // very slightly warmer tint for current user
  border:       "#1E1E1E",
  accentRed:    "#E8002D",
  white:        "#FFFFFF",
  subtext:      "#888888",
  dim:          "#444444",
  gold:         "#FFD700",
  silver:       "#C0C0C0",
  bronze:       "#CD7F32",
};

const MEDAL_COLOR: Record<number, string> = {
  1: C.gold,
  2: C.silver,
  3: C.bronze,
};

// ─────────────────────────────────────────────
// PROPS
// ─────────────────────────────────────────────

export interface LeaderboardRowProps {
  rank: number;
  username: string;
  totalPoints: number;
  racesPlayed: number;
  perfectRaces: number;
  isCurrentUser: boolean;
  onPress: () => void;
}

// ─────────────────────────────────────────────
// COMPONENT
// ─────────────────────────────────────────────

export function LeaderboardRow({
  rank,
  username,
  totalPoints,
  racesPlayed,
  perfectRaces,
  isCurrentUser,
  onPress,
}: LeaderboardRowProps) {
  const medalColor = MEDAL_COLOR[rank];

  return (
    <TouchableOpacity
      style={[
        styles.row,
        isCurrentUser && styles.rowCurrentUser,
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      {/* Left accent bar for current user */}
      {isCurrentUser && <View style={styles.accentBar} />}

      {/* Rank badge */}
      {medalColor ? (
        <View style={[styles.medalCircle, { borderColor: medalColor }]}>
          <Text style={[styles.medalText, { color: medalColor }]}>{rank}</Text>
        </View>
      ) : (
        <Text style={styles.rankText}>{rank}</Text>
      )}

      {/* Middle: username + meta */}
      <View style={styles.middle}>
        <Text style={styles.username} numberOfLines={1}>
          {username}
          {isCurrentUser && <Text style={styles.youLabel}> (you)</Text>}
        </Text>

        <View style={styles.metaRow}>
          <Text style={styles.metaText}>{racesPlayed} race{racesPlayed !== 1 ? "s" : ""}</Text>
          {perfectRaces > 0 && (
            <Text style={styles.metaText}>  🏆 {perfectRaces}</Text>
          )}
        </View>
      </View>

      {/* Points */}
      <View style={styles.pointsBlock}>
        <Text style={styles.points}>{totalPoints}</Text>
        <Text style={styles.ptsLabel}>pts</Text>
      </View>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 8,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 14,
    gap: 12,
    overflow: "hidden",
  },
  rowCurrentUser: {
    backgroundColor: C.bgCurrentUser,
    borderColor: C.accentRed,
    paddingLeft: 11, // compensate for accent bar width
  },

  // Left accent bar
  accentBar: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: C.accentRed,
    borderTopLeftRadius: 10,
    borderBottomLeftRadius: 10,
  },

  // Medal circle (ranks 1–3)
  medalCircle: {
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
    lineHeight: 16,
  },

  // Plain rank (4+)
  rankText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 15,
    color: C.dim,
    width: 32,
    textAlign: "center",
  },

  // Middle block
  middle: {
    flex: 1,
    minWidth: 0, // allow text truncation
  },
  username: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: C.white,
  },
  youLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: C.subtext,
  },
  metaRow: {
    flexDirection: "row",
    marginTop: 3,
  },
  metaText: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: C.subtext,
  },

  // Points block (right side)
  pointsBlock: {
    alignItems: "flex-end",
  },
  points: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 22,
    color: C.white,
    lineHeight: 24,
  },
  ptsLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    color: C.subtext,
    lineHeight: 12,
  },
});
