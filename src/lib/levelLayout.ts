import { createInitialGameState, getClickableTileIds } from "@/lib/gameRules";
import { type LayoutTuning, mergeTuning } from "@/lib/layoutTuning";
import type { LevelBlueprint, LevelPhase, LevelSpec, Tile } from "@/lib/types";
import {
  clamp,
  DEFAULT_TILE_H,
  DEFAULT_TILE_W,
  WORLD_H,
  WORLD_W,
} from "@/lib/world";

export type LayoutTemplateId = "butterfly";

type Vec2 = { x: number; y: number };

type LayoutBounds = { minX: number; minY: number; maxX: number; maxY: number };

// =========================
// 关键常量（布局/重叠/抖动）
// =========================

// 牌的逻辑尺寸（WORLD 像素）。渲染会再按相机 scale 放大/缩小。
const TILE_SIZE = { w: DEFAULT_TILE_W, h: DEFAULT_TILE_H } as const;

// “部分重叠”硬约束：同层相邻牌的偏移约等于 tileSize * (1 - overlapRatio)
// overlapRatio ∈ [0.05, 0.25]  =>  偏移 ∈ [0.75, 0.95] * tileSize
const MIN_OVERLAP_RATIO = 0.05;
const MAX_OVERLAP_RATIO = 0.22;

// 同层“最小间距”（中心点距离），用于避免几乎完全重叠（但允许部分重叠）
const MIN_CENTER_DIST_FACTOR = 0.75;

// =========================
// 工具函数（确定性随机）
// =========================

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hashToSeed(text: string): number {
  // FNV-1a（32-bit）：稳定、够用。
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(rng: () => number, arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i >= 1; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// =========================
// Phase 与目标可点数区间
// =========================

function maxLayersForPhase(phase: LevelPhase): number {
  if (phase === "early") return 2;
  if (phase === "mid") return 3;
  return 5;
}

function derivePhase(blueprint: LevelBlueprint): LevelPhase {
  const p = blueprint.meta?.phase;
  if (p) return p;
  // 兜底：按牌数粗分，避免未来新增关卡忘了标 phase。
  const n = blueprint.tiles.length;
  if (n <= 21) return "early";
  if (n <= 30) return "mid";
  return "late";
}

function pickDiagonal(rng: () => number): Vec2 {
  const dirs: Vec2[] = [
    { x: 1, y: 1 },
    { x: -1, y: 1 },
    { x: 1, y: -1 },
    { x: -1, y: -1 },
  ];
  const idx = Math.floor(rng() * dirs.length);
  return dirs[Math.max(0, Math.min(dirs.length - 1, idx))] ?? { x: 1, y: 1 };
}

// nx/ny 定义为：0~1 映射到 “可用范围”[0, WORLD - tileSize]，保证牌永远不会越界。
function worldToNx(x: number, tileW: number): number {
  const range = Math.max(1, WORLD_W - tileW);
  return clamp(x / range, 0, 1);
}

function worldToNy(y: number, tileH: number): number {
  const range = Math.max(1, WORLD_H - tileH);
  return clamp(y / range, 0, 1);
}

// =========================
// 布局：蝴蝶形（中心 + 左右两翼 + 上方点缀）
// =========================

function computeSpacing(
  rng: () => number,
  density: number,
  tuning: LayoutTuning,
): {
  stepX: number;
  stepY: number;
  overlapX: number;
  overlapY: number;
  jitterPx: number;
  minCenterDist: number;
} {
  // density 越大 => 越集中、重叠越多（可点通常更少）。
  const baseOverlap = lerp(
    MIN_OVERLAP_RATIO,
    MAX_OVERLAP_RATIO,
    clamp(density, 0, 1),
  );
  const overlapX = clamp(
    baseOverlap + (rng() - 0.5) * 0.06,
    MIN_OVERLAP_RATIO,
    MAX_OVERLAP_RATIO,
  );
  const overlapY = clamp(
    baseOverlap + (rng() - 0.5) * 0.06,
    MIN_OVERLAP_RATIO,
    MAX_OVERLAP_RATIO,
  );

  const stepX = TILE_SIZE.w * (1 - overlapX);
  const stepY = TILE_SIZE.h * (1 - overlapY);

  // 抖动：越分散（density 小）可允许更大扰动；但要 clamp，避免把网格打散过头。
  const jitterPx = clamp(
    tuning.JITTER * lerp(1.05, 0.85, clamp(density, 0, 1)),
    0,
    40,
  );
  const minCenterDist = Math.max(
    6,
    Math.min(stepX, stepY) * MIN_CENTER_DIST_FACTOR,
  );

  return { stepX, stepY, overlapX, overlapY, jitterPx, minCenterDist };
}

function dist2(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function isFarEnough(p: Vec2, placed: Vec2[], minDist: number): boolean {
  const d2 = minDist * minDist;
  for (const q of placed) {
    if (dist2(p, q) < d2) return false;
  }
  return true;
}

function buildEllipseCandidates(params: {
  center: Vec2;
  rx: number;
  ry: number;
  stepX: number;
  stepY: number;
}): Vec2[] {
  const { center, rx, ry, stepX, stepY } = params;
  const out: Vec2[] = [];
  if (rx <= 0 || ry <= 0) return out;

  const minX = center.x - rx;
  const maxX = center.x + rx;
  const minY = center.y - ry;
  const maxY = center.y + ry;

  // 交错行（类似蜂窝）：更“铺开”，且能在保持间距的同时容纳更多点。
  let row = 0;
  for (let y = minY; y <= maxY; y += stepY) {
    const rowOffsetX = (row % 2) * (stepX * 0.5);
    row += 1;
    for (let x = minX; x <= maxX; x += stepX) {
      const cx = x + rowOffsetX;
      const dx = (cx - center.x) / rx;
      const dy = (y - center.y) / ry;
      if (dx * dx + dy * dy <= 1.0) out.push({ x: cx, y });
    }
  }
  return out;
}

function randomInEllipse(
  rng: () => number,
  center: Vec2,
  rx: number,
  ry: number,
): Vec2 {
  // 极坐标：sqrt(r) 保证面积均匀
  const ang = rng() * Math.PI * 2;
  const r = Math.sqrt(clamp(rng(), 0, 1));
  return {
    x: center.x + Math.cos(ang) * rx * r,
    y: center.y + Math.sin(ang) * ry * r,
  };
}

function takePoints(params: {
  rng: () => number;
  candidates: Vec2[];
  count: number;
  jitterPx: number;
  minCenterDist: number;
  placed: Vec2[];
  fallbackCenter: Vec2;
  fallbackRx: number;
  fallbackRy: number;
}): Vec2[] {
  const {
    rng,
    candidates,
    count,
    jitterPx,
    minCenterDist,
    placed,
    fallbackCenter,
    fallbackRx,
    fallbackRy,
  } = params;
  const out: Vec2[] = [];
  const ordered = shuffle(rng, candidates);

  for (const base of ordered) {
    if (out.length >= count) break;
    const p: Vec2 = {
      x: base.x + (rng() - 0.5) * 2 * jitterPx,
      y: base.y + (rng() - 0.5) * 2 * jitterPx,
    };
    if (!isFarEnough(p, placed, minCenterDist)) continue;
    if (!isFarEnough(p, out, minCenterDist)) continue;
    out.push(p);
  }

  // 兜底 1：在椭圆内随机采样补齐（仍保留最小间距，但放宽一点点）
  const relaxed = minCenterDist * 0.82;
  for (let i = 0; i < 2000 && out.length < count; i += 1) {
    const base = randomInEllipse(rng, fallbackCenter, fallbackRx, fallbackRy);
    const p: Vec2 = {
      x: base.x + (rng() - 0.5) * 2 * jitterPx,
      y: base.y + (rng() - 0.5) * 2 * jitterPx,
    };
    if (!isFarEnough(p, placed, relaxed)) continue;
    if (!isFarEnough(p, out, relaxed)) continue;
    out.push(p);
  }

  // 兜底 2：仍不足时，直接塞点（保证数量，避免关卡无法加载）
  while (out.length < count) {
    const base =
      ordered[out.length % Math.max(1, ordered.length)] ?? fallbackCenter;
    out.push({
      x: base.x + (rng() - 0.5) * 2 * jitterPx,
      y: base.y + (rng() - 0.5) * 2 * jitterPx,
    });
  }

  return out;
}

function allocateLayerCounts(totalTiles: number, maxLayers: number): number[] {
  // 下层多、上层少：既能形成遮挡，又能让首屏“铺开”。
  const decay = 0.86;
  const weights = Array.from({ length: maxLayers }, (_, i) => decay ** i);
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (w / Math.max(1e-9, sum)) * totalTiles);

  const counts = raw.map((v) => Math.floor(v));
  let rest = totalTiles - counts.reduce((a, b) => a + b, 0);

  // 把剩余分配给更下层（从 0 开始），让底层更“铺”。
  let idx = 0;
  while (rest > 0) {
    counts[idx % maxLayers] += 1;
    rest -= 1;
    idx += 1;
  }

  // 保底：每层至少 1（避免出现“层数=5但顶层为0”的尴尬）
  for (let i = 0; i < counts.length; i += 1) {
    if (counts[i] > 0) continue;
    counts[i] = 1;
    // 从最底层扣 1（它通常最多）
    const j = counts[0] > 1 ? 0 : Math.max(0, i - 1);
    counts[j] = Math.max(1, counts[j] - 1);
  }

  // 纠正总数（极端小牌数时可能被保底调整打乱）
  const fixedSum = counts.reduce((a, b) => a + b, 0);
  if (fixedSum !== totalTiles) {
    counts[0] = Math.max(1, counts[0] + (totalTiles - fixedSum));
  }
  return counts;
}

function allocateZones(
  total: number,
  layerT: number,
): {
  center: number;
  left: number;
  right: number;
  top: number;
} {
  // 越靠上层：越偏中心、两翼更少（形成大轮廓 + 层级感）。
  const wingWeight = lerp(0.32, 0.24, layerT);
  const topWeight = lerp(0.08, 0.04, layerT);

  let left = Math.round(total * wingWeight);
  let right = Math.round(total * wingWeight);
  let top = Math.round(total * topWeight);
  let center = total - left - right - top;

  const minWing = total >= 10 ? (layerT < 0.34 ? 2 : 1) : total >= 6 ? 1 : 0;
  if (left < minWing) {
    center -= minWing - left;
    left = minWing;
  }
  if (right < minWing) {
    center -= minWing - right;
    right = minWing;
  }

  const minTop = total >= 18 && layerT < 0.55 ? 2 : total >= 12 ? 1 : 0;
  if (top < minTop) {
    center -= minTop - top;
    top = minTop;
  }

  // 若 center 被挤成负数，优先从 top/wing 回收。
  while (center < 0 && top > minTop) {
    top -= 1;
    center += 1;
  }
  while (center < 0 && left > minWing && right > minWing) {
    left -= 1;
    right -= 1;
    center += 2;
  }

  center = Math.max(0, center);

  // 最后再修正总和
  const sum = center + left + right + top;
  if (sum !== total) center = Math.max(0, center + (total - sum));

  return { center, left, right, top };
}

function computeBoundsFromCenters(centers: Vec2[]): LayoutBounds {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const p of centers) {
    minX = Math.min(minX, p.x - TILE_SIZE.w / 2);
    minY = Math.min(minY, p.y - TILE_SIZE.h / 2);
    maxX = Math.max(maxX, p.x + TILE_SIZE.w / 2);
    maxY = Math.max(maxY, p.y + TILE_SIZE.h / 2);
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return { minX: 0, minY: 0, maxX: WORLD_W, maxY: WORLD_H };
  }
  return { minX, minY, maxX, maxY };
}

function shiftIntoWorld(
  centers: Array<{ layer: number; p: Vec2 }>,
): Array<{ layer: number; p: Vec2 }> {
  const margin = 18;

  // 先做一次“整体缩放”以适配 WORLD 容器，避免大量点落到 WORLD 外导致 clamp 挤在边缘，
  // 从而产生非预期的重叠/遮挡（会显著降低开局可点牌数量，也会让外形不饱满）。
  const onlyPoints = centers.map((c) => c.p);
  const b0 = computeBoundsFromCenters(onlyPoints);
  const worldW0 = Math.max(1, b0.maxX - b0.minX);
  const worldH0 = Math.max(1, b0.maxY - b0.minY);

  const availW = Math.max(1, WORLD_W - margin * 2);
  const availH = Math.max(1, WORLD_H - margin * 2);
  const fit = Math.min(1, availW / worldW0, availH / worldH0);

  const cx0 = (b0.minX + b0.maxX) / 2;
  const cy0 = (b0.minY + b0.maxY) / 2;

  const scaled =
    fit < 0.999
      ? centers.map((c) => ({
          layer: c.layer,
          p: {
            x: (c.p.x - cx0) * fit + cx0,
            y: (c.p.y - cy0) * fit + cy0,
          },
        }))
      : centers;

  const onlyScaled = scaled.map((c) => c.p);
  const b = computeBoundsFromCenters(onlyScaled);

  let shiftX = WORLD_W / 2 - (b.minX + b.maxX) / 2;
  let shiftY = WORLD_H / 2 - (b.minY + b.maxY) / 2;
  const after = (sx: number, sy: number): LayoutBounds => {
    const moved = onlyScaled.map((p) => ({ x: p.x + sx, y: p.y + sy }));
    return computeBoundsFromCenters(moved);
  };

  // 尽量保持居中，但保证不越界（WORLD 只是逻辑坐标容器，真正填满靠相机 fitScale）。
  let moved = after(shiftX, shiftY);
  if (moved.minX < margin) shiftX += margin - moved.minX;
  moved = after(shiftX, shiftY);
  if (moved.maxX > WORLD_W - margin) shiftX -= moved.maxX - (WORLD_W - margin);

  moved = after(shiftX, shiftY);
  if (moved.minY < margin) shiftY += margin - moved.minY;
  moved = after(shiftX, shiftY);
  if (moved.maxY > WORLD_H - margin) shiftY -= moved.maxY - (WORLD_H - margin);

  return scaled.map((c) => ({
    layer: c.layer,
    p: { x: c.p.x + shiftX, y: c.p.y + shiftY },
  }));
}

function generateButterflyLayer(params: {
  rng: () => number;
  count: number;
  layer: number;
  maxLayers: number;
  density: number;
  spacing: ReturnType<typeof computeSpacing>;
  diagonal: Vec2;
  tuning: LayoutTuning;
}): Vec2[] {
  const { rng, count, layer, maxLayers, density, spacing, diagonal, tuning } =
    params;
  if (count <= 0) return [];

  const layerT = maxLayers <= 1 ? 0 : layer / (maxLayers - 1);
  const layerShrink = lerp(1.0, 0.72, layerT);
  const spreadBase = lerp(1.14, 0.94, density);
  const spreadX = tuning.SPREAD_X * spreadBase;
  const spreadY = tuning.SPREAD_Y * spreadBase;

  // r：控制这一层的“外形半径”。sqrt(count) 保证 tile 数增多时轮廓平滑扩张。
  const r = Math.max(1.25, Math.sqrt(count) * 0.55);

  const rxCenter = spacing.stepX * (1.25 + r * 0.58) * spreadX * layerShrink;
  const ryCenter = spacing.stepY * (1.1 + r * 0.6) * spreadY * layerShrink;

  let rxWing = spacing.stepX * (1.2 + r * 0.55) * spreadX * layerShrink;
  const ryWing = spacing.stepY * (1.0 + r * 0.5) * spreadY * layerShrink;
  // 约束：左右翼至少 3 列“可见卡带”（简单用半径保证列数）。
  rxWing = Math.max(rxWing, spacing.stepX * 1.65);

  const wingOffsetX = rxCenter + rxWing * 0.86 + spacing.stepX * 0.8;
  const wingOffsetY = -spacing.stepY * 0.22 * spreadY;

  const rxTop = spacing.stepX * (0.9 + r * 0.26) * spreadX * layerShrink;
  const ryTop = spacing.stepY * (0.85 + r * 0.24) * spreadY * layerShrink;
  const topOffsetY = ryCenter + ryTop + spacing.stepY * 0.9;

  const zoneCount = allocateZones(count, layerT);

  const placed: Vec2[] = [];

  // 中心
  const centerCandidates = buildEllipseCandidates({
    center: { x: 0, y: 0 },
    rx: rxCenter,
    ry: ryCenter,
    stepX: spacing.stepX,
    stepY: spacing.stepY,
  });
  placed.push(
    ...takePoints({
      rng,
      candidates: centerCandidates,
      count: zoneCount.center,
      jitterPx: spacing.jitterPx,
      minCenterDist: spacing.minCenterDist,
      placed,
      fallbackCenter: { x: 0, y: 0 },
      fallbackRx: rxCenter,
      fallbackRy: ryCenter,
    }),
  );

  // 左翼
  const leftCenter = { x: -wingOffsetX, y: wingOffsetY };
  const leftCandidates = buildEllipseCandidates({
    center: leftCenter,
    rx: rxWing,
    ry: ryWing,
    stepX: spacing.stepX,
    stepY: spacing.stepY,
  });
  placed.push(
    ...takePoints({
      rng,
      candidates: leftCandidates,
      count: zoneCount.left,
      jitterPx: spacing.jitterPx,
      minCenterDist: spacing.minCenterDist,
      placed,
      fallbackCenter: leftCenter,
      fallbackRx: rxWing,
      fallbackRy: ryWing,
    }),
  );

  // 右翼（镜像）
  const rightCenter = { x: wingOffsetX, y: wingOffsetY };
  const rightCandidates = buildEllipseCandidates({
    center: rightCenter,
    rx: rxWing,
    ry: ryWing,
    stepX: spacing.stepX,
    stepY: spacing.stepY,
  });
  placed.push(
    ...takePoints({
      rng,
      candidates: rightCandidates,
      count: zoneCount.right,
      jitterPx: spacing.jitterPx,
      minCenterDist: spacing.minCenterDist,
      placed,
      fallbackCenter: rightCenter,
      fallbackRx: rxWing,
      fallbackRy: ryWing,
    }),
  );

  // 上方点缀
  const topCenter = { x: 0, y: -topOffsetY };
  const topCandidates = buildEllipseCandidates({
    center: topCenter,
    rx: rxTop,
    ry: ryTop,
    stepX: spacing.stepX,
    stepY: spacing.stepY,
  });
  placed.push(
    ...takePoints({
      rng,
      candidates: topCandidates,
      count: zoneCount.top,
      jitterPx: spacing.jitterPx,
      minCenterDist: spacing.minCenterDist,
      placed,
      fallbackCenter: topCenter,
      fallbackRx: rxTop,
      fallbackRy: ryTop,
    }),
  );

  // 层间对角线偏移：让上层相对下层“露出 10%~35% 的边缘”更稳定。
  const layerShiftX = diagonal.x * spacing.stepX * tuning.LAYER_OFFSET;
  const layerShiftY = diagonal.y * spacing.stepY * tuning.LAYER_OFFSET * 0.85;
  const ox = layer * layerShiftX;
  const oy = layer * layerShiftY;
  return placed.map((p) => ({ x: p.x + ox, y: p.y + oy }));
}

function generateTiles(params: {
  blueprint: LevelBlueprint;
  rng: () => number;
  density: number;
  maxLayers: number;
  tuning: LayoutTuning;
}): Tile[] {
  const { blueprint, rng, density, maxLayers, tuning } = params;
  const tiles = shuffle(rng, blueprint.tiles);

  const layerCounts = allocateLayerCounts(tiles.length, maxLayers);
  const spacing = computeSpacing(rng, density, tuning);
  const diagonal = pickDiagonal(rng);

  const layered: Array<{ layer: number; p: Vec2 }> = [];
  for (let layer = 0; layer < maxLayers; layer += 1) {
    const count = layerCounts[layer] ?? 0;
    const layerPoints = generateButterflyLayer({
      rng,
      count,
      layer,
      maxLayers,
      density,
      spacing,
      diagonal,
      tuning,
    });
    for (const p of layerPoints) layered.push({ layer, p });
  }

  // 防御：理论上 layered 数量应与 tiles.length 相等；若不相等，则按需要裁剪/补齐。
  if (layered.length > tiles.length) layered.length = tiles.length;
  while (layered.length < tiles.length) {
    layered.push({ layer: maxLayers - 1, p: { x: 0, y: 0 } });
  }

  const shifted = shiftIntoWorld(layered);
  const out: Tile[] = [];
  for (let i = 0; i < tiles.length; i += 1) {
    const src = tiles[i];
    const dst = shifted[i];
    if (!src || !dst) continue;

    const x = clamp(dst.p.x - TILE_SIZE.w / 2, 0, WORLD_W - TILE_SIZE.w);
    const y = clamp(dst.p.y - TILE_SIZE.h / 2, 0, WORLD_H - TILE_SIZE.h);

    out.push({
      id: src.id,
      kind: src.kind,
      layer: dst.layer,
      nx: worldToNx(x, TILE_SIZE.w),
      ny: worldToNy(y, TILE_SIZE.h),
      w: TILE_SIZE.w,
      h: TILE_SIZE.h,
    });
  }

  return out;
}

// =========================
// 对外：生成 LevelSpec（可复现 + 自动微调可点数）
// =========================

export function generateLevelSpec(blueprint: LevelBlueprint): LevelSpec {
  return generateLevelSpecWithTuning(blueprint);
}

export function generateLevelSpecWithTuning(
  blueprint: LevelBlueprint,
  overrides?: Partial<LayoutTuning>,
): LevelSpec {
  const tuning = mergeTuning(overrides);
  const seed = blueprint.meta?.seed ?? hashToSeed(blueprint.id);
  const phase = derivePhase(blueprint);
  const maxLayers = maxLayersForPhase(phase);

  const template: LayoutTemplateId = "butterfly";

  // density：遮挡/集中度。越大 => 越集中、重叠越多（可点更少）
  let density = phase === "early" ? 0.46 : phase === "mid" ? 0.6 : 0.78;

  let best: { level: LevelSpec; clickable: number } | null = null;
  const clickableMin = Math.max(
    tuning.CLICKABLE_TARGET_MOBILE,
    tuning.CLICKABLE_TARGET_PC,
  );
  const clickableTarget =
    phase === "early"
      ? clickableMin + 8
      : phase === "mid"
        ? clickableMin + 4
        : clickableMin + 2;

  for (let i = 0; i < 10; i += 1) {
    // 每次迭代用不同 RNG 分支，避免卡死在局部。
    const attemptSeed = (seed + i * 9973) >>> 0;
    const attemptRng = mulberry32(attemptSeed);

    const tiles = generateTiles({
      blueprint,
      rng: attemptRng,
      density,
      maxLayers,
      tuning,
    });

    const level: LevelSpec = {
      id: blueprint.id,
      traySize: blueprint.traySize,
      kinds: blueprint.kinds,
      tiles,
      meta: {
        ...blueprint.meta,
        seed,
        phase,
        template,
      },
    };

    const clickable = getClickableTileIds(createInitialGameState(level)).size;
    if (
      !best ||
      Math.abs(clickable - clickableTarget) <
        Math.abs(best.clickable - clickableTarget)
    ) {
      best = { level, clickable };
    }

    if (clickable >= clickableMin && Math.abs(clickable - clickableTarget) <= 6)
      return level;

    // 自动调整遮挡密度：
    // - 可点太少 => 遮挡过强 => 降低 density（更分散、重叠更少）
    // - 可点太多 => 遮挡过弱 => 提高 density（更集中、重叠更多）
    density = clamp(
      density + (clickable < clickableMin ? -0.1 : 0.08),
      0.05,
      0.95,
    );
  }

  // 兜底：返回最接近目标区间的结果，保证关卡能加载。
  return (
    best?.level ?? {
      id: blueprint.id,
      traySize: blueprint.traySize,
      kinds: blueprint.kinds,
      tiles: generateTiles({
        blueprint,
        rng: mulberry32(seed),
        density,
        maxLayers,
        tuning,
      }),
      meta: {
        ...blueprint.meta,
        seed,
        phase,
        template,
      },
    }
  );
}
