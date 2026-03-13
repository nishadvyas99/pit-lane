import { useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePredictionStore } from "../../stores/predictionStore";
import { DriverCard, DRIVERS_2026 } from "../DriverCard";

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const C = {
  bg:          "#0A0A0A",
  sheetBg:     "#111111",
  card:        "#1A1A1A",
  border:      "#2A2A2A",
  red:         "#E8002D",
  white:       "#FFFFFF",
  subtext:     "#888888",
  placeholder: "#444444",
  gold:        "#FFD700",
  silver:      "#C0C0C0",
  bronze:      "#CD7F32",
  handle:      "#333333",
};

type Position = "p1" | "p2" | "p3";

interface PositionMeta {
  pos: Position;
  label: string;
  color: string;
}

const POSITIONS: PositionMeta[] = [
  { pos: "p1", label: "P1", color: C.gold   },
  { pos: "p2", label: "P2", color: C.silver },
  { pos: "p3", label: "P3", color: C.bronze },
];

const ALL_DRIVER_IDS = Object.keys(DRIVERS_2026);

// ─────────────────────────────────────────────
// BOTTOM SHEET (animated slide-up modal)
// ─────────────────────────────────────────────

interface SheetProps {
  visible: boolean;
  position: PositionMeta;
  disabledIds: string[];
  selectedId: string | null;
  onSelect: (driverId: string) => void;
  onClose: () => void;
}

function DriverSheet({
  visible,
  position,
  disabledIds,
  selectedId,
  onSelect,
  onClose,
}: SheetProps) {
  const insets = useSafeAreaInsets();
  const slideY = useRef(new Animated.Value(600)).current;

  // Animate in when visible changes
  const prevVisible = useRef(false);
  if (visible !== prevVisible.current) {
    prevVisible.current = visible;
    if (visible) {
      Animated.spring(slideY, {
        toValue: 0,
        useNativeDriver: true,
        damping: 22,
        stiffness: 200,
      }).start();
    } else {
      slideY.setValue(600);
    }
  }

  function handleClose() {
    Animated.timing(slideY, {
      toValue: 600,
      duration: 220,
      useNativeDriver: true,
    }).start(onClose);
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      {/* Scrim */}
      <Pressable style={styles.scrim} onPress={handleClose} />

      {/* Sheet */}
      <Animated.View
        style={[
          styles.sheet,
          { transform: [{ translateY: slideY }], paddingBottom: insets.bottom + 16 },
        ]}
      >
        {/* Handle */}
        <View style={styles.sheetHandle} />

        {/* Header */}
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>
            SELECT{" "}
            <Text style={[styles.sheetTitlePos, { color: position.color }]}>
              {position.label}
            </Text>
          </Text>
          <TouchableOpacity onPress={handleClose} hitSlop={12}>
            <Ionicons name="close" size={22} color={C.subtext} />
          </TouchableOpacity>
        </View>

        {/* Driver list */}
        <FlatList
          data={ALL_DRIVER_IDS}
          keyExtractor={(id) => id}
          contentContainerStyle={styles.sheetList}
          showsVerticalScrollIndicator={false}
          renderItem={({ item: driverId }) => {
            const driver = DRIVERS_2026[driverId];
            const isDisabled = disabledIds.includes(driverId);
            const isSelected = driverId === selectedId;
            return (
              <View style={styles.sheetCardWrap}>
                <DriverCard
                  driverId={driverId}
                  driverName={driver.name}
                  teamName={driver.team}
                  teamColor={driver.color}
                  isSelected={isSelected}
                  isDisabled={isDisabled}
                  size="md"
                  onPress={() => {
                    onSelect(driverId);
                    handleClose();
                  }}
                />
              </View>
            );
          }}
        />
      </Animated.View>
    </Modal>
  );
}

// ─────────────────────────────────────────────
// PODIUM ROW
// ─────────────────────────────────────────────

interface PodiumRowProps {
  meta: PositionMeta;
  selectedId: string | null;
  onPress: () => void;
}

function PodiumRow({ meta, selectedId, onPress }: PodiumRowProps) {
  const driver = selectedId ? DRIVERS_2026[selectedId] : null;

  return (
    <TouchableOpacity
      style={styles.podiumRow}
      onPress={onPress}
      activeOpacity={0.75}
    >
      {/* Position badge */}
      <View style={[styles.posBadge, { borderColor: meta.color }]}>
        <Text style={[styles.posLabel, { color: meta.color }]}>{meta.label}</Text>
      </View>

      {/* Driver info */}
      <View style={styles.podiumDriverBlock}>
        {driver ? (
          <>
            {/* Team colour bar */}
            <View style={[styles.teamBar, { backgroundColor: driver.color }]} />
            <View style={styles.podiumDriverText}>
              <Text style={styles.podiumDriverName}>{driver.name}</Text>
              <Text style={styles.podiumTeamName}>{driver.team}</Text>
            </View>
          </>
        ) : (
          <Text style={styles.placeholder}>Select driver</Text>
        )}
      </View>

      {/* Chevron */}
      <Ionicons name="chevron-forward" size={18} color={C.subtext} />
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────────
// PODIUM PICKER
// ─────────────────────────────────────────────

export function PodiumPicker() {
  const { currentPrediction, setPodiumPick } = usePredictionStore();
  const { p1, p2, p3 } = currentPrediction.podium;

  const [activePosition, setActivePosition] = useState<PositionMeta | null>(null);

  const selectedByPos: Record<Position, string | null> = { p1, p2, p3 };

  function openSheet(meta: PositionMeta) {
    setActivePosition(meta);
  }

  function closeSheet() {
    setActivePosition(null);
  }

  function handleSelect(driverId: string) {
    if (!activePosition) return;
    setPodiumPick(activePosition.pos, driverId);
  }

  // Drivers picked in OTHER positions are disabled in the sheet
  function disabledForPosition(pos: Position): string[] {
    return POSITIONS.filter((p) => p.pos !== pos)
      .map((p) => selectedByPos[p.pos])
      .filter((id): id is string => id !== null);
  }

  return (
    <View>
      {/* Section heading */}
      <Text style={styles.sectionHeading}>PODIUM</Text>

      {/* Rows */}
      {POSITIONS.map((meta) => (
        <View key={meta.pos}>
          <PodiumRow
            meta={meta}
            selectedId={selectedByPos[meta.pos]}
            onPress={() => openSheet(meta)}
          />
          <Text style={styles.pointsHint}>
            10 pts exact · 4 pts wrong position
          </Text>
        </View>
      ))}

      {/* Sheet — single instance, swaps content by activePosition */}
      {activePosition && (
        <DriverSheet
          visible={activePosition !== null}
          position={activePosition}
          disabledIds={disabledForPosition(activePosition.pos)}
          selectedId={selectedByPos[activePosition.pos]}
          onSelect={handleSelect}
          onClose={closeSheet}
        />
      )}
    </View>
  );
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
    marginBottom: 12,
  },

  // Podium row
  podiumRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 6,
    gap: 12,
  },
  posBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  posLabel: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 14,
    letterSpacing: 0.5,
  },
  podiumDriverBlock: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  teamBar: {
    width: 3,
    height: 36,
    borderRadius: 2,
  },
  podiumDriverText: {
    flex: 1,
  },
  podiumDriverName: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 17,
    color: C.white,
    letterSpacing: 0.2,
  },
  podiumTeamName: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: C.subtext,
    marginTop: 1,
  },
  placeholder: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: C.placeholder,
    fontStyle: "italic",
  },

  // Points hint
  pointsHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: C.subtext,
    marginBottom: 14,
    marginLeft: 4,
  },

  // Bottom sheet
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.65)",
  },
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: C.sheetBg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "80%",
  },
  sheetHandle: {
    width: 36,
    height: 4,
    backgroundColor: C.handle,
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  sheetTitle: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 16,
    color: C.white,
    letterSpacing: 2,
  },
  sheetTitlePos: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 16,
    letterSpacing: 2,
  },
  sheetList: {
    padding: 16,
    gap: 8,
  },
  sheetCardWrap: {
    marginBottom: 8,
  },
});
