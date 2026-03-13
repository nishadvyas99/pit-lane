import { create } from "zustand";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import type { Profile } from "../lib/supabase";

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────

// Only the fields we expose in the store (subset of the full Profile row)
export type AuthProfile = Pick<
  Profile,
  "id" | "username" | "avatar_url" | "total_points" | "races_played" | "perfect_races"
>;

interface AuthState {
  user: User | null;
  profile: AuthProfile | null;
  isLoading: boolean;

  setUser: (user: User | null) => void;
  setProfile: (profile: AuthProfile | null) => void;
  fetchProfile: (userId: string) => Promise<void>;
  signOut: () => Promise<void>;
}

// ─────────────────────────────────────────────
// STORE
// ─────────────────────────────────────────────

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  profile: null,
  isLoading: false,

  setUser(user) {
    set({ user });
  },

  setProfile(profile) {
    set({ profile });
  },

  async fetchProfile(userId) {
    set({ isLoading: true });
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, avatar_url, total_points, races_played, perfect_races")
        .eq("id", userId)
        .single();

      if (error) {
        console.warn("[authStore] fetchProfile error:", error.message);
        set({ profile: null });
        return;
      }

      set({ profile: data });
    } finally {
      set({ isLoading: false });
    }
  },

  async signOut() {
    await supabase.auth.signOut();
    set({ user: null, profile: null });
  },
}));
