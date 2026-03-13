// ============================================================
// f1api.ts — Jolpica F1 API service + race result sync
// Base URL: https://api.jolpi.ca/ergast/f1
// ============================================================

import { supabase } from "./supabase";
import { calculateRaceScore } from "./scoring";
import type { UserPrediction, RaceResult } from "./scoring";
import type { H2HWinner, H2HMatchup } from "./supabase";

const BASE_URL = "https://api.jolpi.ca/ergast/f1";

// ─────────────────────────────────────────────
// RAW API RESPONSE TYPES
// ─────────────────────────────────────────────

interface JolpicaRace {
  round: string;
  raceName: string;
  Circuit: {
    circuitName: string;
    Location: {
      country: string;
    };
  };
  date: string;   // "YYYY-MM-DD"
  time?: string;  // "HH:MM:SSZ"
}

interface JolpicaDriver {
  driverId: string;
}

interface JolpicaResult {
  Driver: JolpicaDriver;
  status: string;
  FastestLap?: {
    rank: string;
  };
}

// ─────────────────────────────────────────────
// MAPPED OUTPUT TYPES
// ─────────────────────────────────────────────

/** Shape ready to insert into public.races */
export interface MappedRace {
  f1_round: number;
  season: number;
  name: string;
  circuit: string;
  country: string;
  race_start: string; // ISO 8601
}

export interface MappedPodium {
  p1: string;
  p2: string;
  p3: string;
}

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) {
    throw new Error(`Jolpica API error ${res.status}: ${path}`);
  }
  return res.json() as Promise<T>;
}

/** Returns true if a result status counts as "finished" (not a DNF) */
function isFinished(status: string): boolean {
  if (status === "Finished") return true;
  // "+X Laps" pattern — driver finished but was lapped
  if (/^\+\d+ Lap/.test(status)) return true;
  return false;
}

// ─────────────────────────────────────────────
// 1. getCurrentSeasonRaces
// ─────────────────────────────────────────────

/**
 * Fetches all races in the 2025 season.
 * Returns an array mapped to our Supabase races table shape.
 */
export async function getCurrentSeasonRaces(): Promise<MappedRace[]> {
  const data = await fetchJson<any>("/2025/races.json");
  const races: JolpicaRace[] = data?.MRData?.RaceTable?.Races ?? [];

  return races.map((r) => ({
    f1_round: parseInt(r.round, 10),
    season: 2025,
    name: r.raceName,
    circuit: r.Circuit.circuitName,
    country: r.Circuit.Location.country,
    // Combine date + time into a single ISO string; fall back to midnight UTC
    race_start: r.time
      ? `${r.date}T${r.time}`
      : `${r.date}T00:00:00Z`,
  }));
}

// ─────────────────────────────────────────────
// 2. getRaceResults
// ─────────────────────────────────────────────

/**
 * Returns the top-3 finishers (p1, p2, p3) for a given race.
 * Uses driverId (lowercase), e.g. "verstappen", "norris".
 */
export async function getRaceResults(
  season: number,
  round: number
): Promise<MappedPodium> {
  const data = await fetchJson<any>(`/${season}/${round}/results.json`);
  const results: JolpicaResult[] =
    data?.MRData?.RaceTable?.Races?.[0]?.Results ?? [];

  if (results.length < 3) {
    throw new Error(`Not enough results for ${season} round ${round}`);
  }

  return {
    p1: results[0].Driver.driverId,
    p2: results[1].Driver.driverId,
    p3: results[2].Driver.driverId,
  };
}

// ─────────────────────────────────────────────
// 3. getFastestLap
// ─────────────────────────────────────────────

/**
 * Returns the driverId of the driver who set the fastest lap.
 */
export async function getFastestLap(
  season: number,
  round: number
): Promise<string> {
  const data = await fetchJson<any>(
    `/${season}/${round}/fastest/1/results.json`
  );
  const results: JolpicaResult[] =
    data?.MRData?.RaceTable?.Races?.[0]?.Results ?? [];

  if (results.length === 0) {
    throw new Error(`No fastest lap data for ${season} round ${round}`);
  }

  return results[0].Driver.driverId;
}

// ─────────────────────────────────────────────
// 4. getRaceRetirements
// ─────────────────────────────────────────────

/**
 * Returns driverIds of all drivers who retired (DNF'd) in a race.
 * Excludes "Finished" and "+X Laps" statuses.
 */
export async function getRaceRetirements(
  season: number,
  round: number
): Promise<string[]> {
  const data = await fetchJson<any>(`/${season}/${round}/results.json`);
  const results: JolpicaResult[] =
    data?.MRData?.RaceTable?.Races?.[0]?.Results ?? [];

  return results
    .filter((r) => !isFinished(r.status))
    .map((r) => r.Driver.driverId);
}

// ─────────────────────────────────────────────
// 5. syncRaceResults
// ─────────────────────────────────────────────

/**
 * Fetches podium, fastest lap, and retirements in parallel,
 * upserts the combined result into Supabase race_results,
 * then triggers scoring for all predictions on this race.
 */
export async function syncRaceResults(
  season: number,
  round: number
): Promise<void> {
  // Resolve the race row to get its UUID
  const { data: race, error: raceError } = await supabase
    .from("races")
    .select("id")
    .eq("season", season)
    .eq("f1_round", round)
    .single();

  if (raceError || !race) {
    throw new Error(
      `Race not found in DB for season ${season} round ${round}: ${raceError?.message}`
    );
  }

  // Fetch all result data in parallel
  const [podium, fastestLap, dnfDrivers] = await Promise.all([
    getRaceResults(season, round),
    getFastestLap(season, round),
    getRaceRetirements(season, round),
  ]);

  // Upsert into race_results
  const { error: upsertError } = await supabase
    .from("race_results")
    .upsert({
      race_id: race.id,
      p1: podium.p1,
      p2: podium.p2,
      p3: podium.p3,
      fastest_lap: fastestLap,
      dnf_drivers: dnfDrivers,
      h2h_winners: [], // populated separately once H2H results are known
      fetched_at: new Date().toISOString(),
    });

  if (upsertError) {
    throw new Error(`Failed to upsert race_results: ${upsertError.message}`);
  }

  // Mark race as completed
  await supabase
    .from("races")
    .update({ status: "completed" })
    .eq("id", race.id);

  // Score all predictions for this race
  await scoreAllPredictionsForRace(race.id);
}

// ─────────────────────────────────────────────
// 6. scoreAllPredictionsForRace
// ─────────────────────────────────────────────

/**
 * Fetches all predictions + the official result for a race,
 * runs calculateRaceScore() for each, upserts into scores,
 * and updates each user's profile totals.
 */
export async function scoreAllPredictionsForRace(
  raceId: string
): Promise<void> {
  // Fetch predictions and result in parallel
  const [{ data: predictions, error: predError }, { data: result, error: resError }] =
    await Promise.all([
      supabase.from("predictions").select("*").eq("race_id", raceId),
      supabase.from("race_results").select("*").eq("race_id", raceId).single(),
    ]);

  if (predError) throw new Error(`Failed to fetch predictions: ${predError.message}`);
  if (resError || !result) throw new Error(`Failed to fetch race result: ${resError?.message}`);

  if (!predictions || predictions.length === 0) return;

  // Build the RaceResult shape expected by calculateRaceScore()
  const raceResult: RaceResult = {
    raceId,
    podium: { p1: result.p1, p2: result.p2, p3: result.p3 },
    fastestLap: result.fastest_lap,
    dnfDrivers: result.dnf_drivers,
    h2hMatchups: (result.h2h_winners as H2HWinner[]).map((w) => ({
      matchupId: w.matchupId,
      driverA: "",  // not needed for scoring — only winner is used
      driverB: "",
      winner: w.winner,
    })),
  };

  // Score each prediction and collect upserts
  const scoreRows = predictions.map((pred) => {
    const userPrediction: UserPrediction = {
      userId: pred.user_id,
      raceId,
      podium: {
        p1: pred.podium_p1,
        p2: pred.podium_p2,
        p3: pred.podium_p3,
      },
      fastestLap: pred.fastest_lap,
      dnfPicks: pred.dnf_picks,
      h2hPicks: pred.h2h_picks as UserPrediction["h2hPicks"],
    };

    const breakdown = calculateRaceScore(userPrediction, raceResult);

    return {
      user_id: pred.user_id,
      race_id: raceId,
      total_points: breakdown.total,
      breakdown,
      is_perfect_race: breakdown.perfectRaceBonus > 0,
      scored_at: new Date().toISOString(),
    };
  });

  // Upsert all score rows
  const { error: scoreError } = await supabase
    .from("scores")
    .upsert(scoreRows);

  if (scoreError) {
    throw new Error(`Failed to upsert scores: ${scoreError.message}`);
  }

  // Update profile totals for each affected user
  const uniqueUserIds = [...new Set(predictions.map((p) => p.user_id))];
  await Promise.all(
    uniqueUserIds.map((userId) =>
      supabase.rpc("update_profile_totals", { p_user_id: userId })
    )
  );
}

// ─────────────────────────────────────────────
// 7. assignH2HMatchups
// ─────────────────────────────────────────────

// 2026 intra-team rivalries (one per constructor)
const INTRA_TEAM_MATCHUPS: H2HMatchup[] = [
  { matchupId: "nor_vs_pia", driverA: "norris",      driverB: "piastri"    }, // McLaren
  { matchupId: "rus_vs_ant", driverA: "russell",     driverB: "antonelli"  }, // Mercedes
  { matchupId: "lec_vs_ham", driverA: "leclerc",     driverB: "hamilton"   }, // Ferrari
  { matchupId: "ver_vs_had", driverA: "verstappen",  driverB: "hadjar"     }, // Red Bull
  { matchupId: "alo_vs_str", driverA: "alonso",      driverB: "stroll"     }, // Aston Martin
  { matchupId: "sai_vs_alb", driverA: "sainz",       driverB: "albon"      }, // Williams
  { matchupId: "law_vs_lin", driverA: "lawson",      driverB: "lindblad"   }, // Racing Bulls
  { matchupId: "gas_vs_col", driverA: "gasly",       driverB: "colapinto"  }, // Alpine
  { matchupId: "hul_vs_bor", driverA: "hulkenberg",  driverB: "bortoleto"  }, // Audi
  { matchupId: "oco_vs_bea", driverA: "ocon",        driverB: "bearman"    }, // Haas
  { matchupId: "bot_vs_per", driverA: "bottas",      driverB: "perez"      }, // Cadillac
];

// 2026 cross-team rivalry matchups
const CROSS_TEAM_MATCHUPS: H2HMatchup[] = [
  { matchupId: "nor_vs_ver", driverA: "norris",     driverB: "verstappen" }, // reigning champ vs RB
  { matchupId: "nor_vs_rus", driverA: "norris",     driverB: "russell"    }, // title contenders
  { matchupId: "lec_vs_nor", driverA: "leclerc",    driverB: "norris"     },
  { matchupId: "ham_vs_rus", driverA: "hamilton",   driverB: "russell"    }, // ex-teammates
  { matchupId: "ver_vs_lec", driverA: "verstappen", driverB: "leclerc"    },
];

/**
 * Returns exactly 3 H2H matchups for a given race round:
 * 2 intra-team + 1 cross-team, rotated by round number.
 * Also persists the selection to the races.h2h_matchups column in Supabase.
 */
export async function assignH2HMatchups(round: number): Promise<H2HMatchup[]> {
  // Pick 2 intra-team matchups using consecutive rotation
  const intraA = INTRA_TEAM_MATCHUPS[round % INTRA_TEAM_MATCHUPS.length];
  const intraB = INTRA_TEAM_MATCHUPS[(round + 1) % INTRA_TEAM_MATCHUPS.length];

  // Pick 1 cross-team matchup
  const cross = CROSS_TEAM_MATCHUPS[round % CROSS_TEAM_MATCHUPS.length];

  const matchups: H2HMatchup[] = [intraA, intraB, cross];

  // Persist to the races row for this round
  const { error } = await supabase
    .from("races")
    .update({ h2h_matchups: matchups })
    .eq("f1_round", round);

  if (error) {
    throw new Error(`Failed to write h2h_matchups for round ${round}: ${error.message}`);
  }

  return matchups;
}
