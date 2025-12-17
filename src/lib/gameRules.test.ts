import { describe, expect, it } from "vitest";

import {
  applyClickTile,
  applyUndo,
  canClickTile,
  createInitialGameState,
  isTileBlocked,
} from "./gameRules";
import type { LevelSpec, Tile } from "./types";

function makeTile(partial: Partial<Tile> & Pick<Tile, "id" | "kind">): Tile {
  return {
    id: partial.id,
    kind: partial.kind,
    layer: partial.layer ?? 0,
    nx: partial.nx ?? 0,
    ny: partial.ny ?? 0,
    w: partial.w ?? 10,
    h: partial.h ?? 10,
  };
}

function makeLevel(id: string, traySize: number, tiles: Tile[]): LevelSpec {
  return {
    id,
    traySize,
    kinds: Array.from(new Set(tiles.map((t) => t.kind))),
    tiles,
  };
}

describe("gameRules（v0.1 规则纯函数）", () => {
  it("遮挡：被上层矩形重叠则不可点", () => {
    const level = makeLevel("t", 7, [
      makeTile({
        id: "a",
        kind: "A",
        layer: 0,
        nx: 0,
        ny: 0,
        w: 100,
        h: 100,
      }),
      makeTile({
        id: "b",
        kind: "B",
        layer: 1,
        nx: 0.05,
        ny: 0.05,
        w: 100,
        h: 100,
      }),
    ]);
    const s0 = createInitialGameState(level);

    expect(isTileBlocked(s0, "a")).toBe(true);
    expect(isTileBlocked(s0, "b")).toBe(false);
    expect(canClickTile(s0, "a")).toBe(false);
    expect(canClickTile(s0, "b")).toBe(true);

    const { next: s1 } = applyClickTile(s0, "b");
    expect(canClickTile(s1, "a")).toBe(true);
  });

  it("遮挡：不重叠则不遮挡", () => {
    const level = makeLevel("t", 7, [
      makeTile({
        id: "a",
        kind: "A",
        layer: 0,
        nx: 0,
        ny: 0,
        w: 100,
        h: 100,
      }),
      makeTile({
        id: "b",
        kind: "B",
        layer: 1,
        nx: 0.3,
        ny: 0.3,
        w: 100,
        h: 100,
      }),
    ]);
    const s0 = createInitialGameState(level);

    expect(isTileBlocked(s0, "a")).toBe(false);
    expect(canClickTile(s0, "a")).toBe(true);
  });

  it("遮挡：同层重叠时按渲染顺序（z）遮挡，避免点击穿透", () => {
    const level = makeLevel("t", 7, [
      makeTile({
        id: "a",
        kind: "A",
        layer: 0,
        nx: 0,
        ny: 0,
        w: 100,
        h: 100,
      }),
      makeTile({
        id: "b",
        kind: "B",
        layer: 0,
        nx: 0.04,
        ny: 0.04,
        w: 100,
        h: 100,
      }),
    ]);
    const s0 = createInitialGameState(level);

    // b 的 y 更大 => z 更大 => 覆盖 a；a 必须不可点。
    expect(isTileBlocked(s0, "a")).toBe(true);
    expect(isTileBlocked(s0, "b")).toBe(false);

    const { next: s1 } = applyClickTile(s0, "b");
    expect(canClickTile(s1, "a")).toBe(true);
  });

  it("点击：入槽尾部 + steps+1 + 记录撤销快照", () => {
    const level = makeLevel("t", 7, [makeTile({ id: "a", kind: "A" })]);
    const s0 = createInitialGameState(level);

    const { next: s1, events } = applyClickTile(s0, "a");
    expect(s1.steps).toBe(1);
    expect(s1.tray).toEqual(["a"]);
    expect(s1.removed.has("a")).toBe(true);
    expect(s1.undoStack.length).toBe(1);
    expect(events[0]).toEqual({ type: "moveToTray", tileId: "a", toIndex: 0 });
  });

  it("凑三：同 kind 达到 3 立即消除，并产出消除事件", () => {
    const level = makeLevel("t", 7, [
      makeTile({ id: "a1", kind: "A" }),
      makeTile({ id: "a2", kind: "A" }),
      makeTile({ id: "a3", kind: "A" }),
    ]);
    const s0 = createInitialGameState(level);
    const s1 = applyClickTile(s0, "a1").next;
    const s2 = applyClickTile(s1, "a2").next;
    const r3 = applyClickTile(s2, "a3");

    expect(r3.next.tray).toEqual([]);
    const eliminate = r3.events.find((e) => e.type === "eliminate");
    expect(eliminate).toEqual({
      type: "eliminate",
      kind: "A",
      tileIds: ["a1", "a2", "a3"],
      indices: [0, 1, 2],
    });
  });

  it("胜利：牌堆清空且槽位为空", () => {
    const level = makeLevel("t", 7, [
      makeTile({ id: "a1", kind: "A" }),
      makeTile({ id: "a2", kind: "A" }),
      makeTile({ id: "a3", kind: "A" }),
    ]);
    const s0 = createInitialGameState(level);
    const s1 = applyClickTile(s0, "a1").next;
    const s2 = applyClickTile(s1, "a2").next;
    const s3 = applyClickTile(s2, "a3").next;

    expect(s3.status).toBe("win");
    expect(s3.removed.size).toBe(3);
    expect(s3.tray.length).toBe(0);
  });

  it("失败：入槽后槽位满且未能消除", () => {
    const level = makeLevel("t", 3, [
      makeTile({ id: "a1", kind: "A" }),
      makeTile({ id: "b1", kind: "B" }),
      makeTile({ id: "c1", kind: "C" }),
    ]);
    const s0 = createInitialGameState(level);
    const s1 = applyClickTile(s0, "a1").next;
    const s2 = applyClickTile(s1, "b1").next;
    const s3 = applyClickTile(s2, "c1").next;

    expect(s3.status).toBe("lose");
    expect(s3.tray.length).toBe(3);
  });

  it("撤销：能回到点击前状态（包含消除后的状态一致）", () => {
    const level = makeLevel("t", 7, [
      makeTile({ id: "a1", kind: "A" }),
      makeTile({ id: "a2", kind: "A" }),
      makeTile({ id: "a3", kind: "A" }),
    ]);
    const s0 = createInitialGameState(level);
    const s1 = applyClickTile(s0, "a1").next;
    const s2 = applyClickTile(s1, "a2").next;
    const s3 = applyClickTile(s2, "a3").next;
    expect(s3.status).toBe("win");

    const s2b = applyUndo(s3);
    expect(s2b.status).toBe("playing");
    expect(s2b.steps).toBe(2);
    expect(s2b.tray).toEqual(["a1", "a2"]);
    expect(s2b.removed.size).toBe(2);
  });

  it("撤销：可连续回退到初始状态", () => {
    const level = makeLevel("t", 7, [
      makeTile({ id: "a1", kind: "A" }),
      makeTile({ id: "a2", kind: "A" }),
      makeTile({ id: "a3", kind: "A" }),
    ]);
    const s0 = createInitialGameState(level);
    const s1 = applyClickTile(s0, "a1").next;
    const s2 = applyClickTile(s1, "a2").next;
    const s3 = applyUndo(applyUndo(s2));

    expect(s3.steps).toBe(0);
    expect(s3.tray).toEqual([]);
    expect(s3.removed.size).toBe(0);
    expect(s3.status).toBe("playing");
  });

  it("状态不是 playing 时不能点击", () => {
    const level = makeLevel("t", 7, [makeTile({ id: "a", kind: "A" })]);
    const s0 = createInitialGameState(level);
    const s1 = { ...s0, status: "win" as const };

    const r = applyClickTile(s1, "a");
    expect(r.next).toBe(s1);
    expect(r.events).toEqual([]);
  });

  it("moveToTray 事件的 toIndex 等于点击前槽位长度", () => {
    const level = makeLevel("t", 7, [
      makeTile({ id: "a1", kind: "A" }),
      makeTile({ id: "a2", kind: "A" }),
      makeTile({ id: "b1", kind: "B" }),
    ]);
    const s0 = createInitialGameState(level);
    const s1 = applyClickTile(s0, "a1").next;
    const s2 = applyClickTile(s1, "a2").next;
    const r3 = applyClickTile(s2, "b1");

    expect(r3.events[0]).toEqual({
      type: "moveToTray",
      tileId: "b1",
      toIndex: 2,
    });
  });

  it("多三消：存在多个可消 kind 时，按确定顺序消除（按 kind 排序）", () => {
    const level = makeLevel("t", 9, [
      makeTile({ id: "a1", kind: "a" }),
      makeTile({ id: "a2", kind: "a" }),
      makeTile({ id: "a3", kind: "a" }),
      makeTile({ id: "b1", kind: "b" }),
      makeTile({ id: "b2", kind: "b" }),
      makeTile({ id: "b3", kind: "b" }),
      makeTile({ id: "c1", kind: "c" }),
    ]);
    const s0 = createInitialGameState(level);

    // 构造一个“理论上不该出现但实现要能处理”的状态：槽位里已经有两个三消组合。
    const sWeird = {
      ...s0,
      removed: new Set(["a1", "a2", "a3", "b1", "b2", "b3"]),
      tray: ["b2", "a2", "b3", "a1", "b1", "a3"],
    };

    const r = applyClickTile(sWeird, "c1");
    const elimKinds = r.events
      .filter((e) => e.type === "eliminate")
      .map((e) => e.kind);
    expect(elimKinds).toEqual(["a", "b"]);
    expect(r.next.tray).toEqual(["c1"]);
  });
});
