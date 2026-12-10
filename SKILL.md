---
name: ui-sandbox-to-pr
description: >-
  前端需求的双轨交付工作流（v2）：内置三仓同步与 30 秒十字路口雷达、改前历史规则扫描、
  Track A（H5 方案比选沙盒）/ Track B（本地全栈直达实现）分流、Playwright 多视口机检与
  Default-FAIL 独立单屏盲审、冷门开关单测矩阵自检及 pstack 双审。适用任何前端比选或
  直落主仓的 PR 交付，无需再手动重复编排风格与并行检查。
---

# ui-sandbox-to-pr (v2)

先同步基线与公共页碰撞雷达，再按需求确定性分流：

- **方案未定（Track A）**：以隔离的 H5 单文件沙盒完成多方案比选，不触碰主仓。
- **方案已定（Track B）**：跳过 HTML，直接走「历史规则扫描 → 契约与分层实现 → Playwright 运行时机检 + 独立单屏盲审 → 冷门开关单测矩阵 → 预检 + pstack 双审 → PR」。

```text
第 0 步：inspect-project + sync-radar（三仓同步 & 30s 十字路口雷达）
   │
   ▼
第 1 步：分流判断
   ├── 需多方案比选 ──► Track A：H5 沙盒 ─► verify-sandbox + audit-runtime ─► 拍板 ─┐
   │                                                                                  │
   └── 方案已定稿 ────────────────────────────────────────────────────────────────────▼
                                                                    Track B：本地全栈实现
   B0 改前历史规则清单 ─► B1 契约 ─► B2 分层 ─► B3 audit-runtime + 独立盲审 ─► B4 开关矩阵+预检
                                                                                      │
                                                                                      ▼
                                                              第 2 步：pstack thermos ─► PR
```

## 默认执行风格与自动并行编排

- **内置严谨交付规范**（无需用户在对话中重复触发）：
  - 回复简洁、直接给事实与验证结果，不虚构未实测的数据或通过状态；
  - 优先复用宿主仓库已有组件与变量，不私加未请求的悬浮栏、说明卡片或兜底兼容层；
  - 改动完成前必须以真实运行产物与实测输出收口，不以「编译通过」替代端到端验收。
- **自动并行节点**（主调度自主并发只读检索与独立检查，减少人工等待）：
  - **开工并行**：`sync-radar.mjs` 与目标模块既有历史规则/入口扫描可并行启动；
  - **交卷并行**：Playwright 运行时机检、Default-FAIL 独立单屏视觉盲审、以及 `pstack` `thermos` 双审可并发执行。

---

## 第 0 步：项目画像 + 30 秒十字路口雷达（P0）

1. **检查或更新 `.ui-delivery.json`**：
   - 若工作区或目标仓缺失 `.ui-delivery.json`（或为 v1），运行：
     ```bash
     node <skill-dir>/scripts/inspect-project.mjs <repo-root> --write
     ```
   - 已有 `.ui-delivery.json` 中的自定义字段（`repos`、`crossroads`、`verifyViewports`、`featureFlagMatrix`、`playwrightPath`）会自动保留。
2. **执行多仓同步与公共页冲突雷达**：
   - 若配置了 `.ui-delivery.json`（含 `repos` 与 `crossroads`），开工前运行：
     ```bash
     node <skill-dir>/scripts/sync-radar.mjs --config <path-to-.ui-delivery.json>
     ```
     需要强制拉取远端时加 `--fetch`；也可直接传 `--repo name=path@upstream --watch keyword`。
   - **向用户汇报 3 点关键事实**：
     1. 前端、后端、本地控制台各自当前分支与落后上游的提交数（若本地台既落后又有未提交改动，先提醒保留本地扩展再同步）；
     2. 近 7 天上游已合并提交与 GitHub Open/Draft PR 中，命中共享十字路口页面（如主页、历史列表、菜单）的变动；
     3. 提醒边界：**雷达仅覆盖远端已合提交与 GitHub PR，同事本机尚未推送的改动需在群内口头对齐。**

---

## 第 1 步：确定性分流

| 条件 | 路径 |
| :--- | :--- |
| 存在 2 个及以上待比选的交互、布局或触发时机，或视觉尚需讨论 | **Track A** |
| 方案已定稿、改动点清晰，可直接进本地主仓搭建与联调 | **Track B**（跳过 HTML） |

不明确时用简短问题向用户确认，不自行猜测大方向。

---

## Track A：H5 方案比选沙盒

以 `<skill-dir>/assets/sandbox-shell.html` 为外壳，输出单文件 HTML 至主仓源码树之外。

- **A1. 视觉基准取自主仓**：从 `.ui-delivery.json` 所列样式表抽取色板、字体、间距、安全区与现役组件结构；只对本次比选部分做差异化；共享公共页面只标出插槽位置，不追随未合入的私人工作台整页魔改。
- **A2. 控制台遵循参考风格**：先读用户参考 H5 的 `<aside class="console">` 密度与粒度；控制台只放操作与状态切换，禁止放入长篇设计说明、优劣对比或教程。
- **A3. 覆盖完整触发链路**：沙盒必须完整跑通 **前置入口 → 方案分叉交互 → 结算与回流主流程**，严禁只放静态单屏。
- **A4. 沙盒验收**：
  1. 静态检查（11 项红线含禁裸 `inset:`、安全区、控制台精简）：`node <skill-dir>/scripts/verify-sandbox.mjs <output.html>`
  2. 多视口/多主题交互机检（推荐）：`node <skill-dir>/scripts/audit-runtime.mjs --url "file://<abs-path>" --themes dark,light --viewports 360x580,390x844 [--steps flow.json] [--report qa.md]`

方案拍板后，归档沙盒结论进入 Track B，沙盒代码不直接迁入主仓。

---

## Track B：本地全栈实现

### B0. 改前历史规则与影响面扫描（砍掉遗留规则返工）

动手修改主仓代码前，先运行自动化扫描或人工排查目标模块：
```bash
node <skill-dir>/scripts/impact-scan.mjs --root <repo-root> --target <kw1,kw2>
```
向用户输出一份极简的 **「历史规则与关联面清单」**（确认后再改）：
- **既有入口与历史横幅/弹窗**（例如中途退出横幅、超时窗口、历史卡片点击区）
- **多角色 / 双座位同步路径**（A 操作后 B 在无刷新状态下如何感知）
- **主题与端侧兼容**（日/夜间主题、小程序只读态、矮屏浏览器高度）
- **后端关联开关与降级态**（只读开关字段与既有限制）
每项标注建议：**保留 / 修改 / 删除**。

### B1. 契约优先

在写 UI 逻辑前，优先于前后端边界定义或更新运行时 Schema（如 Zod）与 TypeScript 类型；不使用 `any`，历史值与异常值在 Schema 边界显式处理。

### B2. 分层约束

严格遵循宿主仓库既有分层：
- **Contract**：Schema、类型与边界校验
- **Controller / State**：状态流转、并发锁、过期响应栅栏与超时清理
- **View**：仅依状态渲染，禁止跨层塞业务分支
- **Style**：作用域隔离，遵守兼容性规则（如禁用未降级的 `inset:`、补齐旧版 WebView 降级类）

### B3. Playwright 自动化机检 + Default-FAIL 独立单屏盲审（P1）

实现并构建后，交卷给用户终检前，AI 必须自己先完成运行时闭环：

1. **运行时多视口机检**：
   - 运行 `<skill-dir>/scripts/audit-runtime.mjs`，覆盖 `360x580`（矮屏手机浏览器）与 `390x844`（标准全屏 App），可配合 `--themes dark,light`、`--steps <flow.json>`、`--no-ellipsis`、`--no-overlap`、`--screenshot-dir` 与 `--report <qa.md>` 导出 Default-FAIL 报告底稿。
   - 必须通过：**0 未捕获 `pageerror`、0 横向溢出（`scrollWidth <= innerWidth`）、0 断图、0 省略号截断、0 元素重叠**。
   - 涉及多人实时协同的流程，必须在无头浏览器开双上下文验证 A/B 双端操作同步与主要页面跳转。
2. **Default-FAIL 独立单屏盲审**：
   - **写代码的 Agent 严禁自审 PASS**。当改动涉及视觉排版、布局或动画时，必须用 `invoke_subagent`（`research` 或独立 `self`）在独立上下文中**逐屏检查真实截图**；
   - 审图默认判 `FAIL`，先剥离测试数据/合法 Mock 差异，对其余视觉错位、遮挡、文字截断按 P0/P1 定级，修到 **0 P0、0 P1** 再交给用户。
3. **可选视觉/动效深度联动**：若当前需求对像素级设计稿还原（分区 SSIM）或复杂交互动效（CDP 关键帧录屏）有强要求，且工作区装有专用视觉 QA Skill（如 `pixel-ui-qa`），可将其作为本步骤的深度增强与独立盲审补充。

### B4. 冷门开关与兜底单测矩阵 + 主仓预检（P2）

- **严禁污染控制台**：后端为可控性新增的低频开关与降级分支（如仅某子模式启用、锁定态、只读态、超时过期、无存储兜底）**一律不往控制台加按钮**。
- **开关与竞态单测矩阵**：列出本次触及的后端开关、降级路径与并发竞态（防连点、过期请求丢弃），核对或补全仓库的表驱动单测与 Schema 校验；凡涉及 UI 布局修复（防重叠、防省略号、点击热区），将对应回归断言沉淀进仓库 `test/`。
- **执行仓库门禁与预检 Skill**：运行 `.ui-delivery.json` 中记录的 `typecheck`、`lint`、`test`、`build`，并读取并执行检测到的 `preflightSkills`（例如项目自带的 PR preflight 清单）。仓库缺失某项门禁时如实注明缺口。

---

## 第 2 步：pstack 合入前评审与发起 PR

1. 调用 `pstack` 的 `thermos` 并行跑 `thermo-nuclear-review`（缺陷/边界/安全/开关泄漏）与 `thermo-nuclear-code-quality-review`（文件体积/复杂度/重复逻辑）。
2. 逐条处理阻塞问题后重跑 B4 门禁，确认用户本地体验满意后（遵循仓库 PR 语言规则）再发起 PR；未要求提交时停在本地验证就绪态。
3. PR 合入后，使用 `<skill-dir>/scripts/log-benchmark.mjs --add ...`（内置路径/邮箱/本地端口脱敏拦截）向 `benchmarks/delivery-log.tsv` 追加记录并自动同步 `BENCHMARKS.md`。

## 硬性约束

- Track A 不篡改主仓既定视觉基线，控制台不写说明性长文。
- Track B 未经用户确认，不得擅自向控制台塞冷门后端开关按钮。
- 写代码的 Agent 不自判视觉通过，严禁未经实际运行即宣称通过。
