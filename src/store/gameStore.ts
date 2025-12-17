"use client";

import { create } from "zustand";

import {
  applyClickTile,
  applyUndo,
  createInitialGameState,
} from "@/lib/gameRules";
import type { GameEvent, GameState, LevelSpec, TileId } from "@/lib/types";

type Effects = {
  seq: number;
  events: GameEvent[];
};

export type GameStoreState = {
  level: LevelSpec | null;
  game: GameState | null;
  effects: Effects | null;

  loadLevel: (level: LevelSpec) => void;
  restart: () => void;
  clickTile: (tileId: TileId) => void;
  undo: () => void;
  clearEffects: () => void;
};

export const useGameStore = create<GameStoreState>((set, get) => ({
  level: null,
  game: null,
  effects: null,

  loadLevel: (level) => {
    set({
      level,
      game: createInitialGameState(level),
      effects: null,
    });
  },

  restart: () => {
    const level = get().level;
    if (!level) return;
    set({
      game: createInitialGameState(level),
      effects: null,
    });
  },

  clickTile: (tileId) => {
    const game = get().game;
    if (!game) return;
    const { next, events } = applyClickTile(game, tileId);
    if (next === game) return;

    set((s) => ({
      game: next,
      effects:
        events.length > 0 ? { seq: (s.effects?.seq ?? 0) + 1, events } : null,
    }));
  },

  undo: () => {
    const game = get().game;
    if (!game) return;
    const next = applyUndo(game);
    if (next === game) return;
    set({ game: next, effects: null });
  },

  clearEffects: () => {
    set({ effects: null });
  },
}));
