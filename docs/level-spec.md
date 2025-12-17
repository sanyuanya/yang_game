# 关卡格式（LevelSpec）

> 目标：关卡完全由 JSON 定义，前端可直接加载。  
> v0.1：关卡“牌面清单”由 JSON 定义；布局使用模板 + seed 生成（保证可复现）。

---

## 1) 类型定义（TypeScript 建议）
```ts
export type KindId = string;

// JSON：只描述“有哪些牌”（不写死像素坐标）
export type TileBlueprint = {
  id: string;
  kind: KindId;
};

export type LevelBlueprint = {
  id: string;        // "1-1"
  traySize: number;  // 默认 7
  kinds: KindId[];   // 关卡使用的图案集合
  tiles: TileBlueprint[]; // 全部牌（仅 id/kind）
  meta?: {
    theme?: string;
    seed?: number;       // 用于模板选择与 jitter（可复现）
    phase?: "early" | "mid" | "late"; // 控制开局可点数区间
  };
};

// 运行时：布局生成后得到归一化坐标 nx/ny（0~1）
export type Tile = TileBlueprint & {
  layer: number;
  nx: number;
  ny: number;
  w: number;
  h: number;
};

export type LevelSpec = Omit<LevelBlueprint, "tiles"> & {
  tiles: Tile[];
  meta?: LevelBlueprint["meta"] & {
    template?: string;
  };
};
```

---

## 2) 遮挡判定约定
- 牌的投影以 `(nx,ny,w,h)` 映射到 WORLD 坐标后的矩形为准（矩形重叠即遮挡）。
- 若上层牌与下层牌矩形重叠面积 > `overlapThreshold`（建议 0 或 1 像素就算重叠，v0.1 用简单规则），则视为遮挡。
- 你也可以用“网格占位”方式加速，但 v0.1 不必过早优化。

---

## 3) 最小示例（见 docs/examples/level.sample.json）
