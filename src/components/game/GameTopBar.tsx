"use client";

import { RotateCcw, Undo2 } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useGameStore } from "@/store/gameStore";

export function GameTopBar() {
  const game = useGameStore((s) => s.game);
  const undo = useGameStore((s) => s.undo);
  const restart = useGameStore((s) => s.restart);

  const levelId = game?.levelId ?? "--";
  const remaining = game ? game.totalTiles - game.removed.size : 0;
  const steps = game?.steps ?? 0;
  const canUndo =
    (game?.undoStack.length ?? 0) > 0 && game?.status === "playing";

  return (
    <header className="relative z-10 border-b border-slate-200 bg-white pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/levels">关卡</Link>
          </Button>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900">
              第 {levelId} 关
            </div>
            <div className="truncate text-xs text-slate-600">
              剩余 {remaining} · 步数 {steps}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={undo}
            disabled={!canUndo}
          >
            <Undo2 className="h-4 w-4" />
            撤销
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={restart}
            disabled={!game}
          >
            <RotateCcw className="h-4 w-4" />
            重开
          </Button>
        </div>
      </div>
    </header>
  );
}
