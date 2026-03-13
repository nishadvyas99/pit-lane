import { useRef } from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

// ─────────────────────────────────────────────
// DRIVER DATA
// ─────────────────────────────────────────────

export interface DriverInfo {
  name: string;
  team: string;
  color: string;
}

export const DRIVERS_2026: Record<string, DriverInfo> = {
  norris:     { name: "Lando Norris",      team: "McLaren",       color: "#FF8000" },
  piastri:    { name: "Oscar Piastri",     team: "McLaren",       color: "#FF8000" },
  russell:    { name: "George Russell",    team: "Mercedes",      color: "#00D2BE" },
  antonelli:  { name: "Kimi Antonelli",    team: "Mercedes",      color: "#00D2BE" },
  leclerc:    { name: "Charles Leclerc",   team: "Ferrari",       color: "#E8002D" },
  hamilton:   { name: "Lewis Hamilton",    team: "Ferrari",       color: "#E8002D" },
  verstappen: { name: "Max Verstappen",    team: "Red Bull",      color: "#3671C6" },
  hadjar:     { name: "Isack Hadjar",      team: "Red Bull",      color: "#3671C6" },
  alonso:     { name: "Fernando Alonso",   team: "Aston Martin",  color: "#358C75" },
  stroll:     { name: "Lance Stroll",      team: "Aston Martin",  color: "#358C75" },
  sainz:      { name: "Carlos Sainz",      team: "Williams",      color: "#37BEDD" },
  albon:      { name: "Alex Albon",        team: "Williams",      color: "#37BEDD" },
  lawson:     { name: "Liam Lawson",       team: "Racing Bulls",  color: "#6692FF" },
  lindblad:   { name: "Arvid Lindblad",    team: "Racing Bulls",  color: "#6692FF" },
  gasly:      { name: "Pierre Gasly",      team: "Alpine",        color: "#0093CC" },
  colapinto:  { name: "Franco Colapinto",  team: "Alpine",        color: "#0093CC" },
  hulkenberg: { name: "Nico Hulkenberg",   team: "Audi",          color: "#B0B0B0" },
  bortoleto:  { name: "Gabriel Bortoleto", team: "Audi",          color: "#B0B0B0" },
  ocon:       { name: "Esteban Ocon",      team: "Haas",          color: "#B6BABD" },
  bearman:    { name: "Oliver Bearman",    team: "Haas",          color: "#B6BABD" },
  bottas:     { name: "Valtteri Bottas",   team: "Cadillac",      color: "#CC0000" },
  perez:      { name: "Sergio Perez",      team: "Cadillac",      color: "#CC0000" },
};

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────

interface DriverCardProps {
  driverId: string;
  driverName: string;
  teamName: string;
  teamColor: string;
  isSelected: boolean;
  isDisabled: boolean;
  onPress: () => void;
  size: "sm" | "md";
}

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const C = {
  cardBg:   "#1A1A1A",
  border:   "#2A2A2A",
  white:    "#FFFFFF",
  subtext:  "#888888",
  check:    "#FFFFFF",
};

// ─────────────────────────────────────────────
// COMPONENT
// ─────────────────────────────────────────────

export function DriverCard({
  driverName,
  teamName,
  teamColor,
  isSelected,
  isDisabled,
  onPress,
  size,
}: DriverCardProps) {
  const scale = useRef(new Animated.Value(1)).current;

  function handlePressIn() {
    if (isDisabled) return;
    Animated.spring(scale, {
      toValue: 0.97,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  }

  function handlePressOut() {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  }

  const isSm = size === "sm";

  return (
    <Animated.View style={{ transform: [{ scale }], opacity: isDisabled ? 0.35 : 1 }}>
      <Pressable
        onPress={isDisabled ? undefined : () => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onPress();
        }}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[
          styles.card,
          isSm ? styles.cardSm : styles.cardMd,
          isSelected && { borderLeftColor: teamColor, borderLeftWidth: 3 },
        ]}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected, disabled: isDisabled }}
      >
        {/* Team color accent bar — always reserves space */}
        <View
          style={[
            styles.accentBar,
            { backgroundColor: isSelected ? teamColor : "transparent" },
          ]}
        />

        {/* Content */}
        <View style={styles.content}>
          <Text
            style={[styles.driverName, isSm && styles.driverNameSm]}
            numberOfLines={1}
          >
            {driverName}
          </Text>
          <Text style={styles.teamName} numberOfLines={1}>
            {teamName}
          </Text>
        </View>

        {/* Checkmark */}
        {isSelected && (
          <Ionicons
            name="checkmark-circle"
            size={isSm ? 16 : 20}
            color={teamColor}
            style={styles.checkmark}
          />
        )}
      </Pressable>
    </Animated.View>
  );
}

// ─────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────

const styles = StyleSheet.create({
  card: {
    backgroundColor: C.cardBg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.border,
    borderLeftWidth: 3,
    borderLeftColor: "transparent",
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },

  // Sizes
  cardMd: {
    paddingVertical: 12,
    paddingRight: 12,
    paddingLeft: 0,
    minHeight: 64,
  },
  cardSm: {
    paddingVertical: 8,
    paddingRight: 10,
    paddingLeft: 0,
    minHeight: 48,
  },

  // Left accent bar (the 3px coloured left-border effect)
  accentBar: {
    width: 3,
    alignSelf: "stretch",
    borderRadius: 2,
    marginRight: 12,
  },

  // Text block
  content: {
    flex: 1,
  },
  driverName: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 17,
    color: C.white,
    letterSpacing: 0.3,
  },
  driverNameSm: {
    fontSize: 14,
  },
  teamName: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: C.subtext,
    marginTop: 1,
  },

  // Checkmark
  checkmark: {
    marginLeft: 8,
  },
});
