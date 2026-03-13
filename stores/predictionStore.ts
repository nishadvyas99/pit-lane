import { create } from "zustand";
import { supabase } from "../lib/supabase";
import { validatePrediction } from "../lib/scoring";
import type { UserPrediction } from "../lib/scoring";

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────

export interface CurrentPrediction {
  podium: {
    p1: string | null;
    p2: string | null;
    p3: string | null;
  };
  fastestLap: string | null;
  dnfPicks: string[];
  h2hPicks: { matchupId: string; pickedWinner: string }[];
}

const BLANK_PREDICTION: CurrentPrediction = {
  podium: { p1: null, p2: null, p3: null },
  fastestLap: null,
  dnfPicks: [],
  h2hPicks: [],
};

interface PredictionState {
  currentPrediction: CurrentPrediction;
  submittedPredictions: Record<string, UserPrediction>; // keyed by raceId
  isSubmitting: boolean;
  isLocked: boolean;

  setPodiumPick: (position: "p1" | "p2" | "p3", driverId: string) => void;
  setFastestLap: (driverId: string) => void;
  setDnfPick: (driverId: string) => void;
  setH2hPick: (matchupId: string, pickedWinner: string) => void;
  clearPrediction: () => void;
  submitPrediction: (userId: string, raceId: string) => Promise<void>;
  fetchExistingPrediction: (userId: string, raceId: string) => Promise<void>;
}

// ─────────────────────────────────────────────
// STORE
// ─────────────────────────────────────────────

export const usePredictionStore = create<PredictionState>((set, get) => ({
  currentPrediction: { ...BLANK_PREDICTION, podium: { ...BLANK_PREDICTION.podium } },
  submittedPredictions: {},
  isSubmitting: false,
  isLocked: false,

  // ── Podium ──────────────────────────────────

  setPodiumPick(position, driverId) {
    set((state) => {
      const podium = { ...state.currentPrediction.podium };

      // Clear the driver from any other podium slot they may already occupy
      const positions = ["p1", "p2", "p3"] as const;
      for (const pos of positions) {
        if (pos !== position && podium[pos] === driverId) {
          podium[pos] = null;
        }
      }

      podium[position] = driverId;
      return {
        currentPrediction: { ...state.currentPrediction, podium },
      };
    });
  },

  // ── Fastest lap ─────────────────────────────

  setFastestLap(driverId) {
    set((state) => ({
      currentPrediction: { ...state.currentPrediction, fastestLap: driverId },
    }));
  },

  // ── DNF picks ───────────────────────────────

  setDnfPick(driverId) {
    set((state) => {
      const { dnfPicks, podium } = state.currentPrediction;

      // Block drivers already on the podium
      const podiumSet = new Set([podium.p1, podium.p2, podium.p3].filter(Boolean));
      if (podiumSet.has(driverId)) return state;

      const alreadyPicked = dnfPicks.includes(driverId);

      // Toggle off
      if (alreadyPicked) {
        return {
          currentPrediction: {
            ...state.currentPrediction,
            dnfPicks: dnfPicks.filter((d) => d !== driverId),
          },
        };
      }

      // Enforce max 3
      if (dnfPicks.length >= 3) return state;

      return {
        currentPrediction: {
          ...state.currentPrediction,
          dnfPicks: [...dnfPicks, driverId],
        },
      };
    });
  },

  // ── H2H picks ───────────────────────────────

  setH2hPick(matchupId, pickedWinner) {
    set((state) => {
      const rest = state.currentPrediction.h2hPicks.filter(
        (p) => p.matchupId !== matchupId
      );
      return {
        currentPrediction: {
          ...state.currentPrediction,
          h2hPicks: [...rest, { matchupId, pickedWinner }],
        },
      };
    });
  },

  // ── Clear ────────────────────────────────────

  clearPrediction() {
    set({
      currentPrediction: {
        ...BLANK_PREDICTION,
        podium: { ...BLANK_PREDICTION.podium },
        dnfPicks: [],
        h2hPicks: [],
      },
      isLocked: false,
    });
  },

  // ── Submit ───────────────────────────────────

  async submitPrediction(userId, raceId) {
    const { currentPrediction } = get();

    // Build the UserPrediction shape required by validatePrediction()
    const prediction: UserPrediction = {
      userId,
      raceId,
      podium: {
        p1: currentPrediction.podium.p1 ?? "",
        p2: currentPrediction.podium.p2 ?? "",
        p3: currentPrediction.podium.p3 ?? "",
      },
      fastestLap: currentPrediction.fastestLap ?? "",
      dnfPicks: currentPrediction.dnfPicks,
      h2hPicks: currentPrediction.h2hPicks,
    };

    // Client-side validation before any network call
    const { valid, errors } = validatePrediction(prediction);
    if (!valid) {
      throw new Error(errors.join("\n"));
    }

    set({ isSubmitting: true });
    try {
      const { error } = await supabase.from("predictions").upsert(
        {
          user_id: userId,
          race_id: raceId,
          podium_p1: prediction.podium.p1,
          podium_p2: prediction.podium.p2,
          podium_p3: prediction.podium.p3,
          fastest_lap: prediction.fastestLap,
          dnf_picks: prediction.dnfPicks,
          h2h_picks: prediction.h2hPicks,
          submitted_at: new Date().toISOString(),
          is_locked: false,
        },
        { onConflict: "user_id,race_id" }
      );

      if (error) throw new Error(error.message);

      set((state) => ({
        isLocked: true,
        submittedPredictions: {
          ...state.submittedPredictions,
          [raceId]: prediction,
        },
      }));
    } finally {
      set({ isSubmitting: false });
    }
  },

  // ── Fetch existing ───────────────────────────

  async fetchExistingPrediction(userId, raceId) {
    const [predRes, raceRes] = await Promise.all([
      supabase
        .from("predictions")
        .select("*")
        .eq("user_id", userId)
        .eq("race_id", raceId)
        .maybeSingle(),
      supabase
        .from("races")
        .select("race_start, status")
        .eq("id", raceId)
        .single(),
    ]);

    // Determine lock state from race timing
    const race = raceRes.data;
    const locked =
      race?.status === "completed" ||
      race?.status === "live" ||
      (race?.race_start
        ? new Date(race.race_start).getTime() - Date.now() < 60 * 60 * 1000
        : false);

    const pred = predRes.data;
    if (!pred) {
      // No existing prediction — just update the lock flag
      set({ isLocked: locked });
      return;
    }

    // Hydrate currentPrediction from the saved row
    set({
      isLocked: locked || pred.is_locked,
      currentPrediction: {
        podium: {
          p1: pred.podium_p1,
          p2: pred.podium_p2,
          p3: pred.podium_p3,
        },
        fastestLap: pred.fastest_lap,
        dnfPicks: pred.dnf_picks ?? [],
        h2hPicks: (pred.h2h_picks as { matchupId: string; pickedWinner: string }[]) ?? [],
      },
    });
  },
}));
