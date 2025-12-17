import type { KindId } from "@/lib/types";

export type KindMeta = {
  // UI 与牌面显示用（尽量一眼可辨）
  label: string;
  // Pixi 用的主色（0xRRGGBB）
  color: number;
  // 兜底文本（无 Emoji 时仍可区分）
  text: string;
};

export const kindMeta: Record<KindId, KindMeta> = {
  cat: { label: "猫", color: 0xf97316, text: "猫" },
  leaf: { label: "叶", color: 0x22c55e, text: "叶" },
  star: { label: "星", color: 0xfacc15, text: "星" },
  cake: { label: "糕", color: 0xec4899, text: "蛋糕" },
  fish: { label: "鱼", color: 0x38bdf8, text: "鱼" },
  ball: { label: "球", color: 0x94a3b8, text: "球" },
  carrot: { label: "萝", color: 0xf59e0b, text: "胡萝卜" },
  clover: { label: "草", color: 0x16a34a, text: "四叶草" },
  moon: { label: "月", color: 0xa78bfa, text: "月" },
  cherry: { label: "樱", color: 0xef4444, text: "樱桃" },
  crown: { label: "冠", color: 0xeab308, text: "皇冠" },
  heart: { label: "心", color: 0xf43f5e, text: "心" },
};

export function getKindMeta(kind: KindId): KindMeta {
  return kindMeta[kind] ?? { label: "?", color: 0x64748b, text: kind };
}
