import { allLevelBlueprints, levelIds } from "@/data/levels";
import { generateLevelSpec } from "@/lib/levelLayout";
import type { KindId, LevelBlueprint, LevelSpec, TileId } from "@/lib/types";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function countByKind(tiles: Array<{ kind: KindId }>): Map<KindId, number> {
  const map = new Map<KindId, number>();
  for (const tile of tiles) {
    map.set(tile.kind, (map.get(tile.kind) ?? 0) + 1);
  }
  return map;
}

export function validateLevelBlueprint(level: LevelBlueprint): void {
  assert(level.id.length > 0, "关卡 id 不能为空");
  assert(
    Number.isInteger(level.traySize) && level.traySize > 0,
    "traySize 必须为正整数",
  );
  assert(level.kinds.length > 0, "kinds 不能为空");
  assert(level.tiles.length > 0, "tiles 不能为空");

  const kindSet = new Set(level.kinds);
  assert(
    kindSet.size === level.kinds.length,
    `关卡 ${level.id} 的 kinds 存在重复`,
  );

  const tileIdSet = new Set<TileId>();
  for (const t of level.tiles) {
    assert(t.id.length > 0, `关卡 ${level.id} 存在空 tileId`);
    assert(!tileIdSet.has(t.id), `关卡 ${level.id} 的 tileId 重复：${t.id}`);
    tileIdSet.add(t.id);

    assert(
      kindSet.has(t.kind),
      `关卡 ${level.id} 的 tile.kind 未出现在 kinds 中：${t.kind}`,
    );
  }

  // 关卡合法性硬约束：每种 kind 的数量必须是 3 的倍数。
  const kindCounts = countByKind(level.tiles);
  for (const kind of level.kinds) {
    const n = kindCounts.get(kind) ?? 0;
    assert(n > 0, `关卡 ${level.id} 的 kind 未被使用：${kind}`);
    assert(
      n % 3 === 0,
      `关卡 ${level.id} 的 kind 数量不是 3 的倍数：${kind}=${n}`,
    );
  }
}

export function validateLevelSpec(level: LevelSpec): void {
  assert(level.id.length > 0, "关卡 id 不能为空");
  assert(
    Number.isInteger(level.traySize) && level.traySize > 0,
    "traySize 必须为正整数",
  );
  assert(level.kinds.length > 0, "kinds 不能为空");
  assert(level.tiles.length > 0, "tiles 不能为空");

  const kindSet = new Set(level.kinds);
  assert(
    kindSet.size === level.kinds.length,
    `关卡 ${level.id} 的 kinds 存在重复`,
  );

  const tileIdSet = new Set<TileId>();
  for (const t of level.tiles) {
    assert(t.id.length > 0, `关卡 ${level.id} 存在空 tileId`);
    assert(!tileIdSet.has(t.id), `关卡 ${level.id} 的 tileId 重复：${t.id}`);
    tileIdSet.add(t.id);

    assert(
      kindSet.has(t.kind),
      `关卡 ${level.id} 的 tile.kind 未出现在 kinds 中：${t.kind}`,
    );
    assert(
      Number.isFinite(t.nx) && Number.isFinite(t.ny),
      `关卡 ${level.id} 的 tile 归一化坐标非法：${t.id}`,
    );
    assert(t.nx >= 0 && t.nx <= 1, `关卡 ${level.id} 的 nx 超出范围：${t.id}`);
    assert(t.ny >= 0 && t.ny <= 1, `关卡 ${level.id} 的 ny 超出范围：${t.id}`);
    assert(t.w > 0 && t.h > 0, `关卡 ${level.id} 的 tile 尺寸非法：${t.id}`);
    assert(
      Number.isInteger(t.layer) && t.layer >= 0,
      `关卡 ${level.id} 的 layer 非法：${t.id}`,
    );
  }

  const kindCounts = countByKind(level.tiles);
  for (const kind of level.kinds) {
    const n = kindCounts.get(kind) ?? 0;
    assert(n > 0, `关卡 ${level.id} 的 kind 未被使用：${kind}`);
    assert(
      n % 3 === 0,
      `关卡 ${level.id} 的 kind 数量不是 3 的倍数：${kind}=${n}`,
    );
  }
}

let validatedLevels: LevelSpec[] | null = null;
let cachedById: Record<string, LevelSpec> | null = null;

export function getAllLevels(): LevelSpec[] {
  if (validatedLevels) return validatedLevels;
  const levels: LevelSpec[] = [];
  for (const blueprint of allLevelBlueprints) {
    validateLevelBlueprint(blueprint);
    const level = generateLevelSpec(blueprint);
    validateLevelSpec(level);
    levels.push(level);
  }
  validatedLevels = levels;
  cachedById = Object.fromEntries(levels.map((l) => [l.id, l]));
  return validatedLevels;
}

export function getLevelIds(): string[] {
  getAllLevels();
  return levelIds;
}

export function getLevelById(id: string): LevelSpec | null {
  getAllLevels();
  return cachedById?.[id] ?? null;
}

export function getNextLevelId(currentId: string): string | null {
  const ids = getLevelIds();
  const idx = ids.indexOf(currentId);
  if (idx < 0) return null;
  return ids[idx + 1] ?? null;
}
