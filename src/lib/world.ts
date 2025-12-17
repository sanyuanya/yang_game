// WORLD 坐标系：Pixi 里所有牌的布局都先落在这个“逻辑世界”中，再根据容器尺寸做缩放与偏移。
// 这样关卡只需要关心 0~1 的归一化坐标（nx/ny），手机与 PC 都能保持相对布局一致。

// WORLD 容器尺寸：用于承载“展开式岛/蝴蝶形”牌堆。
// 说明：这里不是屏幕像素，而是布局用的逻辑坐标；相机会按真实 bounds 做 fitScale。
export const WORLD_W = 1400;
export const WORLD_H = 1000;

export const DEFAULT_TILE_W = 72;
export const DEFAULT_TILE_H = 96;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

// nx/ny 定义为：0~1 映射到 “可用范围”[0, WORLD - tileSize]，保证牌永远不会越界。
export function nxToWorldX(nx: number, tileW: number): number {
  const range = Math.max(1, WORLD_W - tileW);
  return clamp01(nx) * range;
}

export function nyToWorldY(ny: number, tileH: number): number {
  const range = Math.max(1, WORLD_H - tileH);
  return clamp01(ny) * range;
}
