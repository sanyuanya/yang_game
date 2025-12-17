# 技术架构（Web 版：Next.js + PixiJS）

---

## 1) 模块划分（建议）
- `app/`：路由页面（Home/Levels/Game/Settings）
- `components/game/`：Canvas、Tray、TopBar、Dialog、ToolBar
- `lib/`：纯函数规则（可测试）
  - `lib/gameRules.ts`：可点判定/入槽/凑三/胜负/撤销
  - `lib/levelLoader.ts`：加载 LevelSpec、基础校验（数量是 3 的倍数）
  - `lib/hint.ts`：提示启发式
- `store/`：zustand store（状态 + action）
- `assets/`：图案贴图（可先用占位）

---

## 2) 状态设计（关键）
### 2.1 GameState（建议）
- `tilesById`
- `removedSet`
- `tray`（cardId 数组）
- `steps`
- `status`
- `undoStack`（快照）
- `selectedTool`（道具选择）

### 2.2 规则必须“纯函数化”
组件层不得自行判断“能不能点/能不能消除”。  
组件只做：渲染、动画、事件派发。

---

## 3) Pixi 与 React 的边界
- React 负责 UI 与状态展示（数字、按钮、弹窗）
- Pixi 负责：
  - 牌渲染
  - 遮挡导致的可点击变化（高亮/压暗）
  - 点击命中检测
  - 动画（飞入槽位、消除闪光）
- 交互流程：
  - Pixi 点击 tile → dispatch(action.clickTile(tileId))
  - store 更新 → React/UI 更新 + Pixi 刷新可点集合与表现

---

## 4) 性能建议（先记着）
- v0.1 不要过早优化
- tile 数量 200 以内，Pixi 轻松
- 遮挡关系可在关卡加载时预计算 `coveredBy`，运行时只看上层牌是否 removed

---

## 5) 存档（v0.2）
- `localStorage` 保存：解锁关卡、最佳成绩、设置
- 游戏中途快照（可选）：支持“继续游戏”
