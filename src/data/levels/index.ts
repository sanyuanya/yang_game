import type { LevelBlueprint } from "@/lib/types";

import level1_1 from "./1-1.json";
import level1_2 from "./1-2.json";
import level1_3 from "./1-3.json";
import level1_4 from "./1-4.json";
import level1_5 from "./1-5.json";
import level1_6 from "./1-6.json";
import level1_7 from "./1-7.json";
import level1_8 from "./1-8.json";
import level1_9 from "./1-9.json";
import level1_10 from "./1-10.json";

// 关卡“必须是 JSON”，这里用 TS 统一导出，便于页面/加载器使用。
export const allLevelBlueprints = [
  level1_1,
  level1_2,
  level1_3,
  level1_4,
  level1_5,
  level1_6,
  level1_7,
  level1_8,
  level1_9,
  level1_10,
] as unknown as LevelBlueprint[];

export const blueprintsById: Record<string, LevelBlueprint> =
  Object.fromEntries(allLevelBlueprints.map((l) => [l.id, l]));

export const levelIds = allLevelBlueprints.map((l) => l.id);
