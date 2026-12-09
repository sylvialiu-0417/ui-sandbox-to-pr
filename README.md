<div align="center">

# ui-sandbox-to-pr

**面向 AI Agent 的前端双轨交付工作流（v2）**

从三仓冲突雷达、H5 方案比选沙盒，到 Playwright 多视口机检与可合入的高质量 PR。

[![Validate ui-sandbox-to-pr](https://github.com/sylvialiu-0417/ui-sandbox-to-pr/actions/workflows/validate.yml/badge.svg)](https://github.com/sylvialiu-0417/ui-sandbox-to-pr/actions/workflows/validate.yml)
![Version](https://img.shields.io/badge/version-v2.0-E25A2B?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![Agents](https://img.shields.io/badge/Agents-Claude%20Code%20%7C%20Codex%20%7C%20Cursor%20%7C%20Antigravity-1F2937?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

[English](./README.en.md) · [核心痛点对照](#解决什么问题) · [工作流全景](#工作流全景) · [脚本清单](#四大脚本与目录结构) · [快速开始](#快速开始) · [实测数据看板](./BENCHMARKS.md)

</div>

---

在 AI 辅助前端交付中，最消耗精力的往往不是“写不出来”，而是**需求探索期和主仓落地期之间的反复摩擦**：原型脱节、公共页默默撞车、真机视口被截断、以及人肉当 QA 反复返工。

`ui-sandbox-to-pr` 把交互确定性不同的需求分流处理，并在开工前、落仓前、提 PR 前设下可重复运行的确定性门禁。

---

## 解决什么问题

| 常见返工痛点 | 传统做法（Before） | `ui-sandbox-to-pr` v2（After） |
| :--- | :--- | :--- |
| **公共页信息盲区** | 别人合了 PR 或在改同一页面，做到一半才发现撞车 | 第 0 步 `sync-radar.mjs` 30 秒扫清多仓落后提交、涉公共页提交与 Open/Draft PR |
| **原型与主仓脱节** | H5 沙盒自由发挥配色、排版与私加控件，过审后全部重写 | `inspect-project.mjs` 抽取主仓现役 CSS 变量与结构，只对差异化方案分叉 |
| **历史规则打架** | 只改眼前文件，忽略旧横幅、多端同步与主题差异 | **B0 历史规则与影响面清单**先列出「保留 / 修改 / 删除」再动代码 |
| **人肉多轮乒乓返工** | 人眼拿真机点完截图报 Bug，AI 修一轮再冒新问题 | `audit-runtime.mjs` 跑通 `360x580`/`390x844` 机检 + 独立单屏 Default-FAIL 盲审 |
| **冷门开关塞爆控制台** | 后端可控开关与降级态全往控制台堆按钮，越维护越重 | 严禁污染控制台；低频开关与竞态收敛到表驱动单测矩阵与 Schema 校验 |

---

## 工作流全景

```mermaid
flowchart TD
    S0["第 0 步: inspect-project + sync-radar<br/>项目画像与多仓 30s 冲突雷达"] --> S1{"第 1 步: 需求确定性分流"}
    S1 -->|"方案未定 / 需多版比选"| TA["Track A: H5 单文件比选沙盒"]
    TA --> TA_QA["verify-sandbox + audit-runtime 验收"]
    TA_QA -->|"方案拍板"| TB0
    S1 -->|"方案已定 / 直落主仓"| TB0["Track B · B0: 改前历史规则与影响面清单"]
    TB0 --> TB1["B1 契约优先 (Schema/Types) + B2 分层实现"]
    TB1 --> TB3["B3 Playwright 多视口机检 + 独立单屏 Default-FAIL 盲审"]
    TB3 --> TB4["B4 开关单测矩阵 + 仓库静态门禁与预检 Skill"]
    TB4 --> S2["第 2 步: pstack thermos 双审 → 发起 PR"]
    S2 --> LOG["PR 合入 → 追加脱敏记录至 benchmarks/delivery-log.tsv"]
```

---

## 四大脚本与目录结构

```text
ui-sandbox-to-pr/
├── .github/workflows/
│   └── validate.yml            # CI 自动校验：语法检查与 node:test 单测
├── README.md                   # 中文主文档
├── README.en.md                # 英文镜像文档
├── SKILL.md                    # v2 核心工作流规范（含 Track A/B 与自动并行编排）
├── BENCHMARKS.md               # 脱敏实测看板与记录规范
├── benchmarks/
│   └── delivery-log.tsv        # 结构化交付指标明细表
├── assets/
│   └── sandbox-shell.html      # Track A 沙盒外壳：手机预览区 + 轻量控制台
├── scripts/
│   ├── inspect-project.mjs     # 项目画像 v2：栈、Token、分层、Playwright 与预检 Skill 探测
│   ├── sync-radar.mjs          # 多仓同步与十字路口雷达（落后提交 / 公共页历史 / Open & Draft PR）
│   ├── verify-sandbox.mjs      # Track A 沙盒 8 项结构与自包含静态校验
│   └── audit-runtime.mjs       # Playwright 多视口运行时机检（溢出/省略号/重叠/断图/截图）
└── tests/
    └── scripts.test.mjs        # 零第三方依赖单测套件（node:test）
```

除 `audit-runtime.mjs` 按需动态加载宿主项目中的 `playwright` 外，其余脚本**零第三方依赖**，Node.js 18+ 即可运行。

---

## 快速开始

### 1. 安装 Skill

```bash
# 全局安装（从 GitHub 克隆到通用 Agent Skills 目录）
git clone https://github.com/sylvialiu-0417/ui-sandbox-to-pr.git ~/.agents/skills/ui-sandbox-to-pr

# 或项目级软链调试
ln -sfn /path/to/ui-sandbox-to-pr ~/.agents/skills/ui-sandbox-to-pr
```

> 合入前双审可选依赖 [pstack](https://github.com/michael-denyer/pstack-claude)；未安装时可在对话中用同范围的独立评审替代。

### 2. 建立项目画像 & 配置多仓雷达

首次在某仓库使用时生成 `.ui-delivery.json`：

```bash
node ~/.agents/skills/ui-sandbox-to-pr/scripts/inspect-project.mjs <repo-root> --write
```

若需要跨多个关联仓库（如前端、后端、本地控制台）监听公共页面碰撞，可在工作区根目录配置 `.ui-delivery.json`：

```json
{
  "version": 2,
  "repos": [
    { "name": "frontend", "path": "./frontend-repo", "upstream": "origin/main" },
    { "name": "backend", "path": "./backend-repo", "upstream": "origin/main" }
  ],
  "crossroads": ["Header.tsx", "companion-view.ts", "history-dialog"],
  "verifyViewports": ["360x580", "390x844"]
}
```

开工前 30 秒扫描一次当前态势：

```bash
node ~/.agents/skills/ui-sandbox-to-pr/scripts/sync-radar.mjs --config .ui-delivery.json
# 需要先拉取远端时追加 --fetch；离线环境可追加 --skip-gh
```

### 3. 验收 Track A 沙盒与 Playwright 运行时机检

```bash
# Track A 单文件 H5 静态结构检查
node ~/.agents/skills/ui-sandbox-to-pr/scripts/verify-sandbox.mjs <sandbox.html>

# 多视口运行时机检（支持本地开发服务或 file:// 静态页）
node ~/.agents/skills/ui-sandbox-to-pr/scripts/audit-runtime.mjs \
  --url "http://127.0.0.1:3000" \
  --viewports 360x580,390x844 \
  --no-ellipsis ".banner-sub" \
  --no-overlap ".top-nav:.stage-title" \
  --screenshot-dir /tmp/ui-audit
```

> **可选联动（高保真视觉 / 复杂动效还原）**：常规功能开发使用自带的零依赖 `audit-runtime.mjs` 即可快速闭环；若遇到严格设计稿像素对账（SSIM 三联热力图）或物理动效关键帧录屏验收，可在 B3 阶段按需联动专用视觉 QA Skill（如 [`pixel-ui-qa`](https://github.com/jikefan/pixel-ui-skills)）。

### 4. 本地自检

```bash
node --check scripts/*.mjs
node --test tests/scripts.test.mjs
```

### 5. 在对话中直接触发

- **走 Track A（方案未定、需要出 H5 比选）**：
  ```text
  使用 ui-sandbox-to-pr 跑一下 sync-radar，然后走 Track A。
  基于当前主仓现役样式，为 <功能> 生成方案 A / B 比选沙盒并完成脚本验收。
  ```
- **走 Track B（方案已定、跳过 HTML 直落主仓）**：
  ```text
  使用 ui-sandbox-to-pr，跳过 Track A 直接走 Track B 实现 <需求>。
  先做三仓雷达与 B0 历史规则清单，改完后按 B3/B4 完成多视口机检、盲审与单测门禁。
  ```

---

## 实测数据看板

持续记录真实需求在不同路径下的人工返工轮次、雷达预警次数、Playwright 机检拦截缺陷数及 PR 合入表现：

- 查看可视化看板：[BENCHMARKS.md](./BENCHMARKS.md)
- 追加/分析明细数据：[benchmarks/delivery-log.tsv](./benchmarks/delivery-log.tsv)

---

## 设计原则

- **视觉基准取自主仓**：沙盒与增量界面只对待比选/改动部分做差异化，不凭印象另起炉灶。
- **控制台只承载操作与状态**：不在比选控制台塞说明性长文，不把低频后端开关塞进本地控制台。
- **先机检盲审，再交付终检**：写代码的 Agent 不自判视觉通过，把低级视口缺陷挡在给人看之前。
- **实测数据驱动迭代**：每个踩过的布局与状态坑都沉淀进自动化断言和实测记录表。

## License

MIT
