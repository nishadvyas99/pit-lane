// ============================================================
// scoring.ts — Pit Lane F1 Fantasy Scoring Engine
// ============================================================
// All scoring logic lives here. Pure functions only — no DB calls.
// Call calculateRaceScore() with prediction + result to get points.
// ============================================================

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────

export type DriverId = string; // e.g. "hamilton", "verstappen"

/** What a user submits before race lock */
export interface UserPrediction {
  userId: string;
  raceId: string;

  // Podium — all three required
  podium: {
    p1: DriverId;
    p2: DriverId;
    p3: DriverId;
  };

  // Fastest lap — single pick
  fastestLap: DriverId;

  // DNF — 1, 2, or 3 drivers (confidence tier)
  dnfPicks: DriverId[]; // length 1 | 2 | 3

  // H2H — app assigns 3 matchups, user picks winner of each
  h2hPicks: {
    matchupId: string; // assigned by app e.g. "nor_vs_pia"
    pickedWinner: DriverId;
  }[];
}

/** Official race result (fetched from Jolpica F1 API + processed) */
export interface RaceResult {
  raceId: string;

  podium: {
    p1: DriverId;
    p2: DriverId;
    p3: DriverId;
  };

  fastestLap: DriverId;

  // All drivers who DNF'd this race
  dnfDrivers: DriverId[];

  // App-assigned H2H matchups with actual finishing positions
  h2hMatchups: {
    matchupId: string;
    driverA: DriverId;
    driverB: DriverId;
    winner: DriverId; // whoever finished higher
  }[];
}

/** Detailed per-category breakdown stored in DB */
export interface ScoreBreakdown {
  podium: {
    p1Points: number;       // 10 | 4 | 0
    p2Points: number;
    p3Points: number;
    perfectPodiumBonus: number; // 10 if all 3 exact, else 0
    subtotal: number;
  };

  fastestLap: {
    points: number;         // 7 | 0
  };

  dnf: {
    picksCount: number;     // 1 | 2 | 3
    pointsPerHit: number;   // 8 | 4 | 2
    hits: DriverId[];       // which picks were correct
    subtotal: number;
  };

  h2h: {
    results: {
      matchupId: string;
      correct: boolean;
      points: number;       // 4 | 0
    }[];
    allCorrectBonus: number; // 5 if all 3 correct, else 0
    subtotal: number;
  };

  perfectRaceBonus: number;   // 20 if podium perfect + fastest lap + all h2h correct

  total: number;
}

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const POINTS = {
  PODIUM_EXACT: 10,
  PODIUM_ON_PODIUM_WRONG_POS: 4,
  PODIUM_PERFECT_BONUS: 10,

  FASTEST_LAP: 7,

  DNF_POINTS_BY_PICKS: {
    1: 8,
    2: 4,
    3: 2,
  } as Record<number, number>,

  H2H_CORRECT: 4,
  H2H_ALL_CORRECT_BONUS: 5,

  PERFECT_RACE_BONUS: 20,
} as const;

// ─────────────────────────────────────────────
// CORE ENGINE
// ─────────────────────────────────────────────

/**
 * Main entry point.
 * Pass in a user's prediction and the official race result.
 * Returns a full ScoreBreakdown with total points.
 */
export function calculateRaceScore(
  prediction: UserPrediction,
  result: RaceResult
): ScoreBreakdown {
  const podiumScore = scorePodium(prediction.podium, result.podium);
  const fastestLapScore = scoreFastestLap(prediction.fastestLap, result.fastestLap);
  const dnfScore = scoreDNF(prediction.dnfPicks, result.dnfDrivers);
  const h2hScore = scoreH2H(prediction.h2hPicks, result.h2hMatchups);

  // Perfect race: exact podium + fastest lap + all 3 H2H correct
  const isPerfectRace =
    podiumScore.perfectPodiumBonus === POINTS.PODIUM_PERFECT_BONUS &&
    fastestLapScore.points === POINTS.FASTEST_LAP &&
    h2hScore.allCorrectBonus === POINTS.H2H_ALL_CORRECT_BONUS;

  const perfectRaceBonus = isPerfectRace ? POINTS.PERFECT_RACE_BONUS : 0;

  const total =
    podiumScore.subtotal +
    fastestLapScore.points +
    dnfScore.subtotal +
    h2hScore.subtotal +
    perfectRaceBonus;

  return {
    podium: podiumScore,
    fastestLap: fastestLapScore,
    dnf: dnfScore,
    h2h: h2hScore,
    perfectRaceBonus,
    total,
  };
}

// ─────────────────────────────────────────────
// PODIUM SCORER
// ─────────────────────────────────────────────

function scorePodium(
  predicted: UserPrediction["podium"],
  actual: RaceResult["podium"]
): ScoreBreakdown["podium"] {
  const actualPodiumSet = new Set([actual.p1, actual.p2, actual.p3]);

  function scorePosition(pick: DriverId, correctDriver: DriverId): number {
    if (pick === correctDriver) return POINTS.PODIUM_EXACT;           // right driver, right spot
    if (actualPodiumSet.has(pick)) return POINTS.PODIUM_ON_PODIUM_WRONG_POS; // right driver, wrong spot
    return 0;
  }

  const p1Points = scorePosition(predicted.p1, actual.p1);
  const p2Points = scorePosition(predicted.p2, actual.p2);
  const p3Points = scorePosition(predicted.p3, actual.p3);

  const isPerfect =
    predicted.p1 === actual.p1 &&
    predicted.p2 === actual.p2 &&
    predicted.p3 === actual.p3;

  const perfectPodiumBonus = isPerfect ? POINTS.PODIUM_PERFECT_BONUS : 0;
  const subtotal = p1Points + p2Points + p3Points + perfectPodiumBonus;

  return { p1Points, p2Points, p3Points, perfectPodiumBonus, subtotal };
}

// ─────────────────────────────────────────────
// FASTEST LAP SCORER
// ─────────────────────────────────────────────

function scoreFastestLap(
  predicted: DriverId,
  actual: DriverId
): ScoreBreakdown["fastestLap"] {
  return {
    points: predicted === actual ? POINTS.FASTEST_LAP : 0,
  };
}

// ─────────────────────────────────────────────
// DNF SCORER — Confidence Tier System
// ─────────────────────────────────────────────

function scoreDNF(
  picks: DriverId[],
  actualDNFs: DriverId[]
): ScoreBreakdown["dnf"] {
  // Guard: enforce 1–3 picks only
  const validPicks = picks.slice(0, 3);
  const picksCount = Math.max(1, Math.min(3, validPicks.length)) as 1 | 2 | 3;

  const pointsPerHit = POINTS.DNF_POINTS_BY_PICKS[picksCount];
  const actualDNFSet = new Set(actualDNFs);

  const hits = validPicks.filter((d) => actualDNFSet.has(d));
  const subtotal = hits.length * pointsPerHit;

  return {
    picksCount,
    pointsPerHit,
    hits,
    subtotal,
  };
}

// ─────────────────────────────────────────────
// H2H SCORER
// ─────────────────────────────────────────────

function scoreH2H(
  userPicks: UserPrediction["h2hPicks"],
  matchups: RaceResult["h2hMatchups"]
): ScoreBreakdown["h2h"] {
  // Build a map of matchupId → actual winner for O(1) lookup
  const actualWinners = new Map(matchups.map((m) => [m.matchupId, m.winner]));

  const results = userPicks.map((pick) => {
    const actualWinner = actualWinners.get(pick.matchupId);
    const correct = actualWinner === pick.pickedWinner;
    return {
      matchupId: pick.matchupId,
      correct,
      points: correct ? POINTS.H2H_CORRECT : 0,
    };
  });

  const allCorrect = results.length === 3 && results.every((r) => r.correct);
  const allCorrectBonus = allCorrect ? POINTS.H2H_ALL_CORRECT_BONUS : 0;
  const subtotal = results.reduce((sum, r) => sum + r.points, 0) + allCorrectBonus;

  return { results, allCorrectBonus, subtotal };
}

// ─────────────────────────────────────────────
// VALIDATION — call before accepting prediction
// ─────────────────────────────────────────────

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validatePrediction(prediction: UserPrediction): ValidationResult {
  const errors: string[] = [];

  // Podium: all three positions must be filled and unique
  const podiumDrivers = [
    prediction.podium.p1,
    prediction.podium.p2,
    prediction.podium.p3,
  ];
  if (podiumDrivers.some((d) => !d)) {
    errors.push("All three podium positions must be filled.");
  }
  if (new Set(podiumDrivers).size !== 3) {
    errors.push("You cannot pick the same driver for multiple podium positions.");
  }

  // Fastest lap: must be filled
  if (!prediction.fastestLap) {
    errors.push("Fastest lap pick is required.");
  }

  // DNF: 1–3 picks, no duplicates
  if (prediction.dnfPicks.length < 1 || prediction.dnfPicks.length > 3) {
    errors.push("DNF picks must be between 1 and 3 drivers.");
  }
  if (new Set(prediction.dnfPicks).size !== prediction.dnfPicks.length) {
    errors.push("DNF picks must all be different drivers.");
  }

  // H2H: must have exactly 3 picks (one per assigned matchup)
  if (prediction.h2hPicks.length !== 3) {
    errors.push("You must pick a winner for all 3 H2H matchups.");
  }
  const h2hMatchupIds = prediction.h2hPicks.map((p) => p.matchupId);
  if (new Set(h2hMatchupIds).size !== h2hMatchupIds.length) {
    errors.push("Duplicate H2H matchup entries detected.");
  }

  return { valid: errors.length === 0, errors };
}

// ─────────────────────────────────────────────
// LEADERBOARD HELPERS
// ─────────────────────────────────────────────

export interface LeaderboardEntry {
  userId: string;
  username: string;
  totalPoints: number;
  racesPlayed: number;
  perfectRaces: number;
  avgPointsPerRace: number;
}

/** Sort leaderboard entries — primary: totalPoints, tiebreak: perfectRaces */
export function sortLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    return b.perfectRaces - a.perfectRaces;
  });
}

/** Max theoretical points in a single race (for UI progress bars) */
export const MAX_POINTS_PER_RACE =
  POINTS.PODIUM_EXACT * 3 +         // 30 — all exact positions
  POINTS.PODIUM_PERFECT_BONUS +      // 10 — perfect podium bonus
  POINTS.FASTEST_LAP +               // 7
  POINTS.DNF_POINTS_BY_PICKS[1] +    // 8 — single correct DNF pick
  POINTS.H2H_CORRECT * 3 +           // 12 — all 3 H2H correct
  POINTS.H2H_ALL_CORRECT_BONUS +     // 5
  POINTS.PERFECT_RACE_BONUS;         // 20
// = 92 pts max
