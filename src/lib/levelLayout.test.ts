import { describe, expect, it } from "vitest";

import { createInitialGameState, getClickableTileIds } from "@/lib/gameRules";
import { CLICKABLE_TARGET_PC } from "@/lib/layoutTuning";
import { generateLevelSpec } from "@/lib/levelLayout";
import type { KindId, LevelBlueprint, TileBlueprint } from "@/lib/types";

function makeTiles(kinds: KindId[], each: number): TileBlueprint[] {
  const tiles: TileBlueprint[] = [];
  for (const kind of kinds) {
    for (let i = 0; i < each; i += 1) {
      tiles.push({ id: `${kind}-${i}`, kind });
    }
  }
  return tiles;
}

describe("levelLayout（模板布局 + 遮挡策略）", () => {
  it("同一关卡 seed 下生成结果可复现", () => {
    const blueprint: LevelBlueprint = {
      id: "t-early",
      traySize: 7,
      kinds: ["a", "b", "c", "d", "e", "f"],
      tiles: makeTiles(["a", "b", "c", "d", "e", "f"], 12),
      meta: { theme: "default", seed: 424242, phase: "early" },
    };

    const a = generateLevelSpec(blueprint);
    const b = generateLevelSpec(blueprint);
    expect(a).toEqual(b);
  });

  it("开局可点牌数量：至少满足 CLICKABLE_TARGET_PC", () => {
    const early: LevelBlueprint = {
      id: "t-early",
      traySize: 7,
      kinds: ["a", "b", "c", "d", "e", "f"],
      tiles: makeTiles(["a", "b", "c", "d", "e", "f"], 12),
      meta: { theme: "default", seed: 1, phase: "early" },
    };
    const mid: LevelBlueprint = {
      id: "t-mid",
      traySize: 7,
      kinds: ["a", "b", "c", "d", "e", "f", "g", "h", "i"],
      tiles: makeTiles(["a", "b", "c", "d", "e", "f", "g", "h", "i"], 9),
      meta: { theme: "default", seed: 2, phase: "mid" },
    };
    const late: LevelBlueprint = {
      id: "t-late",
      traySize: 7,
      kinds: ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"],
      tiles: makeTiles(
        ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"],
        6,
      ),
      meta: { theme: "default", seed: 3, phase: "late" },
    };

    const e = getClickableTileIds(
      createInitialGameState(generateLevelSpec(early)),
    ).size;
    const m = getClickableTileIds(
      createInitialGameState(generateLevelSpec(mid)),
    ).size;
    const l = getClickableTileIds(
      createInitialGameState(generateLevelSpec(late)),
    ).size;

    expect(e).toBeGreaterThanOrEqual(CLICKABLE_TARGET_PC);
    expect(m).toBeGreaterThanOrEqual(CLICKABLE_TARGET_PC);
    expect(l).toBeGreaterThanOrEqual(CLICKABLE_TARGET_PC);
  });
});
