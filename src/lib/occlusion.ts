import type { Tile, TileId } from "@/lib/types";
import { clamp, nxToWorldX, nyToWorldY, WORLD_H, WORLD_W } from "@/lib/world";

export type WorldRect = { x: number; y: number; w: number; h: number };

export type LayoutBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

export type OcclusionCache = {
  bounds: LayoutBounds;
  rectById: Map<TileId, WorldRect>;
  blockedByCount: Map<TileId, number>;
  covers: Map<TileId, TileId[]>;
};

const Z_LAYER_SCALE = 1_000_000;

// z 与渲染一致：先按 layer（越大越靠上），同 layer 再按 y/x 做稳定排序，避免“同层少量重叠时判定不一致/点击穿透”。
export function zForTile(tile: Pick<Tile, "layer">, rect: WorldRect): number {
  return (
    tile.layer * Z_LAYER_SCALE + Math.round(rect.y) * 1_000 + Math.round(rect.x)
  );
}

function rectsOverlap(a: WorldRect, b: WorldRect): boolean {
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const top = Math.max(a.y, b.y);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  return right > left && bottom > top;
}

export function rectIntersectionArea(a: WorldRect, b: WorldRect): number {
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const top = Math.max(a.y, b.y);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  const w = Math.max(0, right - left);
  const h = Math.max(0, bottom - top);
  return w * h;
}

function computeBoundsFromRects(rects: WorldRect[]): LayoutBounds {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return { minX: 0, minY: 0, maxX: WORLD_W, maxY: WORLD_H };
  }

  return {
    minX: clamp(minX, 0, WORLD_W),
    minY: clamp(minY, 0, WORLD_H),
    maxX: clamp(maxX, 0, WORLD_W),
    maxY: clamp(maxY, 0, WORLD_H),
  };
}

export function buildOcclusionCache(tiles: Tile[]): OcclusionCache {
  const entries = tiles.map((t) => {
    const rect: WorldRect = {
      x: nxToWorldX(t.nx, t.w),
      y: nyToWorldY(t.ny, t.h),
      w: t.w,
      h: t.h,
    };
    return { id: t.id, rect, z: zForTile(t, rect) };
  });

  // z 从高到低：高 z 的牌会遮挡低 z 的牌（与渲染一致）。
  entries.sort((a, b) => b.z - a.z);

  const rectById = new Map<TileId, WorldRect>();
  const blockedByCount = new Map<TileId, number>();
  const covers = new Map<TileId, TileId[]>();

  for (const e of entries) {
    rectById.set(e.id, e.rect);
    blockedByCount.set(e.id, 0);
  }

  for (let i = 0; i < entries.length; i += 1) {
    const top = entries[i];
    if (!top) continue;
    for (let j = i + 1; j < entries.length; j += 1) {
      const below = entries[j];
      if (!below) continue;
      if (!rectsOverlap(top.rect, below.rect)) continue;

      const list = covers.get(top.id) ?? [];
      if (list.length === 0) covers.set(top.id, list);
      list.push(below.id);

      blockedByCount.set(below.id, (blockedByCount.get(below.id) ?? 0) + 1);
    }
  }

  return {
    bounds: computeBoundsFromRects(entries.map((e) => e.rect)),
    rectById,
    blockedByCount,
    covers,
  };
}

export function applyOcclusionDelta(params: {
  cache: OcclusionCache;
  removedNow: TileId[];
  restoredNow: TileId[];
  removedSet: ReadonlySet<TileId>;
}): void {
  const { cache, removedNow, restoredNow, removedSet } = params;

  for (const id of removedNow) {
    const list = cache.covers.get(id);
    if (!list) continue;
    for (const belowId of list) {
      if (removedSet.has(belowId)) continue;
      const prev = cache.blockedByCount.get(belowId) ?? 0;
      cache.blockedByCount.set(belowId, Math.max(0, prev - 1));
    }
  }

  for (const id of restoredNow) {
    const list = cache.covers.get(id);
    if (!list) continue;
    for (const belowId of list) {
      if (removedSet.has(belowId)) continue;
      const prev = cache.blockedByCount.get(belowId) ?? 0;
      cache.blockedByCount.set(belowId, prev + 1);
    }
  }
}

export function buildOcclusionCacheForGame(params: {
  tilesById: Record<TileId, Tile>;
  removedSet: ReadonlySet<TileId>;
}): OcclusionCache {
  const { tilesById, removedSet } = params;
  const cache = buildOcclusionCache(Object.values(tilesById));
  if (removedSet.size > 0) {
    applyOcclusionDelta({
      cache,
      removedNow: [...removedSet],
      restoredNow: [],
      removedSet,
    });
  }
  return cache;
}

export function pickTopmostTileAtWorldPoint(params: {
  cache: OcclusionCache;
  tilesById: Record<TileId, Tile>;
  removedSet: ReadonlySet<TileId>;
  worldX: number;
  worldY: number;
}): TileId | null {
  const { cache, tilesById, removedSet, worldX, worldY } = params;

  let bestId: TileId | null = null;
  let bestZ = Number.NEGATIVE_INFINITY;

  for (const [id, rect] of cache.rectById) {
    if (removedSet.has(id)) continue;
    if (worldX < rect.x || worldX > rect.x + rect.w) continue;
    if (worldY < rect.y || worldY > rect.y + rect.h) continue;

    const tile = tilesById[id];
    if (!tile) continue;
    const z = zForTile(tile, rect);
    if (z > bestZ) {
      bestZ = z;
      bestId = id;
    }
  }

  return bestId;
}
