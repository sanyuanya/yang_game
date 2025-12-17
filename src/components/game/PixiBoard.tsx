"use client";

import { useEffect, useRef, useState } from "react";
import { getKindMeta } from "@/lib/kinds";
import { PADDING_RATIO as DEFAULT_PADDING_RATIO } from "@/lib/layoutTuning";
import {
  applyOcclusionDelta,
  buildOcclusionCacheForGame,
  type LayoutBounds,
  type OcclusionCache,
  pickTopmostTileAtWorldPoint,
  rectIntersectionArea,
  type WorldRect,
  zForTile,
} from "@/lib/occlusion";
import type { GameEvent, GameState, Tile, TileId } from "@/lib/types";
import { clamp, nxToWorldX, nyToWorldY, WORLD_H, WORLD_W } from "@/lib/world";
import { useGameStore } from "@/store/gameStore";

type SlotRefs = { current: Array<HTMLDivElement | null> };

type PixiModule = typeof import("pixi.js");
type PixiApp = import("pixi.js").Application;
type PixiContainer = import("pixi.js").Container;
type PixiGraphics = import("pixi.js").Graphics;
type PixiText = import("pixi.js").Text;

type TileNode = {
  root: PixiContainer;
  highlight: PixiGraphics;
  bg: PixiGraphics;
  shade: PixiGraphics;
  label: PixiText;
  subLabel: PixiText;
};

type Tween = {
  root: PixiContainer;
  elapsedMs: number;
  durationMs: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  fromScale: number;
  toScale: number;
  fromAlpha: number;
  toAlpha: number;
  onComplete?: () => void;
};

type PixiCtx = {
  PIXI: PixiModule;
  app: PixiApp;
  pileLayer: PixiContainer;
  fxLayer: PixiContainer;
  tileNodes: Map<TileId, TileNode>;
  tweens: Tween[];
  timeouts: number[];
  stageScale: number;
  stageOffsetX: number;
  stageOffsetY: number;
  reservedBottomPx: number;
  paddingRatio: number;
  // 指针按下时的“当前牌”（用于按压反馈）；由自定义命中逻辑维护。
  pressedTileId?: TileId | null;
  lastCursor?: string;
  // “相机/布局”基准：用于计算 fitScale 的世界边界（以关卡初始布局为准，避免游戏过程中镜头抖动）。
  layoutBounds?: LayoutBounds;
  occlusion?: OcclusionCache;
  resizeStage?: () => void;
  ro?: ResizeObserver;
};

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

export type BoardMetrics = {
  visibleTiles: number;
  clickableTiles: number;
  scale: number;
  paddingRatio: number;
  viewportPx: { w: number; h: number };
  marginsRatio: { left: number; right: number; top: number; bottom: number };
};

function worldPointFromEvent(
  ctx: PixiCtx,
  event: { global?: { x: number; y: number } } | null,
): { x: number; y: number } | null {
  if (!event?.global) return null;
  const x = (event.global.x - ctx.stageOffsetX) / ctx.stageScale;
  const y = (event.global.y - ctx.stageOffsetY) / ctx.stageScale;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

function layoutKeyOf(tilesById: Record<TileId, Tile>): string {
  // 轻量 hash：用于判断“是否需要重建 Pixi 场景”（同关卡但调参/热重排时也要重建）。
  let h = 0x811c9dc5;
  for (const t of Object.values(tilesById)) {
    h ^= t.layer + 1;
    h = Math.imul(h, 0x01000193);
    h ^= Math.round(t.nx * 10_000);
    h = Math.imul(h, 0x01000193);
    h ^= Math.round(t.ny * 10_000);
    h = Math.imul(h, 0x01000193);
  }
  return `${Object.keys(tilesById).length}:${h >>> 0}`;
}

function emitMetrics(
  ctx: PixiCtx,
  game: GameState | null,
  viewportW: number,
  viewportH: number,
  onMetrics?: (m: BoardMetrics) => void,
) {
  const cb = onMetrics;
  if (!cb) return;
  const cache = ctx.occlusion;
  const bounds = ctx.layoutBounds;
  if (!cache || !bounds || !game) return;

  const scale = ctx.stageScale;
  const offsetX = ctx.stageOffsetX;
  const offsetY = ctx.stageOffsetY;

  // “可见”仅按视口裁切计算：卡片矩形与棋盘可视区域相交面积 > 30% 即算可见。
  const viewportWorld: WorldRect = {
    x: -offsetX / scale,
    y: -offsetY / scale,
    w: viewportW / scale,
    h: viewportH / scale,
  };

  let visibleTiles = 0;
  for (const [id, rect] of cache.rectById) {
    if (game.removed.has(id)) continue;
    const area = rect.w * rect.h;
    const inter = rectIntersectionArea(rect, viewportWorld);
    if (area > 0 && inter / area > 0.3) visibleTiles += 1;
  }

  const canInteract =
    game.status === "playing" && game.tray.length < game.traySize;
  let clickableTiles = 0;
  if (canInteract) {
    for (const [id, n] of cache.blockedByCount) {
      if (n !== 0) continue;
      if (game.removed.has(id)) continue;
      clickableTiles += 1;
    }
  }

  const leftPx = bounds.minX * scale + offsetX;
  const rightPx = bounds.maxX * scale + offsetX;
  const topPx = bounds.minY * scale + offsetY;
  const bottomPx = bounds.maxY * scale + offsetY;

  const left = viewportW > 0 ? leftPx / viewportW : 0;
  const right = viewportW > 0 ? (viewportW - rightPx) / viewportW : 0;
  const top = viewportH > 0 ? topPx / viewportH : 0;
  const bottom = viewportH > 0 ? (viewportH - bottomPx) / viewportH : 0;

  cb({
    visibleTiles,
    clickableTiles,
    scale,
    paddingRatio: ctx.paddingRatio,
    viewportPx: { w: viewportW, h: viewportH },
    marginsRatio: { left, right, top, bottom },
  });
}

export function PixiBoard(props: {
  slotRefs: SlotRefs;
  trayElement?: HTMLDivElement | null;
  paddingRatio?: number;
  onMetrics?: (m: BoardMetrics) => void;
}) {
  const { slotRefs, trayElement, paddingRatio, onMetrics } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pixiRef = useRef<PixiCtx | null>(null);
  // Pixi 初始化是异步的：需要一个 state 来触发后续 useEffect 重新运行（否则会出现“状态已就绪但画面未构建”的空白）。
  const [pixiReadySeq, setPixiReadySeq] = useState(0);

  const game = useGameStore((s) => s.game);
  const effects = useGameStore((s) => s.effects);
  const clickTile = useGameStore((s) => s.clickTile);
  const clearEffects = useGameStore((s) => s.clearEffects);

  const latestGameRef = useRef<GameState | null>(null);
  const clickTileRef = useRef<typeof clickTile>(clickTile);
  const onMetricsRef = useRef<typeof onMetrics>(onMetrics);
  const prevRemovedRef = useRef<Set<TileId>>(new Set());

  useEffect(() => {
    latestGameRef.current = game;
  }, [game]);

  useEffect(() => {
    clickTileRef.current = clickTile;
  }, [clickTile]);

  useEffect(() => {
    onMetricsRef.current = onMetrics;
  }, [onMetrics]);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      const container = containerRef.current;
      if (!container) return;

      const PIXI = await import("pixi.js");
      if (cancelled) return;

      const app = new PIXI.Application();
      await app.init({
        width: Math.max(1, container.clientWidth),
        height: Math.max(1, container.clientHeight),
        backgroundAlpha: 0,
        antialias: true,
        resolution: Math.max(1, window.devicePixelRatio || 1),
        autoDensity: true,
      });
      if (cancelled) {
        app.destroy(true, true);
        return;
      }

      app.canvas.style.position = "absolute";
      app.canvas.style.inset = "0";
      app.canvas.style.width = "100%";
      app.canvas.style.height = "100%";
      app.canvas.style.display = "block";
      // 移动端：避免浏览器把拖动当成滚动手势，影响点击命中。
      app.canvas.style.touchAction = "none";

      // 清空并挂载（支持开发态热刷新/StrictMode）。
      container.innerHTML = "";
      container.appendChild(app.canvas);

      const pileLayer = new PIXI.Container();
      pileLayer.sortableChildren = true;
      const fxLayer = new PIXI.Container();
      fxLayer.sortableChildren = true;

      app.stage.sortableChildren = true;
      // 自定义命中：统一由 stage 捕获指针事件，并按“z + blockedByCount”判定是否可点。
      // 这样能保证：点击被遮挡牌必然无响应，不会出现 Pixi 的“点击穿透”。
      app.stage.eventMode = "static";
      app.stage.hitArea = app.screen;
      app.stage.addChild(pileLayer);
      app.stage.addChild(fxLayer);

      const tileNodes = new Map<TileId, TileNode>();
      const tweens: Tween[] = [];
      const timeouts: number[] = [];

      // 统一在 ticker 里推进轻量动画（飞入槽位 / 消除闪光）。
      app.ticker.add((ticker) => {
        if (tweens.length === 0) return;
        const dt = ticker.deltaMS;
        for (let i = tweens.length - 1; i >= 0; i -= 1) {
          const tw = tweens[i];
          tw.elapsedMs += dt;
          const raw = Math.min(1, tw.elapsedMs / tw.durationMs);
          const t = easeOutCubic(raw);

          tw.root.x = tw.fromX + (tw.toX - tw.fromX) * t;
          tw.root.y = tw.fromY + (tw.toY - tw.fromY) * t;
          tw.root.alpha = tw.fromAlpha + (tw.toAlpha - tw.fromAlpha) * t;
          const s = tw.fromScale + (tw.toScale - tw.fromScale) * t;
          tw.root.scale.set(s);

          if (raw >= 1) {
            tweens.splice(i, 1);
            tw.onComplete?.();
          }
        }
      });

      pixiRef.current = {
        PIXI,
        app,
        pileLayer,
        fxLayer,
        tileNodes,
        tweens,
        timeouts,
        stageScale: 1,
        stageOffsetX: 0,
        stageOffsetY: 0,
        reservedBottomPx: 0,
        paddingRatio: DEFAULT_PADDING_RATIO,
        pressedTileId: null,
        lastCursor: "default",
      };

      const resizeStage = () => {
        const ctx = pixiRef.current;
        if (!ctx) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        ctx.app.renderer.resize(w, h);

        const pileH = Math.max(1, h - ctx.reservedBottomPx);

        // 相机缩放：按“关卡牌堆的世界边界”做 contain-fit，尽量填满可用区域（不写死 WORLD 尺寸）。
        // fitScale = min(boardW/worldW, boardH/worldH) * (1 - PADDING_RATIO)
        const bounds =
          ctx.layoutBounds ??
          ({ minX: 0, minY: 0, maxX: WORLD_W, maxY: WORLD_H } as const);
        const worldW = Math.max(1, bounds.maxX - bounds.minX);
        const worldH = Math.max(1, bounds.maxY - bounds.minY);

        const padFactor = 1 - clamp(ctx.paddingRatio, 0, 0.2);
        const widthFit = w / worldW;
        const heightFit = pileH / worldH;

        // 移动端竖屏优先“高度填满”（允许少量左右裁切），避免上下留白太大。
        const containScale = Math.min(widthFit, heightFit) * padFactor;
        const heightFillScale = heightFit * padFactor;
        const isPortrait = w / pileH < 0.92;
        const cropRatio = (worldW * heightFillScale - w) / Math.max(1, w); // >0 表示会裁切左右
        const scale = clamp(
          // 允许一定幅度的左右裁切，换取“高度优先填满”（更接近《羊了个羊》的首屏铺开观感）。
          isPortrait && cropRatio <= 0.36 ? heightFillScale : containScale,
          0.22,
          2.4,
        );

        const worldCenterX = (bounds.minX + bounds.maxX) / 2;
        const worldCenterY = (bounds.minY + bounds.maxY) / 2;
        const offsetX = w / 2 - worldCenterX * scale;
        const offsetY = pileH / 2 - worldCenterY * scale;

        ctx.app.stage.scale.set(scale);
        ctx.app.stage.position.set(offsetX, offsetY);
        // 注意：hitArea 属于 stage 的“本地坐标”（WORLD 坐标），而 app.screen 属于“屏幕坐标”。
        // stage 做了缩放/位移后若仍使用 app.screen，会导致部分区域出现“看得到但点不到”的交互死区。
        ctx.app.stage.hitArea = new ctx.PIXI.Rectangle(
          -offsetX / scale,
          -offsetY / scale,
          w / scale,
          pileH / scale,
        );

        ctx.stageScale = scale;
        ctx.stageOffsetX = offsetX;
        ctx.stageOffsetY = offsetY;

        emitMetrics(ctx, latestGameRef.current, w, pileH, onMetricsRef.current);
      };

      pixiRef.current.resizeStage = resizeStage;
      resizeStage();
      const ro = new ResizeObserver(() => resizeStage());
      ro.observe(container);

      // 指针事件：用“自定义 hitTest”保证命中与遮挡一致（blockedByCount>0 必然无响应）。
      const setCursor = (ctx: PixiCtx, cursor: string) => {
        if (ctx.lastCursor === cursor) return;
        ctx.lastCursor = cursor;
        ctx.app.canvas.style.cursor = cursor;
      };

      const resetPress = (ctx: PixiCtx) => {
        const id = ctx.pressedTileId ?? null;
        if (!id) return;
        const node = ctx.tileNodes.get(id);
        if (node) node.root.scale.set(1);
        ctx.pressedTileId = null;
      };

      app.stage.on("pointerdown", (e: unknown) => {
        const ctx = pixiRef.current;
        const g = latestGameRef.current;
        if (!ctx || !g) return;
        const p = worldPointFromEvent(
          ctx,
          e as { global?: { x: number; y: number } },
        );
        if (!p) return;

        resetPress(ctx);
        const cache = ctx.occlusion;
        if (!cache) return;

        const id = pickTopmostTileAtWorldPoint({
          cache,
          tilesById: g.tilesById,
          removedSet: g.removed,
          worldX: p.x,
          worldY: p.y,
        });
        if (!id) return;

        const node = ctx.tileNodes.get(id);
        if (node) node.root.scale.set(0.97);
        ctx.pressedTileId = id;
      });

      app.stage.on("pointerup", () => {
        const ctx = pixiRef.current;
        if (!ctx) return;
        resetPress(ctx);
      });

      app.stage.on("pointerupoutside", () => {
        const ctx = pixiRef.current;
        if (!ctx) return;
        resetPress(ctx);
      });

      app.stage.on("pointertap", (e: unknown) => {
        const ctx = pixiRef.current;
        const g = latestGameRef.current;
        if (!ctx || !g || !ctx.occlusion) return;

        const canInteract =
          g.status === "playing" && g.tray.length < g.traySize;
        if (!canInteract) return;

        const p = worldPointFromEvent(
          ctx,
          e as { global?: { x: number; y: number } },
        );
        if (!p) return;

        const id = pickTopmostTileAtWorldPoint({
          cache: ctx.occlusion,
          tilesById: g.tilesById,
          removedSet: g.removed,
          worldX: p.x,
          worldY: p.y,
        });
        if (!id) return;

        const blockedBy = ctx.occlusion.blockedByCount.get(id) ?? 0;
        if (blockedBy !== 0) return;

        clickTileRef.current(id);
      });

      app.stage.on("pointermove", (e: unknown) => {
        const ctx = pixiRef.current;
        const g = latestGameRef.current;
        if (!ctx || !g || !ctx.occlusion) return;
        const canInteract =
          g.status === "playing" && g.tray.length < g.traySize;
        if (!canInteract) {
          setCursor(ctx, "default");
          return;
        }
        const p = worldPointFromEvent(
          ctx,
          e as { global?: { x: number; y: number } },
        );
        if (!p) return;
        const id = pickTopmostTileAtWorldPoint({
          cache: ctx.occlusion,
          tilesById: g.tilesById,
          removedSet: g.removed,
          worldX: p.x,
          worldY: p.y,
        });
        if (!id) {
          setCursor(ctx, "default");
          return;
        }
        const blockedBy = ctx.occlusion.blockedByCount.get(id) ?? 0;
        setCursor(ctx, blockedBy === 0 ? "pointer" : "default");
      });

      app.stage.on("pointerout", () => {
        const ctx = pixiRef.current;
        if (!ctx) return;
        resetPress(ctx);
        setCursor(ctx, "default");
      });

      // 保存到 ref，便于卸载时清理。
      if (pixiRef.current) pixiRef.current.ro = ro;
      setPixiReadySeq((v) => v + 1);
    }

    void init();

    return () => {
      cancelled = true;
      const ctx = pixiRef.current;
      if (!ctx) return;

      for (const id of ctx.timeouts) window.clearTimeout(id);
      ctx.timeouts.length = 0;

      ctx.ro?.disconnect();
      ctx.app.destroy(true, {
        children: true,
        texture: true,
        textureSource: true,
      });
      pixiRef.current = null;
    };
  }, []);

  // 开发态调参：相机边距变化时重新计算 fitScale。
  useEffect(() => {
    if (pixiReadySeq === 0) return;
    const ctx = pixiRef.current;
    if (!ctx) return;
    ctx.paddingRatio = clamp(paddingRatio ?? DEFAULT_PADDING_RATIO, 0, 0.12);
    ctx.resizeStage?.();
  }, [paddingRatio, pixiReadySeq]);

  // Tray 尺寸变化也会影响“可用于牌堆的高度”，这里用 ResizeObserver 重新计算 reservedBottom。
  useEffect(() => {
    if (pixiReadySeq === 0) return;
    const ctx = pixiRef.current;
    const container = containerRef.current;
    if (!ctx || !container || !trayElement || !ctx.resizeStage) return;

    const measure = () => {
      const trayRect = trayElement.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      ctx.reservedBottomPx = Math.max(0, containerRect.bottom - trayRect.top);
      ctx.resizeStage?.();
    };

    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(trayElement);
    return () => ro.disconnect();
  }, [trayElement, pixiReadySeq]);

  // 重建场景：默认只在“布局变化”时执行（避免每次点击都重建）。
  const builtLayoutKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (pixiReadySeq === 0) return;
    const ctx = pixiRef.current;
    if (!ctx) return;
    if (!game) {
      builtLayoutKeyRef.current = null;
      ctx.pileLayer.removeChildren();
      ctx.fxLayer.removeChildren();
      ctx.tileNodes.clear();
      return;
    }
    const key = `${game.levelId}:${layoutKeyOf(game.tilesById)}`;
    if (builtLayoutKeyRef.current === key) return;
    builtLayoutKeyRef.current = key;

    ctx.pileLayer.removeChildren();
    ctx.fxLayer.removeChildren();
    ctx.tileNodes.clear();

    // 预计算遮挡关系（blockedByCount）：保证“视觉遮挡”和“可点状态”一致，且移除时可增量更新。
    ctx.occlusion = buildOcclusionCacheForGame({
      tilesById: game.tilesById,
      removedSet: game.removed,
    });
    ctx.layoutBounds = ctx.occlusion.bounds;
    prevRemovedRef.current = new Set(game.removed);
    ctx.resizeStage?.();

    // 背景（轻量渐暗，突出牌堆）
    const bg = new ctx.PIXI.Graphics();
    bg.rect(0, 0, WORLD_W, WORLD_H).fill({ color: 0x0b1220, alpha: 0.08 });
    ctx.pileLayer.addChild(bg);

    for (const tile of Object.values(game.tilesById)) {
      const node = createTileNode(ctx.PIXI, tile);

      const x = nxToWorldX(tile.nx, tile.w);
      const y = nyToWorldY(tile.ny, tile.h);

      // 以 WORLD 坐标的“左上角”定位，保证遮挡判定与命中一致。
      node.root.position.set(x, y);
      node.root.zIndex = zForTile(tile, { x, y, w: tile.w, h: tile.h });

      node.root.eventMode = "none";
      node.root.cursor = "default";

      ctx.pileLayer.addChild(node.root);
      ctx.tileNodes.set(tile.id, node);
    }
  }, [game, pixiReadySeq]);

  // 同步可点/不可点/已移除的表现（高亮/压暗/隐藏）。
  useEffect(() => {
    if (pixiReadySeq === 0) return;
    const ctx = pixiRef.current;
    const container = containerRef.current;
    const cache = ctx?.occlusion;
    if (!ctx || !game || !cache || !container) return;

    // 基于 removed 的增量更新遮挡计数（只更新受影响的牌，避免每次全量 O(n^2)）。
    const prev = prevRemovedRef.current;
    const removedNow: TileId[] = [];
    const restoredNow: TileId[] = [];

    for (const id of game.removed) {
      if (!prev.has(id)) removedNow.push(id);
    }
    for (const id of prev) {
      if (!game.removed.has(id)) restoredNow.push(id);
    }

    if (removedNow.length > 0 || restoredNow.length > 0) {
      applyOcclusionDelta({
        cache,
        removedNow,
        restoredNow,
        removedSet: game.removed,
      });
      prevRemovedRef.current = new Set(game.removed);
    }

    const canInteract =
      game.status === "playing" && game.tray.length < game.traySize;

    for (const [id, node] of ctx.tileNodes) {
      const removed = game.removed.has(id);
      node.root.visible = !removed;

      if (removed) continue;

      const blockedBy = cache.blockedByCount.get(id) ?? 0;
      const clickable = canInteract && blockedBy === 0;

      node.highlight.visible = clickable;
      node.root.alpha = 1;
      const shadeAlpha = clickable ? 0 : blockedBy > 0 ? 0.34 : 0.18;
      node.shade.visible = shadeAlpha > 0;
      node.shade.alpha = shadeAlpha;
      node.root.eventMode = "none";
    }

    // 当游戏结束或槽位满时，立即把鼠标样式复位，避免残留 pointer。
    if (!canInteract) {
      ctx.lastCursor = "default";
      ctx.app.canvas.style.cursor = "default";
    }

    // 更新调参面板用的指标（可见数/可点数/边距）。
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const pileH = Math.max(1, h - ctx.reservedBottomPx);
    emitMetrics(ctx, game, w, pileH, onMetricsRef.current);
  }, [game, pixiReadySeq]);

  // 播放由规则层产出的“效果事件”（飞入槽位 / 消除闪光）。
  useEffect(() => {
    if (pixiReadySeq === 0) return;
    const ctx = pixiRef.current;
    if (!ctx || !game || !effects) return;

    // 新效果触发时，清理上一次的延时任务，避免叠加。
    for (const id of ctx.timeouts) window.clearTimeout(id);
    ctx.timeouts.length = 0;

    playEffects(ctx, game, effects.events, slotRefs);
    clearEffects();
  }, [clearEffects, effects, game, pixiReadySeq, slotRefs]);

  return <div ref={containerRef} className="absolute inset-0" />;
}

function createTileNode(PIXI: PixiModule, tile: Tile): TileNode {
  const meta = getKindMeta(tile.kind);

  const root = new PIXI.Container();

  // 轻微投影：增强层次感（层数越高，投影越“靠下”一点）。
  const shadow = new PIXI.Graphics();
  const sx = 3 + tile.layer * 0.8;
  const sy = 4 + tile.layer * 1.0;
  shadow
    .roundRect(sx, sy, tile.w, tile.h, 12)
    .fill({ color: 0x000000, alpha: 0.12 });

  const highlight = new PIXI.Graphics();
  highlight
    .roundRect(-3, -3, tile.w + 6, tile.h + 6, 14)
    .stroke({ width: 5, color: meta.color, alpha: 0.95 });
  highlight.visible = false;

  const bg = new PIXI.Graphics();
  bg.roundRect(0, 0, tile.w, tile.h, 12).fill({ color: 0xffffff, alpha: 1 });
  bg.roundRect(0, 0, tile.w, tile.h, 12).stroke({
    width: 2,
    color: 0xe2e8f0,
    alpha: 1,
  });

  // 盖一层“压暗遮罩”，用于不可点/不可操作状态；用遮罩而不是改 root.alpha，避免透出底下卡片信息。
  const shade = new PIXI.Graphics();
  shade.roundRect(0, 0, tile.w, tile.h, 12).fill({ color: 0x0b1220, alpha: 1 });
  shade.visible = false;
  shade.alpha = 0;

  const label = new PIXI.Text({
    text: meta.label,
    style: {
      fontFamily:
        "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial",
      fontSize: 30,
      fill: 0x0f172a,
    },
  });
  label.anchor.set(0.5);
  label.position.set(tile.w / 2, tile.h / 2 - 6);

  const subLabel = new PIXI.Text({
    text: meta.text,
    style: {
      fontFamily:
        "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial",
      fontSize: 12,
      fill: 0x475569,
    },
  });
  subLabel.anchor.set(0.5);
  subLabel.position.set(tile.w / 2, tile.h - 14);

  root.addChild(shadow);
  root.addChild(highlight);
  root.addChild(bg);
  root.addChild(label);
  root.addChild(subLabel);
  root.addChild(shade);

  return { root, highlight, bg, shade, label, subLabel };
}

function getSlotCenterWorld(
  ctx: PixiCtx,
  slotRefs: SlotRefs,
  index: number,
): { x: number; y: number } | null {
  const slot = slotRefs.current[index];
  const container = ctx.app.canvas.parentElement;
  if (!slot || !container) return null;

  const slotRect = slot.getBoundingClientRect();
  const containerRect = container.getBoundingClientRect();

  const cx = slotRect.left + slotRect.width / 2 - containerRect.left;
  const cy = slotRect.top + slotRect.height / 2 - containerRect.top;

  const x = (cx - ctx.stageOffsetX) / ctx.stageScale;
  const y = (cy - ctx.stageOffsetY) / ctx.stageScale;
  return { x, y };
}

function playEffects(
  ctx: PixiCtx,
  game: GameState,
  events: GameEvent[],
  slotRefs: SlotRefs,
) {
  const move = events.find((e) => e.type === "moveToTray") ?? null;
  const eliminates = events.filter((e) => e.type === "eliminate");

  if (move?.type === "moveToTray") {
    spawnFlyToTray(ctx, game, move.tileId, move.toIndex, slotRefs, () => {
      playEliminates(ctx, eliminates, slotRefs);
    });
  } else {
    playEliminates(ctx, eliminates, slotRefs);
  }
}

function playEliminates(
  ctx: PixiCtx,
  eliminates: Array<Extract<GameEvent, { type: "eliminate" }>>,
  slotRefs: SlotRefs,
) {
  const delayMs = 110;
  eliminates.forEach((e, idx) => {
    const t = window.setTimeout(() => {
      for (const i of e.indices) {
        const pos = getSlotCenterWorld(ctx, slotRefs, i);
        if (!pos) continue;
        spawnSparkle(ctx, pos.x, pos.y, getKindMeta(e.kind).color);
      }
    }, idx * delayMs);
    ctx.timeouts.push(t);
  });
}

function spawnFlyToTray(
  ctx: PixiCtx,
  game: GameState,
  tileId: TileId,
  toIndex: number,
  slotRefs: SlotRefs,
  onDone: () => void,
) {
  const tile = game.tilesById[tileId];
  if (!tile) return;

  const pos = getSlotCenterWorld(ctx, slotRefs, toIndex);
  const target = pos ?? { x: WORLD_W / 2, y: WORLD_H - 70 };
  const fromX = nxToWorldX(tile.nx, tile.w);
  const fromY = nyToWorldY(tile.ny, tile.h);

  const flying = createTileNode(ctx.PIXI, tile);
  flying.highlight.visible = true;
  flying.root.alpha = 1;
  flying.root.position.set(fromX, fromY);
  ctx.fxLayer.addChild(flying.root);

  const tw: Tween = {
    root: flying.root,
    elapsedMs: 0,
    durationMs: 280,
    fromX,
    fromY,
    toX: target.x - tile.w / 2,
    toY: target.y - tile.h / 2,
    fromScale: 1,
    toScale: 0.92,
    fromAlpha: 1,
    toAlpha: 1,
    onComplete: () => {
      ctx.fxLayer.removeChild(flying.root);
      flying.root.destroy({ children: true });
      onDone();
    },
  };

  ctx.tweens.push(tw);
}

function spawnSparkle(ctx: PixiCtx, x: number, y: number, color: number) {
  const g = new ctx.PIXI.Graphics();
  g.circle(0, 0, 14).fill({ color, alpha: 0.85 });
  g.circle(0, 0, 20).stroke({ width: 2, color: 0xffffff, alpha: 0.85 });
  g.position.set(x, y);
  g.scale.set(0.6);
  ctx.fxLayer.addChild(g);

  ctx.tweens.push({
    root: g,
    elapsedMs: 0,
    durationMs: 220,
    fromX: x,
    fromY: y,
    toX: x,
    toY: y,
    fromScale: 0.6,
    toScale: 1.35,
    fromAlpha: 0.9,
    toAlpha: 0,
    onComplete: () => {
      ctx.fxLayer.removeChild(g);
      g.destroy();
    },
  });
}
