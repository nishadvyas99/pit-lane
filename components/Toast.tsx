import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import { Animated, StyleSheet, Text, View } from "react-native";

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────

export type ToastVariant = "success" | "error" | "info";

interface ToastEntry {
  id: number;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
}

// ─────────────────────────────────────────────
// CONTEXT
// ─────────────────────────────────────────────

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

// ─────────────────────────────────────────────
// TOAST ITEM (each notification)
// ─────────────────────────────────────────────

const VARIANT_STYLES: Record<ToastVariant, { bg: string; border: string; text: string }> = {
  success: { bg: "#0D2B14", border: "#1A6B2A", text: "#4ADE80" },
  error:   { bg: "#2A0A0A", border: "#8B0000", text: "#FF6B6B" },
  info:    { bg: "#111111", border: "#333333", text: "#CCCCCC" },
};

function ToastItem({ entry, onDone }: { entry: ToastEntry; onDone: (id: number) => void }) {
  const opacity    = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-12)).current;

  const colors = VARIANT_STYLES[entry.variant];

  // Animate in → hold → animate out
  const runRef = useRef(false);
  if (!runRef.current) {
    runRef.current = true;
    Animated.sequence([
      Animated.parallel([
        Animated.spring(opacity,     { toValue: 1, useNativeDriver: true, speed: 25, bounciness: 4 }),
        Animated.spring(translateY,  { toValue: 0, useNativeDriver: true, speed: 25, bounciness: 4 }),
      ]),
      Animated.delay(2400),
      Animated.parallel([
        Animated.timing(opacity,    { toValue: 0, duration: 300, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: -8, duration: 300, useNativeDriver: true }),
      ]),
    ]).start(() => onDone(entry.id));
  }

  return (
    <Animated.View
      style={[
        styles.toast,
        { backgroundColor: colors.bg, borderColor: colors.border },
        { opacity, transform: [{ translateY }] },
      ]}
    >
      <Text style={[styles.toastText, { color: colors.text }]} numberOfLines={3}>
        {entry.message}
      </Text>
    </Animated.View>
  );
}

// ─────────────────────────────────────────────
// PROVIDER
// ─────────────────────────────────────────────

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const counter = useRef(0);

  const showToast = useCallback((message: string, variant: ToastVariant = "info") => {
    const id = ++counter.current;
    setToasts((prev) => [...prev, { id, message, variant }]);
  }, []);

  function removeToast(id: number) {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {/* Toast overlay — sits above all content */}
      {toasts.length > 0 && (
        <View style={styles.container} pointerEvents="none">
          {toasts.map((t) => (
            <ToastItem key={t.id} entry={t} onDone={removeToast} />
          ))}
        </View>
      )}
    </ToastContext.Provider>
  );
}

// ─────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 56,
    left: 16,
    right: 16,
    zIndex: 9999,
    gap: 8,
  },
  toast: {
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 13,
    paddingHorizontal: 18,
  },
  toastText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
});
