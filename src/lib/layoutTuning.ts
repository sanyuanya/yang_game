// 布局/相机调参（开发态可热调）。
// 说明：这些是“默认值”，运行时可通过 dev 面板覆盖。

export const VISIBLE_TARGET_MOBILE = 35;
export const VISIBLE_TARGET_PC = 60;

export const CLICKABLE_TARGET_MOBILE = 12;
export const CLICKABLE_TARGET_PC = 20;

// 蝴蝶形展开：横向/纵向扩张系数（>1 更铺开）。
export const SPREAD_X = 0.9;
export const SPREAD_Y = 1.08;

// 层间偏移（相对同层步进 step 的比例）：更大 => 层次更“错开”更明显。
export const LAYER_OFFSET = 0.22;

// 抖动（WORLD 像素）：x += rand(-JITTER, JITTER), y += rand(-JITTER, JITTER)
export const JITTER = 14;

// 相机边距比例（3%~6%）：fitScale 会乘以 (1 - PADDING_RATIO)
export const PADDING_RATIO = 0.03;

export type LayoutTuning = {
  VISIBLE_TARGET_MOBILE: number;
  VISIBLE_TARGET_PC: number;
  CLICKABLE_TARGET_MOBILE: number;
  CLICKABLE_TARGET_PC: number;
  SPREAD_X: number;
  SPREAD_Y: number;
  LAYER_OFFSET: number;
  JITTER: number;
  PADDING_RATIO: number;
};

export const DEFAULT_TUNING: LayoutTuning = {
  VISIBLE_TARGET_MOBILE,
  VISIBLE_TARGET_PC,
  CLICKABLE_TARGET_MOBILE,
  CLICKABLE_TARGET_PC,
  SPREAD_X,
  SPREAD_Y,
  LAYER_OFFSET,
  JITTER,
  PADDING_RATIO,
};

export function mergeTuning(overrides?: Partial<LayoutTuning>): LayoutTuning {
  const raw = { ...DEFAULT_TUNING, ...(overrides ?? {}) };
  return {
    VISIBLE_TARGET_MOBILE: Math.max(0, Math.floor(raw.VISIBLE_TARGET_MOBILE)),
    VISIBLE_TARGET_PC: Math.max(0, Math.floor(raw.VISIBLE_TARGET_PC)),
    CLICKABLE_TARGET_MOBILE: Math.max(
      0,
      Math.floor(raw.CLICKABLE_TARGET_MOBILE),
    ),
    CLICKABLE_TARGET_PC: Math.max(0, Math.floor(raw.CLICKABLE_TARGET_PC)),
    SPREAD_X: Math.max(0.6, Math.min(2.2, raw.SPREAD_X)),
    SPREAD_Y: Math.max(0.6, Math.min(2.2, raw.SPREAD_Y)),
    LAYER_OFFSET: Math.max(0, Math.min(0.6, raw.LAYER_OFFSET)),
    JITTER: Math.max(0, Math.min(40, raw.JITTER)),
    PADDING_RATIO: Math.max(0, Math.min(0.12, raw.PADDING_RATIO)),
  };
}
