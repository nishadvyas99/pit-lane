import { createClient } from "@supabase/supabase-js";
import type { ScoreBreakdown } from "./scoring";

// ─────────────────────────────────────────────
// JSONB SHAPES (inline types for jsonb columns)
// ─────────────────────────────────────────────

export interface H2HMatchup {
  matchupId: string;
  driverA: string;
  driverB: string;
}

export interface H2HWinner {
  matchupId: string;
  winner: string;
}

export interface H2HPick {
  matchupId: string;
  pickedWinner: string;
}

// ─────────────────────────────────────────────
// DATABASE TYPES
// ─────────────────────────────────────────────

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          avatar_url: string | null;
          total_points: number;
          races_played: number;
          perfect_races: number;
          created_at: string;
        };
        Insert: {
          id: string; // must match auth.users id
          username: string;
          avatar_url?: string | null;
          total_points?: number;
          races_played?: number;
          perfect_races?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          username?: string;
          avatar_url?: string | null;
          total_points?: number;
          races_played?: number;
          perfect_races?: number;
          created_at?: string;
        };
      };

      groups: {
        Row: {
          id: string;
          name: string;
          invite_code: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          invite_code: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          invite_code?: string;
          created_by?: string | null;
          created_at?: string;
        };
      };

      group_members: {
        Row: {
          group_id: string;
          user_id: string;
          joined_at: string;
        };
        Insert: {
          group_id: string;
          user_id: string;
          joined_at?: string;
        };
        Update: {
          group_id?: string;
          user_id?: string;
          joined_at?: string;
        };
      };

      races: {
        Row: {
          id: string;
          f1_round: number;
          season: number;
          name: string;
          circuit: string;
          country: string;
          race_start: string;
          status: "upcoming" | "live" | "completed";
          h2h_matchups: H2HMatchup[];
          created_at: string;
        };
        Insert: {
          id?: string;
          f1_round: number;
          season: number;
          name: string;
          circuit: string;
          country: string;
          race_start: string;
          status?: "upcoming" | "live" | "completed";
          h2h_matchups?: H2HMatchup[];
          created_at?: string;
        };
        Update: {
          id?: string;
          f1_round?: number;
          season?: number;
          name?: string;
          circuit?: string;
          country?: string;
          race_start?: string;
          status?: "upcoming" | "live" | "completed";
          h2h_matchups?: H2HMatchup[];
          created_at?: string;
        };
      };

      race_results: {
        Row: {
          race_id: string;
          p1: string;
          p2: string;
          p3: string;
          fastest_lap: string;
          dnf_drivers: string[];
          h2h_winners: H2HWinner[];
          fetched_at: string;
        };
        Insert: {
          race_id: string;
          p1: string;
          p2: string;
          p3: string;
          fastest_lap: string;
          dnf_drivers?: string[];
          h2h_winners?: H2HWinner[];
          fetched_at?: string;
        };
        Update: {
          race_id?: string;
          p1?: string;
          p2?: string;
          p3?: string;
          fastest_lap?: string;
          dnf_drivers?: string[];
          h2h_winners?: H2HWinner[];
          fetched_at?: string;
        };
      };

      predictions: {
        Row: {
          id: string;
          user_id: string;
          race_id: string;
          podium_p1: string;
          podium_p2: string;
          podium_p3: string;
          fastest_lap: string;
          dnf_picks: string[];
          h2h_picks: H2HPick[];
          submitted_at: string;
          is_locked: boolean;
        };
        Insert: {
          id?: string;
          user_id: string;
          race_id: string;
          podium_p1: string;
          podium_p2: string;
          podium_p3: string;
          fastest_lap: string;
          dnf_picks?: string[];
          h2h_picks?: H2HPick[];
          submitted_at?: string;
          is_locked?: boolean;
        };
        Update: {
          id?: string;
          user_id?: string;
          race_id?: string;
          podium_p1?: string;
          podium_p2?: string;
          podium_p3?: string;
          fastest_lap?: string;
          dnf_picks?: string[];
          h2h_picks?: H2HPick[];
          submitted_at?: string;
          is_locked?: boolean;
        };
      };

      scores: {
        Row: {
          id: string;
          user_id: string;
          race_id: string;
          total_points: number;
          breakdown: ScoreBreakdown;
          is_perfect_race: boolean;
          scored_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          race_id: string;
          total_points?: number;
          breakdown?: ScoreBreakdown;
          is_perfect_race?: boolean;
          scored_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          race_id?: string;
          total_points?: number;
          breakdown?: ScoreBreakdown;
          is_perfect_race?: boolean;
          scored_at?: string;
        };
      };
    };
  };
}

// ─────────────────────────────────────────────
// CONVENIENCE ROW TYPES
// ─────────────────────────────────────────────

export type Profile    = Database["public"]["Tables"]["profiles"]["Row"];
export type Group      = Database["public"]["Tables"]["groups"]["Row"];
export type GroupMember = Database["public"]["Tables"]["group_members"]["Row"];
export type Race       = Database["public"]["Tables"]["races"]["Row"];
export type RaceResult = Database["public"]["Tables"]["race_results"]["Row"];
export type Prediction = Database["public"]["Tables"]["predictions"]["Row"];
export type Score      = Database["public"]["Tables"]["scores"]["Row"];

// ─────────────────────────────────────────────
// CLIENT
// ─────────────────────────────────────────────

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);
