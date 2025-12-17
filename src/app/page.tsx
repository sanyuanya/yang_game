import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-slate-50">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_10%,rgba(99,102,241,0.18),transparent_45%),radial-gradient(circle_at_80%_0%,rgba(16,185,129,0.16),transparent_40%),radial-gradient(circle_at_50%_80%,rgba(244,63,94,0.12),transparent_45%)]" />

      <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col justify-center px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white/80 p-6 shadow-sm backdrop-blur sm:p-10">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-slate-50">
                羊
              </span>
              <span className="truncate">叠层凑三消除 · Web 原型（v0.1）</span>
            </div>

            <h1 className="text-balance text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
              叠层牌堆 + 槽位凑三消除
            </h1>

            <p className="max-w-2xl text-pretty text-base leading-7 text-slate-600">
              点击可点牌入槽，凑齐三张同图案自动消除；清空牌堆且槽位为空即胜利。支持撤销一步。
            </p>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button asChild className="w-full sm:w-auto">
                <Link href="/levels">开始游戏</Link>
              </Button>
              <Button asChild variant="outline" className="w-full sm:w-auto">
                <Link href="/levels">选择关卡</Link>
              </Button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-sm font-medium text-slate-900">
                  遮挡可点
                </div>
                <div className="mt-1 text-sm text-slate-600">
                  上层遮挡则不可点，可点高亮、不可点压暗。
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-sm font-medium text-slate-900">
                  三消自动
                </div>
                <div className="mt-1 text-sm text-slate-600">
                  同 kind ≥ 3 立即消除，槽位自动收拢。
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-sm font-medium text-slate-900">
                  撤销稳定
                </div>
                <div className="mt-1 text-sm text-slate-600">
                  快照栈回退一步，包含消除后的状态一致。
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 text-center text-xs text-slate-500">
          v0.1：可玩闭环（点牌 → 入槽 → 凑三 → 胜负 → 撤销），不含后端。
        </div>
      </main>
    </div>
  );
}
