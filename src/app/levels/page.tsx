import Link from "next/link";

import { Button } from "@/components/ui/button";
import { getAllLevels } from "@/lib/levelLoader";

export default function LevelsPage() {
  const levels = getAllLevels();

  return (
    <div className="min-h-dvh overflow-x-hidden bg-slate-50">
      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            选择关卡
          </h1>
          <p className="text-sm text-slate-600">
            v0.1 内置 {levels.length} 关（固定 JSON 布局）。
          </p>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {levels.map((level) => (
            <Link
              key={level.id}
              href={`/game/${level.id}`}
              className="group rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-base font-semibold text-slate-900">
                    第 {level.id} 关
                  </div>
                  <div className="mt-1 truncate text-xs text-slate-600">
                    槽位 {level.traySize} · 牌 {level.tiles.length} · 图案{" "}
                    {level.kinds.length}
                  </div>
                </div>
                <span className="text-sm text-slate-500 transition group-hover:text-slate-900">
                  开始 →
                </span>
              </div>
            </Link>
          ))}
        </div>

        <div className="mt-8">
          <Button asChild variant="outline">
            <Link href="/">返回首页</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
