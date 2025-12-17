"use client";

import { type CSSProperties, type Ref, useMemo } from "react";
import { getKindMeta } from "@/lib/kinds";
import type { TileId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useGameStore } from "@/store/gameStore";

type SlotRefs = { current: Array<HTMLDivElement | null> };

function toCssHex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

export function GameTray(props: {
  slotRefs: SlotRefs;
  trayRef?: Ref<HTMLDivElement>;
}) {
  const { slotRefs, trayRef } = props;
  const game = useGameStore((s) => s.game);

  const traySize = game?.traySize ?? 7;
  const tray = game?.tray ?? [];
  const tilesById = game?.tilesById ?? {};
  const remainingSlots = traySize - tray.length;

  const danger = game?.status === "playing" && remainingSlots <= 2;

  const slots = useMemo(
    () => Array.from({ length: traySize }, (_, i) => i),
    [traySize],
  );

  return (
    <div
      ref={trayRef}
      className={cn(
        "relative z-10 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]",
        danger && "border-t-amber-300 bg-amber-50",
      )}
    >
      <div className="mx-auto w-full max-w-[1200px] px-3 py-2 sm:px-6 sm:py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-slate-700">
              槽位 {tray.length}/{traySize}
              {danger ? " · 注意：快满了" : ""}
            </div>
            <div className="truncate text-[11px] text-slate-500">
              凑齐 3 张同图案自动消除
            </div>
          </div>
          <div className="text-[11px] text-slate-500">
            剩余空位：{Math.max(0, remainingSlots)}
          </div>
        </div>

        <div className="mt-3 overflow-x-auto pb-1">
          <div className="flex w-max items-center gap-2">
            {slots.map((i) => {
              const tileId = tray[i] as TileId | undefined;
              const kind = tileId ? tilesById[tileId]?.kind : null;
              const meta = kind ? getKindMeta(kind) : null;
              const style =
                meta && tileId
                  ? ({
                      borderColor: toCssHex(meta.color),
                    } satisfies CSSProperties)
                  : undefined;

              return (
                <div
                  key={`slot-${i}`}
                  ref={(el) => {
                    slotRefs.current[i] = el;
                  }}
                  className={cn(
                    "flex h-16 w-11 flex-col items-center justify-center rounded-lg border bg-white shadow-sm",
                    "sm:h-[72px] sm:w-12",
                    meta ? "border-2" : "border-slate-200",
                  )}
                  style={style}
                >
                  {meta ? (
                    <>
                      <div className="text-2xl leading-none">{meta.label}</div>
                      <div className="mt-1 text-[10px] text-slate-600">
                        {meta.text}
                      </div>
                    </>
                  ) : (
                    <div className="text-[11px] text-slate-400">空</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
