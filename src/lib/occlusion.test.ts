import { describe, expect, it } from "vitest";

import {
  buildOcclusionCache,
  buildOcclusionCacheForGame,
  pickTopmostTileAtWorldPoint,
} from "./occlusion";
import type { Tile, TileId } from "./types";

function makeTile(partial: Partial<Tile> & Pick<Tile, "id" | "kind">): Tile {
  return {
    id: partial.id,
    kind: partial.kind,
    layer: partial.layer ?? 0,
    nx: partial.nx ?? 0,
    ny: partial.ny ?? 0,
    w: partial.w ?? 100,
    h: partial.h ?? 100,
  };
}

describe("occlusion（渲染层遮挡缓存）", () => {
  it("构建缓存：已移除的遮挡源不应继续让下层牌不可点", () => {
    const tiles: Tile[] = [
      makeTile({ id: "a", kind: "A", layer: 0, nx: 0, ny: 0 }),
      makeTile({ id: "b", kind: "B", layer: 1, nx: 0.02, ny: 0.02 }),
    ];
    const tilesById = Object.fromEntries(tiles.map((t) => [t.id, t])) as Record<
      TileId,
      Tile
    >;

    // b 叠在 a 上；但 b 已移除 => a 应恢复为不被遮挡。
    const removed = new Set<TileId>(["b"]);
    const cache = buildOcclusionCacheForGame({
      tilesById,
      removedSet: removed,
    });

    expect(cache.blockedByCount.get("a")).toBe(0);
  });

  it("命中：重叠时应选取 z 更高的牌（同层按 y/x 排序）", () => {
    const tiles: Tile[] = [
      makeTile({ id: "a", kind: "A", layer: 0, nx: 0, ny: 0 }),
      makeTile({ id: "b", kind: "B", layer: 0, nx: 0.04, ny: 0.04 }),
    ];
    const tilesById = Object.fromEntries(tiles.map((t) => [t.id, t])) as Record<
      TileId,
      Tile
    >;

    const cache = buildOcclusionCache(tiles);
    const hit = pickTopmostTileAtWorldPoint({
      cache,
      tilesById,
      removedSet: new Set(),
      worldX: 60,
      worldY: 50,
    });

    expect(hit).toBe("b");
  });
});
