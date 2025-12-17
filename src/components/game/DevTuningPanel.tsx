"use client";

import { useMemo } from "react";

import type { BoardMetrics } from "@/components/game/PixiBoard";
import { type LayoutTuning, mergeTuning } from "@/lib/layoutTuning";
import { cn } from "@/lib/utils";

function percent(v: number): string {
  if (!Number.isFinite(v)) return "--";
  return `${(v * 100).toFixed(1)}%`;
}

export function DevTuningPanel(props: {
  tuning: LayoutTuning;
  onChange: (next: LayoutTuning) => void;
  metrics: BoardMetrics | null;
}) {
  const { tuning, onChange, metrics } = props;

  const pass = useMemo(() => {
    const visiblePassMobile =
      (metrics?.visibleTiles ?? 0) >= tuning.VISIBLE_TARGET_MOBILE;
    const visiblePassPc =
      (metrics?.visibleTiles ?? 0) >= tuning.VISIBLE_TARGET_PC;
    const clickablePassMobile =
      (metrics?.clickableTiles ?? 0) >= tuning.CLICKABLE_TARGET_MOBILE;
    const clickablePassPc =
      (metrics?.clickableTiles ?? 0) >= tuning.CLICKABLE_TARGET_PC;

    return {
      visiblePassMobile,
      visiblePassPc,
      clickablePassMobile,
      clickablePassPc,
    };
  }, [metrics, tuning]);

  const patch = (p: Partial<LayoutTuning>) =>
    onChange(mergeTuning({ ...tuning, ...p }));

  const row = (
    label: string,
    key: keyof LayoutTuning,
    params?: { step?: number; min?: number; max?: number },
  ) => {
    const value = tuning[key];
    const step = params?.step ?? 1;
    const min = params?.min ?? 0;
    const max = params?.max ?? 9999;
    return (
      <label className="flex items-center justify-between gap-2 text-[11px] text-slate-700">
        <span className="min-w-0 truncate">{label}</span>
        <input
          className="h-7 w-[92px] rounded-md border border-slate-200 bg-white px-2 text-right text-[11px] tabular-nums text-slate-900"
          type="number"
          value={value}
          step={step}
          min={min}
          max={max}
          onChange={(e) => {
            const n = Number(e.target.value);
            patch({
              [key]: Number.isFinite(n) ? n : value,
            } as Partial<LayoutTuning>);
          }}
        />
      </label>
    );
  };

  return (
    <div className="pointer-events-auto">
      <details
        className={cn(
          "w-[260px] select-none rounded-lg border border-slate-200 bg-white/90 shadow-sm backdrop-blur",
        )}
        open
      >
        <summary className="cursor-pointer list-none px-3 py-2 text-xs font-semibold text-slate-900">
          调参（开发态）
        </summary>

        <div className="space-y-3 px-3 pb-3">
          <div className="space-y-1 rounded-md bg-slate-50 px-2 py-2">
            <div className="text-[11px] font-medium text-slate-800">
              首屏指标
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-700">
              <span>可见卡</span>
              <span className="tabular-nums">
                {metrics?.visibleTiles ?? "--"}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-700">
              <span>可点卡</span>
              <span className="tabular-nums">
                {metrics?.clickableTiles ?? "--"}
              </span>
            </div>

            <div className="mt-1 text-[11px] text-slate-600">
              Mobile: 可见≥{tuning.VISIBLE_TARGET_MOBILE}（
              <span
                className={
                  pass.visiblePassMobile ? "text-emerald-600" : "text-rose-600"
                }
              >
                {pass.visiblePassMobile ? "达标" : "未达标"}
              </span>
              ） 可点≥{tuning.CLICKABLE_TARGET_MOBILE}（
              <span
                className={
                  pass.clickablePassMobile
                    ? "text-emerald-600"
                    : "text-rose-600"
                }
              >
                {pass.clickablePassMobile ? "达标" : "未达标"}
              </span>
              ）
            </div>
            <div className="text-[11px] text-slate-600">
              PC: 可见≥{tuning.VISIBLE_TARGET_PC}（
              <span
                className={
                  pass.visiblePassPc ? "text-emerald-600" : "text-rose-600"
                }
              >
                {pass.visiblePassPc ? "达标" : "未达标"}
              </span>
              ） 可点≥{tuning.CLICKABLE_TARGET_PC}（
              <span
                className={
                  pass.clickablePassPc ? "text-emerald-600" : "text-rose-600"
                }
              >
                {pass.clickablePassPc ? "达标" : "未达标"}
              </span>
              ）
            </div>

            <div className="mt-1 text-[11px] text-slate-600">
              边距 L/R/T/B：{percent(metrics?.marginsRatio.left ?? 0)} /{" "}
              {percent(metrics?.marginsRatio.right ?? 0)} /{" "}
              {percent(metrics?.marginsRatio.top ?? 0)} /{" "}
              {percent(metrics?.marginsRatio.bottom ?? 0)}
            </div>
            <div className="text-[11px] text-slate-600">
              scale：{metrics?.scale.toFixed(3) ?? "--"} · padding：
              {percent(metrics?.paddingRatio ?? 0)}
            </div>
          </div>

          <div className="space-y-2">
            {row("VISIBLE_TARGET_MOBILE", "VISIBLE_TARGET_MOBILE", {
              step: 1,
              min: 0,
              max: 500,
            })}
            {row("VISIBLE_TARGET_PC", "VISIBLE_TARGET_PC", {
              step: 1,
              min: 0,
              max: 500,
            })}
            {row("CLICKABLE_TARGET_MOBILE", "CLICKABLE_TARGET_MOBILE", {
              step: 1,
              min: 0,
              max: 200,
            })}
            {row("CLICKABLE_TARGET_PC", "CLICKABLE_TARGET_PC", {
              step: 1,
              min: 0,
              max: 200,
            })}
          </div>

          <div className="space-y-2">
            {row("SPREAD_X", "SPREAD_X", { step: 0.01, min: 0.6, max: 2.2 })}
            {row("SPREAD_Y", "SPREAD_Y", { step: 0.01, min: 0.6, max: 2.2 })}
            {row("LAYER_OFFSET", "LAYER_OFFSET", {
              step: 0.01,
              min: 0,
              max: 0.6,
            })}
            {row("JITTER", "JITTER", { step: 1, min: 0, max: 40 })}
            {row("PADDING_RATIO", "PADDING_RATIO", {
              step: 0.005,
              min: 0,
              max: 0.12,
            })}
          </div>
        </div>
      </details>
    </div>
  );
}
