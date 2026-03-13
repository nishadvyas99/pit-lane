import { create } from "zustand";
import { supabase } from "../lib/supabase";
import { getCurrentSeasonRaces } from "../lib/f1api";
import type { Race } from "../lib/supabase";

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────

interface RaceState {
  nextRace: Race | null;
  allRaces: Race[];
  isLoading: boolean;

  fetchNextRace: () => Promise<void>;
  fetchAllRaces: () => Promise<void>;
  syncRacesFromF1API: () => Promise<void>;
}

// ─────────────────────────────────────────────
// STORE
// ─────────────────────────────────────────────

export const useRaceStore = create<RaceState>((set) => ({
  nextRace: null,
  allRaces: [],
  isLoading: false,

  async fetchNextRace() {
    set({ isLoading: true });
    try {
      const { data, error } = await supabase
        .from("races")
        .select("*")
        .in("status", ["upcoming", "live"])
        .order("race_start", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.warn("[raceStore] fetchNextRace error:", error.message);
        set({ nextRace: null });
        return;
      }

      set({ nextRace: data });
    } finally {
      set({ isLoading: false });
    }
  },

  async fetchAllRaces() {
    set({ isLoading: true });
    try {
      const { data, error } = await supabase
        .from("races")
        .select("*")
        .eq("season", 2026)
        .order("race_start", { ascending: true });

      if (error) {
        console.warn("[raceStore] fetchAllRaces error:", error.message);
        return;
      }

      set({ allRaces: data ?? [] });
    } finally {
      set({ isLoading: false });
    }
  },

  async syncRacesFromF1API() {
    set({ isLoading: true });
    try {
      const mappedRaces = await getCurrentSeasonRaces();

      if (mappedRaces.length === 0) return;

      const { error } = await supabase
        .from("races")
        .upsert(mappedRaces, { onConflict: "season,f1_round" });

      if (error) {
        console.warn("[raceStore] syncRacesFromF1API upsert error:", error.message);
        return;
      }

      // Refresh local state after sync
      const { data, error: fetchError } = await supabase
        .from("races")
        .select("*")
        .eq("season", 2026)
        .order("race_start", { ascending: true });

      if (fetchError) {
        console.warn("[raceStore] syncRacesFromF1API fetch error:", fetchError.message);
        return;
      }

      set({ allRaces: data ?? [] });
    } finally {
      set({ isLoading: false });
    }
  },
}));
