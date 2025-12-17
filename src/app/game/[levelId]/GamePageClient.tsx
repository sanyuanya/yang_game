"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { DevTuningPanel } from "@/components/game/DevTuningPanel";
import { GameResultDialog } from "@/components/game/GameResultDialog";
import { GameTopBar } from "@/components/game/GameTopBar";
import { GameTray } from "@/components/game/GameTray";
import type { BoardMetrics } from "@/components/game/PixiBoard";
import { PixiBoard } from "@/components/game/PixiBoard";
import {
  DEFAULT_TUNING,
  type LayoutTuning,
  mergeTuning,
} from "@/lib/layoutTuning";
import { generateLevelSpecWithTuning } from "@/lib/levelLayout";
import type { LevelSpec } from "@/lib/types";
import { useGameStore } from "@/store/gameStore";

type SlotRefs = { current: Array<HTMLDivElement | null> };

export function GamePageClient(props: {
  level: LevelSpec;
  nextLevelId: string | null;
}) {
  const { level, nextLevelId } = props;
  const loadLevel = useGameStore((s) => s.loadLevel);

  const slotRefs = useRef<Array<HTMLDivElement | null>>([]) as SlotRefs;
  const [trayEl, setTrayEl] = useState<HTMLDivElement | null>(null);
  const [metrics, setMetrics] = useState<BoardMetrics | null>(null);

  const searchParams = useSearchParams();
  // 调参面板：默认关闭，且只允许在开发环境通过 URL 显式开启（避免误入生产/日常开发噪音）。
  // 用法：/game/1-1?tune=1
  const tuningEnabled =
    process.env.NODE_ENV === "development" && searchParams.get("tune") === "1";

  const [tuning, setTuning] = useState<LayoutTuning>(() => DEFAULT_TUNING);

  const blueprint = useMemo(() => {
    return {
      id: level.id,
      traySize: level.traySize,
      kinds: level.kinds,
      tiles: level.tiles.map((t) => ({ id: t.id, kind: t.kind })),
      meta: {
        theme: level.meta?.theme,
        seed: level.meta?.seed,
        phase: level.meta?.phase,
      },
    };
  }, [level]);

  useEffect(() => {
    if (!tuningEnabled) {
      loadLevel(level);
      // 切换关卡时清理旧的槽位引用
      slotRefs.current.length = level.traySize;
      return;
    }

    // 开发态：允许热重排（调参后重新生成布局并重开）。
    const handle = window.setTimeout(() => {
      const next = generateLevelSpecWithTuning(blueprint, tuning);
      loadLevel(next);
      slotRefs.current.length = next.traySize;
    }, 60);
    return () => window.clearTimeout(handle);
  }, [blueprint, level, loadLevel, tuning, tuningEnabled]);

  return (
    <div className="relative h-dvh overflow-hidden bg-gradient-to-b from-[#f4f7ee] to-[#eef5ff]">
      {/* 布局：顶部栏 + 棋盘(1fr) + 底部槽位（固定高度） */}
      <div className="grid h-dvh grid-rows-[auto_1fr_auto]">
        <GameTopBar />

        {/* Pixi 画布区域 */}
        <div className="relative min-h-0">
          <div className="relative mx-auto h-full w-full max-w-[1200px] px-2 sm:px-6">
            <div className="absolute inset-0">
              <PixiBoard
                slotRefs={slotRefs}
                trayElement={trayEl}
                paddingRatio={tuningEnabled ? tuning.PADDING_RATIO : undefined}
                onMetrics={tuningEnabled ? setMetrics : undefined}
              />
            </div>
          </div>
        </div>

        <GameTray slotRefs={slotRefs} trayRef={setTrayEl} />
      </div>

      <GameResultDialog nextLevelId={nextLevelId} />

      {tuningEnabled ? (
        <div className="absolute right-3 top-3 z-50">
          <DevTuningPanel
            tuning={tuning}
            onChange={(next) => setTuning(mergeTuning(next))}
            metrics={metrics}
          />
        </div>
      ) : null}
    </div>
  );
}
