import React, { useRef, useState } from "react";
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
  type TextInput as TextInputType,
} from "react-native";
import { useRouter } from "expo-router";
import { useFonts } from "expo-font";
import { Rajdhani_700Bold } from "@expo-google-fonts/rajdhani";
import { Inter_400Regular, Inter_600SemiBold } from "@expo-google-fonts/inter";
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
  inputBorderFocus: "#444444",
  placeholder: "#555555",
  subtext: "#888888",
  error: "#FF4D4D",
  errorBg: "#2A0A0A",
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────

interface FieldErrors {
  username?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  general?: string;
}

// ─────────────────────────────────────────────
// VALIDATION
// ─────────────────────────────────────────────

function validateFields(
  username: string,
  email: string,
  password: string,
  confirmPassword: string
): FieldErrors {
  const errors: FieldErrors = {};

  if (!username.trim()) {
    errors.username = "Username is required.";
  } else if (!USERNAME_REGEX.test(username.trim())) {
    errors.username =
      "3–20 characters. Letters, numbers, and underscores only.";
  }

  if (!email.trim()) {
    errors.email = "Email is required.";
  } else if (!EMAIL_REGEX.test(email.trim())) {
    errors.email = "Please enter a valid email address.";
  }

  if (!password) {
    errors.password = "Password is required.";
  } else if (password.length < 8) {
    errors.password = "Password must be at least 8 characters.";
  }

  if (!confirmPassword) {
    errors.confirmPassword = "Please confirm your password.";
  } else if (password !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return errors;
}

// ─────────────────────────────────────────────
// SUBCOMPONENTS
// ─────────────────────────────────────────────

interface FieldProps {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  error?: string;
  secureTextEntry?: boolean;
  keyboardType?: TextInputType["props"]["keyboardType"];
  autoCapitalize?: TextInputType["props"]["autoCapitalize"];
  returnKeyType?: TextInputType["props"]["returnKeyType"];
  onSubmitEditing?: () => void;
  inputRef?: React.RefObject<TextInputType | null>;
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  secureTextEntry = false,
  keyboardType = "default",
  autoCapitalize = "none",
  returnKeyType = "next",
  onSubmitEditing,
  inputRef,
}: FieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={fieldStyles.wrapper}>
      <Text style={fieldStyles.label}>{label}</Text>
      <TextInput
        ref={inputRef}
        style={[
          fieldStyles.input,
          focused && fieldStyles.inputFocused,
          !!error && fieldStyles.inputError,
        ]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.placeholder}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        selectionColor={COLORS.red}
      />
      {!!error && <Text style={fieldStyles.errorText}>{error}</Text>}
    </View>
  );
}

const fieldStyles = StyleSheet.create({
  wrapper: {
    marginBottom: 20,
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
  },
  inputFocused: {
    borderColor: COLORS.inputBorderFocus,
  },
  inputError: {
    borderColor: COLORS.error,
  },
  errorText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: COLORS.error,
    marginTop: 6,
  },
});

// ─────────────────────────────────────────────
// SCREEN
// ─────────────────────────────────────────────

export default function RegisterScreen() {
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  // Refs for sequential keyboard navigation
  const emailRef = useRef<TextInputType>(null);
  const passwordRef = useRef<TextInputType>(null);
  const confirmRef = useRef<TextInputType>(null);

  const [fontsLoaded] = useFonts({
    Rajdhani_700Bold,
    Inter_400Regular,
    Inter_600SemiBold,
  });

  // ── Handler ───────────────────────────────

  async function handleCreateAccount() {
    const fieldErrors = validateFields(username, email, password, confirmPassword);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setLoading(true);

    try {
      // 1. Create auth user
      const { data: signUpData, error: signUpError } =
        await supabase.auth.signUp({
          email: email.trim(),
          password,
        });

      if (signUpError) {
        setErrors({ general: signUpError.message });
        return;
      }

      const userId = signUpData.user?.id;
      if (!userId) {
        setErrors({ general: "Sign-up succeeded but no user ID was returned." });
        return;
      }

      // 2. Insert profile row
      const { error: profileError } = await supabase.from("profiles").insert({
        id: userId,
        username: username.trim(),
      });

      if (profileError) {
        // Username uniqueness violation
        if (profileError.code === "23505") {
          setErrors({ username: "That username is already taken." });
        } else {
          setErrors({ general: profileError.message });
        }
        return;
      }

      // 3. Navigate
      router.replace("/(tabs)/");
    } catch {
      setErrors({ general: "An unexpected error occurred. Please try again." });
    } finally {
      setLoading(false);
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
        {/* ── Heading ── */}
        <View style={styles.header}>
          <Text style={styles.heading}>JOIN THE GRID</Text>
          <View style={styles.headingUnderline} />
          <Text style={styles.subheading}>Create your Pit Lane account</Text>
        </View>

        {/* ── General error ── */}
        {!!errors.general && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{errors.general}</Text>
          </View>
        )}

        {/* ── Fields ── */}
        <Field
          label="Username"
          value={username}
          onChangeText={setUsername}
          placeholder="your_grid_name"
          error={errors.username}
          autoCapitalize="none"
          returnKeyType="next"
          onSubmitEditing={() => emailRef.current?.focus()}
        />

        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          error={errors.email}
          keyboardType="email-address"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          inputRef={emailRef}
        />

        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="Min. 8 characters"
          error={errors.password}
          secureTextEntry
          returnKeyType="next"
          onSubmitEditing={() => confirmRef.current?.focus()}
          inputRef={passwordRef}
        />

        <Field
          label="Confirm Password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Re-enter your password"
          error={errors.confirmPassword}
          secureTextEntry
          returnKeyType="done"
          onSubmitEditing={handleCreateAccount}
          inputRef={confirmRef}
        />

        {/* ── Submit ── */}
        <TouchableOpacity
          style={[styles.primaryButton, loading && styles.buttonDisabled]}
          onPress={handleCreateAccount}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text style={styles.primaryButtonText}>Create Account</Text>
          )}
        </TouchableOpacity>

        {/* ── Sign in link ── */}
        <TouchableOpacity
          style={styles.signInLink}
          onPress={() => router.push("/(auth)/login")}
          activeOpacity={0.7}
        >
          <Text style={styles.signInLinkText}>
            Already have an account?{" "}
            <Text style={styles.signInLinkAccent}>Sign In</Text>
          </Text>
        </TouchableOpacity>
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
    paddingHorizontal: 28,
    paddingVertical: 60,
  },

  // Header
  header: {
    alignItems: "center",
    marginBottom: 40,
  },
  heading: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 40,
    color: COLORS.white,
    letterSpacing: 6,
  },
  headingUnderline: {
    height: 3,
    width: 64,
    backgroundColor: COLORS.red,
    marginTop: 6,
    marginBottom: 14,
  },
  subheading: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: COLORS.subtext,
  },

  // General error banner
  errorBanner: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  errorBannerText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: COLORS.error,
    lineHeight: 20,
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

  // Sign in link
  signInLink: {
    alignItems: "center",
    marginTop: 24,
  },
  signInLinkText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: COLORS.subtext,
  },
  signInLinkAccent: {
    fontFamily: "Inter_600SemiBold",
    color: COLORS.red,
  },
});
