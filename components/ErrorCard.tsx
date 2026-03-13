import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

interface ErrorCardProps {
  message?: string;
  onRetry: () => void;
}

export function ErrorCard({
  message = "Something went wrong.",
  onRetry,
}: ErrorCardProps) {
  return (
    <View style={styles.card}>
      <Ionicons name="warning-outline" size={28} color="#888888" style={styles.icon} />
      <Text style={styles.message}>{message}</Text>
      <TouchableOpacity style={styles.retryBtn} onPress={onRetry} activeOpacity={0.75}>
        <Text style={styles.retryText}>Tap to retry</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#111111",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#1E1E1E",
    padding: 24,
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 16,
    gap: 8,
  },
  icon: {
    marginBottom: 4,
  },
  message: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: "#888888",
    textAlign: "center",
    lineHeight: 20,
  },
  retryBtn: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#333333",
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 9,
  },
  retryText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: "#CCCCCC",
  },
});
