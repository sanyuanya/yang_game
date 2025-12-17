// 这里集中放“关卡/牌/游戏状态”的类型定义，便于规则函数与渲染层共享。

export type KindId = string;
export type TileId = string;

// 关卡数据（JSON）建议只描述“有哪些牌”，布局由模板 + seed 生成（见 lib/levelLayout.ts）。
export type TileBlueprint = {
  id: TileId;
  kind: KindId;
};

export type LevelPhase = "early" | "mid" | "late";

export type LevelBlueprint = {
  id: string; // 例如 "1-1"
  traySize: number; // 默认 7
  kinds: KindId[];
  tiles: TileBlueprint[];
  meta?: {
    theme?: string;
    // 用于“模板选择 + jitter + 遮挡方向”等的确定性随机种子。
    seed?: number;
    // 关卡阶段：用于控制开局可点牌数量目标区间与遮挡密度。
    phase?: LevelPhase;
  };
};

export type Tile = {
  id: TileId;
  kind: KindId;
  layer: number;
  // 归一化坐标（0~1）：渲染时根据 WORLD_W/H 与 tile.w/h 映射到世界坐标。
  nx: number;
  ny: number;
  w: number;
  h: number;
};

export type LevelSpec = {
  id: string; // 例如 "1-1"
  traySize: number; // 默认 7
  kinds: KindId[];
  tiles: Tile[];
  meta?: {
    parSteps?: number[]; // [3星,2星,1星] 阈值（可选）
    theme?: string;
    // 记录生成时的布局信息，便于排查与复现（不影响规则）。
    seed?: number;
    phase?: LevelPhase;
    template?: string;
  };
};

export type GameStatus = "playing" | "win" | "lose";

// 撤销用快照：回到“上一次点击之前”的完整状态（稳定优先）。
export type GameSnapshot = {
  removedIds: TileId[];
  tray: TileId[];
  steps: number;
  status: GameStatus;
};

// 规则层输出给渲染层的“效果事件”，用于播放轻量动画（不影响纯逻辑）。
export type GameEvent =
  | {
      type: "moveToTray";
      tileId: TileId;
      toIndex: number;
    }
  | {
      type: "eliminate";
      kind: KindId;
      tileIds: [TileId, TileId, TileId];
      indices: [number, number, number];
    };

export type GameState = {
  levelId: string;
  traySize: number;
  tilesById: Record<TileId, Tile>;
  totalTiles: number;
  removed: ReadonlySet<TileId>;
  tray: TileId[];
  steps: number;
  status: GameStatus;
  undoStack: GameSnapshot[];
};
