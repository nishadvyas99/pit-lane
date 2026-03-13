import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { useFonts } from "expo-font";
import {
  Rajdhani_700Bold,
} from "@expo-google-fonts/rajdhani";
import {
  Inter_400Regular,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import { supabase } from "../../lib/supabase";

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const COLORS = {
  bg: "#0A0A0A",
  red: "#E8002D",
  white: "#FFFFFF",
  inputBg: "#1A1A1A",
  inputBorder: "#2A2A2A",
  placeholder: "#555555",
  subtext: "#888888",
  googleBorder: "#333333",
  error: "#FF4D4D",
};

// ─────────────────────────────────────────────
// COMPONENT
// ─────────────────────────────────────────────

export default function LoginScreen() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [fontsLoaded] = useFonts({
    Rajdhani_700Bold,
    Inter_400Regular,
    Inter_600SemiBold,
  });

  // ── Handlers ──────────────────────────────

  async function handleSignIn() {
    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) {
        setError(authError.message);
      } else {
        router.replace("/(tabs)/");
      }
    } catch {
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setError(null);
    setGoogleLoading(true);
    try {
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
      });
      if (authError) {
        setError(authError.message);
      }
      // OAuth redirect handles navigation — no manual push needed
    } catch {
      setError("Google sign-in failed. Please try again.");
    } finally {
      setGoogleLoading(false);
    }
  }

  // ── Font guard ────────────────────────────

  if (!fontsLoaded) return null;

  // ── Render ────────────────────────────────

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Logo ── */}
        <View style={styles.logoBlock}>
          <Text style={styles.logoText}>PIT LANE</Text>
          <View style={styles.logoUnderline} />
          <Text style={styles.tagline}>F1 Fantasy. With your people.</Text>
        </View>

        {/* ── Form ── */}
        <View style={styles.form}>
          {/* Error banner */}
          {error && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {/* Email */}
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={COLORS.placeholder}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            returnKeyType="next"
            selectionColor={COLORS.red}
          />

          {/* Password */}
          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            placeholderTextColor={COLORS.placeholder}
            secureTextEntry
            returnKeyType="done"
            onSubmitEditing={handleSignIn}
            selectionColor={COLORS.red}
          />

          {/* Sign In button */}
          <TouchableOpacity
            style={[styles.primaryButton, loading && styles.buttonDisabled]}
            onPress={handleSignIn}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.primaryButtonText}>Sign In</Text>
            )}
          </TouchableOpacity>

          {/* Register link */}
          <TouchableOpacity
            style={styles.registerLink}
            onPress={() => router.push("/(auth)/register")}
            activeOpacity={0.7}
          >
            <Text style={styles.registerLinkText}>
              Don't have an account?{" "}
              <Text style={styles.registerLinkAccent}>Register</Text>
            </Text>
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Google Sign In */}
          <TouchableOpacity
            style={[styles.googleButton, googleLoading && styles.buttonDisabled]}
            onPress={handleGoogleSignIn}
            disabled={googleLoading}
            activeOpacity={0.85}
          >
            {googleLoading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.googleButtonText}>Continue with Google</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingVertical: 60,
  },

  // Logo
  logoBlock: {
    alignItems: "center",
    marginBottom: 52,
  },
  logoText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 52,
    color: COLORS.white,
    letterSpacing: 8,
  },
  logoUnderline: {
    height: 3,
    width: 80,
    backgroundColor: COLORS.red,
    marginTop: 6,
    marginBottom: 16,
  },
  tagline: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: COLORS.subtext,
    letterSpacing: 0.3,
  },

  // Form
  form: {
    width: "100%",
  },
  label: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: COLORS.subtext,
    marginBottom: 8,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  input: {
    height: 52,
    backgroundColor: COLORS.inputBg,
    borderWidth: 1,
    borderColor: COLORS.inputBorder,
    borderRadius: 8,
    paddingHorizontal: 16,
    color: COLORS.white,
    fontFamily: "Inter_400Regular",
    fontSize: 16,
    marginBottom: 20,
  },

  // Primary button
  primaryButton: {
    height: 54,
    backgroundColor: COLORS.red,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  primaryButtonText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 18,
    color: COLORS.white,
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  buttonDisabled: {
    opacity: 0.6,
  },

  // Register link
  registerLink: {
    alignItems: "center",
    marginTop: 20,
  },
  registerLinkText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: COLORS.subtext,
  },
  registerLinkAccent: {
    fontFamily: "Inter_600SemiBold",
    color: COLORS.red,
  },

  // Divider
  divider: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 28,
    gap: 12,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.inputBorder,
  },
  dividerText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: COLORS.subtext,
  },

  // Google button
  googleButton: {
    height: 54,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.googleBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  googleButtonText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: COLORS.white,
    letterSpacing: 0.3,
  },

  // Error
  errorBanner: {
    backgroundColor: "#2A0A0A",
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  errorText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: COLORS.error,
    lineHeight: 20,
  },
});
