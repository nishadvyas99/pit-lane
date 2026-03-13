import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Clipboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useFonts } from "expo-font";
import { Rajdhani_700Bold } from "@expo-google-fonts/rajdhani";
import { Inter_400Regular, Inter_600SemiBold } from "@expo-google-fonts/inter";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../lib/supabase";

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const C = {
  bg:          "#0A0A0A",
  card:        "#111111",
  cardBorder:  "#1E1E1E",
  red:         "#E8002D",
  white:       "#FFFFFF",
  subtext:     "#888888",
  inputBg:     "#1A1A1A",
  inputBorder: "#2A2A2A",
  placeholder: "#555555",
  error:       "#FF4D4D",
  errorBg:     "#2A0A0A",
  success:     "#4ADE80",
  successBg:   "#0D2B14",
  successBorder:"#1A6B2A",
  codeBg:      "#0F1F0F",
  codeBorder:  "#1A6B2A",
};

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I to avoid confusion

function generateCode(): string {
  return Array.from({ length: 6 }, () =>
    CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
  ).join("");
}

type Tab = "create" | "join";

// ─────────────────────────────────────────────
// SCREEN
// ─────────────────────────────────────────────

export default function GroupScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string }>();

  // Pre-fill invite code from deep link
  const [tab, setTab] = useState<Tab>(params.code ? "join" : "create");
  const [groupName, setGroupName] = useState("");
  const [inviteCode, setInviteCode] = useState(params.code ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // "Create" success state
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [codeCopied, setCodeCopied] = useState(false);

  // "Join" success state
  const [joinedGroupName, setJoinedGroupName] = useState<string | null>(null);

  const [fontsLoaded] = useFonts({ Rajdhani_700Bold, Inter_400Regular, Inter_600SemiBold });

  // Switch to join tab if deep-link code arrives after mount
  useEffect(() => {
    if (params.code) {
      setTab("join");
      setInviteCode(params.code);
    }
  }, [params.code]);

  // ── CREATE ──────────────────────────────────

  async function handleCreate() {
    if (!groupName.trim()) {
      setError("Please enter a group name.");
      return;
    }
    setError(null);
    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setError("Not signed in."); return; }

      // Keep generating until we get a unique code
      let code = "";
      let attempts = 0;
      while (attempts < 10) {
        code = generateCode();
        const { data: existing } = await supabase
          .from("groups")
          .select("id")
          .eq("invite_code", code)
          .maybeSingle();
        if (!existing) break;
        attempts++;
      }

      const { data: group, error: groupErr } = await supabase
        .from("groups")
        .insert({ name: groupName.trim(), invite_code: code, created_by: user.id })
        .select()
        .single();

      if (groupErr) { setError(groupErr.message); return; }

      const { error: memberErr } = await supabase
        .from("group_members")
        .insert({ group_id: group.id, user_id: user.id });

      if (memberErr) { setError(memberErr.message); return; }

      setCreatedCode(code);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // ── JOIN ─────────────────────────────────────

  async function handleJoin() {
    const code = inviteCode.trim().toUpperCase();
    if (code.length !== 6) {
      setError("Please enter a 6-character invite code.");
      return;
    }
    setError(null);
    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setError("Not signed in."); return; }

      const { data: group, error: groupErr } = await supabase
        .from("groups")
        .select("id, name")
        .eq("invite_code", code)
        .maybeSingle();

      if (groupErr) { setError(groupErr.message); return; }
      if (!group) { setError("Invalid invite code. Check it and try again."); return; }

      // Guard: already a member?
      const { data: existing } = await supabase
        .from("group_members")
        .select("group_id")
        .eq("group_id", group.id)
        .eq("user_id", user.id)
        .maybeSingle();

      if (existing) {
        setJoinedGroupName(group.name); // already in — just show success
        return;
      }

      const { error: memberErr } = await supabase
        .from("group_members")
        .insert({ group_id: group.id, user_id: user.id });

      if (memberErr) { setError(memberErr.message); return; }

      setJoinedGroupName(group.name);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleCopyCode() {
    if (!createdCode) return;
    Clipboard.setString(createdCode);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2000);
  }

  if (!fontsLoaded) return null;

  // ── SUCCESS: created ──────────────────────────

  if (createdCode) {
    return (
      <View style={styles.flex}>
        <ScrollView contentContainerStyle={styles.centerContent}>
          <Text style={styles.heading}>GROUP CREATED</Text>
          <View style={styles.headingUnderline} />
          <Text style={styles.subText}>Share this code with your friends</Text>

          <TouchableOpacity style={styles.codeBlock} onPress={handleCopyCode} activeOpacity={0.8}>
            <Text style={styles.codeText}>{createdCode}</Text>
            <Ionicons
              name={codeCopied ? "checkmark-circle" : "copy-outline"}
              size={24}
              color={codeCopied ? C.success : C.subtext}
              style={{ marginLeft: 14 }}
            />
          </TouchableOpacity>
          <Text style={styles.codeHint}>Tap to copy</Text>

          <TouchableOpacity style={styles.primaryButton} onPress={() => router.replace("/(tabs)/")}>
            <Text style={styles.primaryButtonText}>Continue →</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  // ── SUCCESS: joined ───────────────────────────

  if (joinedGroupName) {
    return (
      <View style={styles.flex}>
        <ScrollView contentContainerStyle={styles.centerContent}>
          <View style={styles.successIcon}>
            <Ionicons name="flag-sharp" size={36} color={C.success} />
          </View>
          <Text style={styles.heading}>YOU'RE IN!</Text>
          <View style={styles.headingUnderline} />
          <Text style={styles.joinedName}>Joined {joinedGroupName} 🏁</Text>
          <Text style={styles.subText}>Compete with your friends all season.</Text>

          <TouchableOpacity style={styles.primaryButton} onPress={() => router.replace("/(tabs)/")}>
            <Text style={styles.primaryButtonText}>Continue →</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  // ── MAIN FORM ─────────────────────────────────

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Heading */}
        <Text style={styles.heading}>JOIN THE PACK</Text>
        <View style={styles.headingUnderline} />
        <Text style={styles.subText}>
          Create a group with friends or join one with an invite code.
        </Text>

        {/* Tab switcher */}
        <View style={styles.tabs}>
          {(["create", "join"] as Tab[]).map((t) => (
            <TouchableOpacity
              key={t}
              style={[styles.tab, tab === t && styles.tabActive]}
              onPress={() => { setTab(t); setError(null); }}
            >
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                {t === "create" ? "Create Group" : "Join Group"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Error banner */}
        {error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {/* ── CREATE tab ── */}
        {tab === "create" && (
          <View style={styles.formBlock}>
            <Text style={styles.label}>GROUP NAME</Text>
            <TextInput
              style={styles.input}
              value={groupName}
              onChangeText={setGroupName}
              placeholder="e.g. Paddock Club"
              placeholderTextColor={C.placeholder}
              autoCapitalize="words"
              returnKeyType="done"
              onSubmitEditing={handleCreate}
              selectionColor={C.red}
            />
            <Text style={styles.hint}>
              A 6-character invite code will be generated automatically.
            </Text>

            <TouchableOpacity
              style={[styles.primaryButton, loading && styles.buttonDisabled]}
              onPress={handleCreate}
              disabled={loading}
            >
              {loading
                ? <ActivityIndicator color={C.white} />
                : <Text style={styles.primaryButtonText}>Create Group</Text>
              }
            </TouchableOpacity>
          </View>
        )}

        {/* ── JOIN tab ── */}
        {tab === "join" && (
          <View style={styles.formBlock}>
            <Text style={styles.label}>INVITE CODE</Text>
            <TextInput
              style={[styles.input, styles.codeInput]}
              value={inviteCode}
              onChangeText={(v) => setInviteCode(v.toUpperCase().slice(0, 6))}
              placeholder="e.g. XK9P2R"
              placeholderTextColor={C.placeholder}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={6}
              returnKeyType="done"
              onSubmitEditing={handleJoin}
              selectionColor={C.red}
            />

            <TouchableOpacity
              style={[styles.primaryButton, loading && styles.buttonDisabled]}
              onPress={handleJoin}
              disabled={loading}
            >
              {loading
                ? <ActivityIndicator color={C.white} />
                : <Text style={styles.primaryButtonText}>Join Group</Text>
              }
            </TouchableOpacity>
          </View>
        )}

        {/* Skip link */}
        <TouchableOpacity
          style={styles.skipLink}
          onPress={() => router.replace("/(tabs)/")}
        >
          <Text style={styles.skipText}>Skip for now</Text>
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
    backgroundColor: C.bg,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 28,
    paddingVertical: 60,
  },
  centerContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 28,
    paddingVertical: 60,
  },

  // Heading
  heading: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 36,
    color: C.white,
    letterSpacing: 4,
    textAlign: "center",
  },
  headingUnderline: {
    height: 3,
    width: 56,
    backgroundColor: C.red,
    marginTop: 6,
    marginBottom: 16,
    alignSelf: "center",
  },
  subText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: C.subtext,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 32,
  },

  // Tabs
  tabs: {
    flexDirection: "row",
    backgroundColor: C.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.cardBorder,
    padding: 4,
    marginBottom: 24,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
  },
  tabActive: {
    backgroundColor: C.red,
  },
  tabText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: C.subtext,
  },
  tabTextActive: {
    color: C.white,
  },

  // Form
  formBlock: {
    gap: 0,
  },
  label: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: C.subtext,
    letterSpacing: 1,
    marginBottom: 8,
  },
  input: {
    height: 52,
    backgroundColor: C.inputBg,
    borderWidth: 1,
    borderColor: C.inputBorder,
    borderRadius: 8,
    paddingHorizontal: 16,
    color: C.white,
    fontFamily: "Inter_400Regular",
    fontSize: 16,
    marginBottom: 12,
  },
  codeInput: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 24,
    letterSpacing: 6,
    textAlign: "center",
  },
  hint: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: C.subtext,
    marginBottom: 20,
    lineHeight: 18,
  },

  // Error
  errorBanner: {
    backgroundColor: C.errorBg,
    borderWidth: 1,
    borderColor: C.error,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  errorText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: C.error,
  },

  // Primary button
  primaryButton: {
    height: 54,
    backgroundColor: C.red,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  primaryButtonText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 18,
    color: C.white,
    letterSpacing: 1.5,
  },
  buttonDisabled: {
    opacity: 0.5,
  },

  // Skip
  skipLink: {
    alignItems: "center",
    marginTop: 24,
  },
  skipText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: C.subtext,
  },

  // Success: code block
  codeBlock: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.codeBg,
    borderWidth: 1,
    borderColor: C.codeBorder,
    borderRadius: 12,
    paddingHorizontal: 28,
    paddingVertical: 20,
    marginBottom: 8,
  },
  codeText: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 38,
    color: C.success,
    letterSpacing: 8,
  },
  codeHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: C.subtext,
    marginBottom: 32,
  },

  // Success: joined
  successIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.successBg,
    borderWidth: 1,
    borderColor: C.successBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  joinedName: {
    fontFamily: "Rajdhani_700Bold",
    fontSize: 22,
    color: C.white,
    letterSpacing: 0.5,
    marginBottom: 8,
    textAlign: "center",
  },
});
