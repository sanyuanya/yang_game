import type {
  GameEvent,
  GameSnapshot,
  GameState,
  KindId,
  LevelSpec,
  Tile,
  TileId,
} from "@/lib/types";
import { nxToWorldX, nyToWorldY } from "@/lib/world";

type Rect = { x: number; y: number; w: number; h: number };

// 渲染与规则共用同一套“z 排序”：
// - layer 是主层级（越大越靠上）
// - 同层用 y/x 做稳定排序，保证“视觉遮挡”和“可点判定”一致
const Z_LAYER_SCALE = 1_000_000;

function toWorldRect(tile: Pick<Tile, "nx" | "ny" | "w" | "h">): Rect {
  return {
    x: nxToWorldX(tile.nx, tile.w),
    y: nyToWorldY(tile.ny, tile.h),
    w: tile.w,
    h: tile.h,
  };
}

function zOf(tile: Pick<Tile, "layer">, rect: Rect): number {
  // y 放大以成为主要 tie-break；x 作为最后 tie-break，避免同 y 时不稳定。
  return (
    tile.layer * Z_LAYER_SCALE + Math.round(rect.y) * 1_000 + Math.round(rect.x)
  );
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const top = Math.max(a.y, b.y);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  // v0.1：用“矩形投影重叠”判遮挡即可；只要有正面积交集就算遮挡。
  return right > left && bottom > top;
}

function buildTilesById(tiles: Tile[]): Record<TileId, Tile> {
  const map: Record<TileId, Tile> = {};
  for (const t of tiles) {
    map[t.id] = t;
  }
  return map;
}

export function createInitialGameState(level: LevelSpec): GameState {
  const tilesById = buildTilesById(level.tiles);
  return {
    levelId: level.id,
    traySize: level.traySize,
    tilesById,
    totalTiles: level.tiles.length,
    removed: new Set<TileId>(),
    tray: [],
    steps: 0,
    status: "playing",
    undoStack: [],
  };
}

export function makeSnapshot(state: GameState): GameSnapshot {
  return {
    removedIds: Array.from(state.removed).sort(),
    tray: [...state.tray],
    steps: state.steps,
    status: state.status,
  };
}

export function isTileBlocked(state: GameState, tileId: TileId): boolean {
  const tile = state.tilesById[tileId];
  if (!tile) return true;
  if (state.removed.has(tileId)) return true;
  const tileRect = toWorldRect(tile);
  const tileZ = zOf(tile, tileRect);

  // v0.1：遮挡规则（可点判定）
  // 若存在未移除的上层牌（z 更大）与当前牌矩形重叠，则当前牌不可点。
  // 这里的 z 与 Pixi 渲染顺序一致，避免出现“视觉上被盖住但仍能点”的错觉。
  for (const other of Object.values(state.tilesById)) {
    if (other.id === tileId) continue;
    if (state.removed.has(other.id)) continue;
    const otherRect = toWorldRect(other);
    const otherZ = zOf(other, otherRect);
    if (otherZ <= tileZ) continue;
    if (rectsOverlap(tileRect, otherRect)) return true;
  }
  return false;
}

export function canClickTile(state: GameState, tileId: TileId): boolean {
  if (state.status !== "playing") return false;
  if (state.tray.length >= state.traySize) return false;
  return !isTileBlocked(state, tileId);
}

export function getClickableTileIds(state: GameState): Set<TileId> {
  const set = new Set<TileId>();
  if (state.status !== "playing") return set;
  if (state.tray.length >= state.traySize) return set;

  for (const id of Object.keys(state.tilesById)) {
    if (!isTileBlocked(state, id)) set.add(id);
  }
  return set;
}

function kindOf(state: GameState, tileId: TileId): KindId {
  return state.tilesById[tileId]?.kind ?? "unknown";
}

function findTripleIndices(
  tray: TileId[],
  state: GameState,
  kind: KindId,
): [number, number, number] | null {
  const idxs: number[] = [];
  for (let i = 0; i < tray.length; i += 1) {
    if (kindOf(state, tray[i]) === kind) idxs.push(i);
    if (idxs.length === 3) break;
  }
  if (idxs.length < 3) return null;
  return [idxs[0], idxs[1], idxs[2]];
}

function countTrayKinds(tray: TileId[], state: GameState): Map<KindId, number> {
  const map = new Map<KindId, number>();
  for (const id of tray) {
    const kind = kindOf(state, id);
    map.set(kind, (map.get(kind) ?? 0) + 1);
  }
  return map;
}

function resolveTriples(
  state: GameState,
  trayAfterPick: TileId[],
): { tray: TileId[]; events: GameEvent[] } {
  // 规则约束：每次入槽后立即检查“凑三”，若同时出现多个 kind 达到 3，按确定顺序依次消除。
  const working = [...trayAfterPick];
  const events: GameEvent[] = [];

  // 可能出现连续消除（例如某种 kind 计数 >= 6），这里用循环保证消到 < 3。
  // v0.1 在“每次点击后立刻消除”的前提下通常不会出现 >=6，但实现保持健壮。
  for (;;) {
    const counts = countTrayKinds(working, state);
    const readyKinds = Array.from(counts.entries())
      .filter(([, n]) => n >= 3)
      .map(([k]) => k)
      .sort();

    if (readyKinds.length === 0) break;

    const kind = readyKinds[0];
    const indices = findTripleIndices(working, state, kind);
    if (!indices) break;

    const tileIds = [
      working[indices[0]],
      working[indices[1]],
      working[indices[2]],
    ] as [TileId, TileId, TileId];

    events.push({
      type: "eliminate",
      kind,
      tileIds,
      indices,
    });

    const removeSet = new Set(tileIds);
    const nextWorking = working.filter((id) => !removeSet.has(id));
    working.length = 0;
    working.push(...nextWorking);
  }

  return { tray: working, events };
}

export function applyClickTile(
  state: GameState,
  tileId: TileId,
): { next: GameState; events: GameEvent[] } {
  if (!canClickTile(state, tileId)) return { next: state, events: [] };

  const snapshot = makeSnapshot(state);
  const nextUndoStack = [...state.undoStack, snapshot];

  const nextRemoved = new Set(state.removed);
  nextRemoved.add(tileId);

  const toIndex = state.tray.length;
  const trayAfterPick = [...state.tray, tileId];

  const { tray: trayAfterEliminate, events: eliminateEvents } = resolveTriples(
    state,
    trayAfterPick,
  );

  const nextSteps = state.steps + 1;

  // 胜负判定：牌堆清空且槽位为空 => 胜利；入槽后槽位满且未能消除 => 失败。
  let nextStatus: GameState["status"] = "playing";
  const removedCount = nextRemoved.size;
  if (removedCount === state.totalTiles && trayAfterEliminate.length === 0) {
    nextStatus = "win";
  } else if (trayAfterEliminate.length >= state.traySize) {
    nextStatus = "lose";
  }

  const next: GameState = {
    ...state,
    removed: nextRemoved,
    tray: trayAfterEliminate,
    steps: nextSteps,
    status: nextStatus,
    undoStack: nextUndoStack,
  };

  const events: GameEvent[] = [
    { type: "moveToTray", tileId, toIndex },
    ...eliminateEvents,
  ];
  return { next, events };
}

export function applyUndo(state: GameState): GameState {
  if (state.undoStack.length === 0) return state;

  const snapshot = state.undoStack[state.undoStack.length - 1];
  const nextUndoStack = state.undoStack.slice(0, -1);

  return {
    ...state,
    removed: new Set(snapshot.removedIds),
    tray: [...snapshot.tray],
    steps: snapshot.steps,
    status: snapshot.status,
    undoStack: nextUndoStack,
  };
}
