# AGENTS.md — “叠层凑三消除”网页游戏（羊了个羊风格）协作规则

> 本文件只放：协作规则 / 质量门禁 / 输出流程 / 文档索引。  
> 玩法细节与规格请看 `docs/`。

---

## 0. 统一目标（强制）
- 做一个“可玩、顺滑、可扩展”的 Web 版原型：**叠层牌堆 + 槽位凑三消除 + 道具 + 关卡**。
- **不做后端**（v1 之前），不做付费，不做强联网对战（可预留接口与占位）。

---

## 1) 语言与沟通（强制）
- **只允许中文输出**：解释、注释、文档、提交说明全部中文。
- 代码命名可用英文（推荐），但必须统一、语义清晰；关键逻辑必须有中文注释。

---

## 2) 技术栈约束（强制）
- Next.js（App Router）+ TypeScript
- 画面层：PixiJS（牌堆/遮挡/动画）
- UI 层：React + shadcn/ui + Tailwind（按钮/弹窗/布局）
- 状态：zustand（或等价轻量方案）
- 单测：vitest（规则函数必须测）

---

## 3) 质量门禁（必须全部为 0）
- **Biome**：`biome check .` 必须 0 error / 0 warning；VSCode Problems 面板必须为 0。
- **TypeScript**：不得出现 deprecated 警告（例如 ts(6385)）。  
  - 禁止 `React.ElementRef`（已废弃），使用现代替代写法（如 `React.ComponentRef` 等）。
- **构建**：`npm run build` 必须通过。
- 禁止大面积 ignore/disable 逃避检查；确需单行忽略必须写清原因与范围。

---

## 4) 安全与隐私（强制）
- 不写入任何密钥、token、个人隐私到仓库与文档。
- 依赖必须锁定（pnpm-lock / package-lock / bun.lockb 其一），并定期更新到官方修复版本。
- 仅做本地存档（localStorage），不得存敏感数据。

---

## 5) 版本节奏（强制）
- v0.1：可玩闭环（点牌 → 入槽 → 凑三消除 → 胜负 → 撤销）
- v0.2：提示/洗牌/移出等道具 + 更丰富关卡
- v1：关卡生成与可解性校验（反向生成 + 压测）+ 更丰富玩法变体

---

## 6) 强制输出流程（不得跳步）
每次接到任务必须按顺序输出：
1. 复述相关 docs 中的硬约束（规则/胜利条件/门禁/响应式）。
2. 变更计划：列出要改的文件路径。
3. 验收 checklist（>=8 条，含移动端）。

---

## 7) 文档索引（修改前必须先读）
- 玩法总规则：`docs/gameplay-rules.md`
- 产品与关卡设计：`docs/prd.md`
- 关卡格式：`docs/level-spec.md`
- UI 与响应式：`docs/ui-responsive-spec.md`
- 技术架构：`docs/architecture.md`
- 测试与验收：`docs/testing-checklist.md`
- Codex 提示词：`docs/codex-prompts/`
- 示例关卡：`docs/examples/level.sample.json`
