import { useEffect, useState } from "react";
import { View, StyleSheet } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as Linking from "expo-linking";
import { supabase } from "../lib/supabase";
import { ToastProvider } from "../components/Toast";
import type { Session } from "@supabase/supabase-js";

// ─────────────────────────────────────────────
// ROOT LAYOUT
// ─────────────────────────────────────────────

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();

  // null  = still checking (show splash)
  // false = no session
  // Session = authenticated
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  // ── Deep link handler ─────────────────────

  useEffect(() => {
    // Handle deep links that arrive while the app is already open
    const sub = Linking.addEventListener("url", ({ url }) => {
      handleDeepLink(url);
    });

    // Handle deep link that cold-started the app
    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink(url);
    });

    return () => sub.remove();
  }, []);

  function handleDeepLink(url: string) {
    // Expected format: pitlane://join/XK9P2R
    const parsed = Linking.parse(url);
    if (parsed.hostname === "join" && parsed.path) {
      const code = parsed.path.replace("/", "").toUpperCase();
      if (code.length === 6) {
        router.push({ pathname: "/(auth)/group", params: { code } });
      }
    }
  }

  // ── Session bootstrap + live listener ─────

  useEffect(() => {
    // 1. Read the existing session synchronously (cached by Supabase client)
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
    });

    // 2. Keep state in sync for the lifetime of the app
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession ?? null);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  // ── Route guard ───────────────────────────

  useEffect(() => {
    // Still loading — don't redirect yet
    if (session === undefined) return;

    const inAuthGroup = segments[0] === "(auth)";

    if (session && inAuthGroup) {
      // Logged in but sitting on an auth screen → push to app
      router.replace("/(tabs)/");
    } else if (!session && !inAuthGroup) {
      // No session and not on an auth screen → send to login
      router.replace("/(auth)/login");
    }
  }, [session, segments]);

  // ── Loading splash ────────────────────────
  // Render a plain dark view while session is resolving.
  // This prevents any flash of white / wrong screen.

  if (session === undefined) {
    return (
      <SafeAreaProvider>
        <ToastProvider>
          <StatusBar style="light" />
          <View style={styles.splash} />
        </ToastProvider>
      </SafeAreaProvider>
    );
  }

  // ── App shell ─────────────────────────────

  return (
    <SafeAreaProvider>
      <ToastProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
        </Stack>
        {/* group.tsx lives outside (auth) so the route guard doesn't redirect
            authenticated users away from it during onboarding */}
      </ToastProvider>
    </SafeAreaProvider>
  );
}

// ─────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: "#0A0A0A",
  },
});
