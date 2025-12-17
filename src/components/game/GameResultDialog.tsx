"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGameStore } from "@/store/gameStore";

export function GameResultDialog(props: { nextLevelId: string | null }) {
  const { nextLevelId } = props;
  const router = useRouter();

  const game = useGameStore((s) => s.game);
  const restart = useGameStore((s) => s.restart);

  const [dismissed, setDismissed] = useState(false);

  // 进入下一局（playing）时，自动重置弹窗的关闭状态。
  useEffect(() => {
    if (!game || game.status === "playing") setDismissed(false);
  }, [game]);

  const open =
    (game?.status === "win" || game?.status === "lose") && !dismissed;
  const title = game?.status === "win" ? "过关成功" : "闯关失败";
  const desc =
    game?.status === "win"
      ? `步数：${game.steps}。你可以继续下一关，或重开挑战更少步数。`
      : `步数：${game?.steps ?? 0}。槽位满且无法继续，建议撤销或重开。`;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setDismissed(true);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{desc}</DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button variant="outline" onClick={restart}>
            重开本关
          </Button>
          <Button asChild variant="outline">
            <Link href="/levels">返回关卡</Link>
          </Button>
          <Button
            onClick={() => {
              if (!nextLevelId) return;
              router.push(`/game/${nextLevelId}`);
            }}
            disabled={!nextLevelId || game?.status !== "win"}
          >
            下一关
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
