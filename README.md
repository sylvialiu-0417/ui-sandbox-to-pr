<div align="center">

# ui-sandbox-to-pr

**面向 AI Agent 的前端双轨交付工作流（v2.1）**

多仓冲突雷达 · H5 比选 / 直落主仓 · Playwright 多主题交互机检 · 开关单测矩阵

[![Validate ui-sandbox-to-pr](https://github.com/sylvialiu-0417/ui-sandbox-to-pr/actions/workflows/validate.yml/badge.svg)](https://github.com/sylvialiu-0417/ui-sandbox-to-pr/actions/workflows/validate.yml)
![Version](https://img.shields.io/badge/version-v2.1-E25A2B?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

[English](./README.en.md) · [在线交互沙盒](https://sylvialiu-0417.github.io/ui-sandbox-to-pr/examples/demo-sandbox.html) · [工作流全景](#工作流全景) · [快速开始](#快速开始) · [实测看板](./BENCHMARKS.md)

</div>

---

## 工作流全景

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/workflow-zh-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="./assets/workflow-zh-light.svg">
    <img alt="ui-sandbox-to-pr v2 工作流全景图" src="./assets/workflow-zh-light.svg" width="100%">
  </picture>
</p>

> [!NOTE]
> **Track A** 用于方案未定时快速出单文件 H5 比选；**方案已定可跳过 HTML**，直走 **Track B** 在本地主仓落地。

---

## 解决什么问题

| 痛点 | 以前（Before） | 现在（After） |
| :--- | :--- | :--- |
| **公共页撞车** | 做到一半才发现别人刚合了代码 | 开工 30s 扫多仓与 Open PR |
| **原型与主仓脱节** | H5 乱改配色布局，过审后重写 | 抽取主仓 CSS 变量，只做增量分叉 |
| **历史规则打架** | 只改眼前文件，遗漏旧弹窗与主题 | B0 先输出「保留/修改/删除」清单 |
| **人肉乒乓返工** | 拿真机反复截图报 Bug | 双视口自动机检 + 独立单屏盲审 |
| **控制台臃肿** | 低频后端开关全塞进控制台 | 禁塞控制台，下沉表驱动单测矩阵 |

---

## 脚本清单

| 脚本 | 核心职责 | 第三方依赖 |
| :--- | :--- | :--- |
| `inspect-project.mjs` | 扫描框架、CSS 变量、Playwright 与仓内预检 Skill | 无 |
| `sync-radar.mjs` | 30s 查多仓落后提交、涉公共页提交与 Open/Draft PR | 无 |
| `verify-sandbox.mjs` | 校验 Track A 单文件 H5 的 8 项自包含结构门禁 | 无 |
| `audit-runtime.mjs` | 多视口实机检查溢出、省略号、坐标重叠与断图 | 复用宿主 `playwright` |

<details>
<summary>展开查看完整目录结构</summary>

```text
ui-sandbox-to-pr/
├── .github/workflows/validate.yml  # CI：Node 22 + 语法 + 脱敏 + 单测
├── plugin.json                     # 多平台 Plugin Manifest（Cursor / Claude / Codex）
├── .claude-plugin/plugin.json
├── .codex-plugin/plugin.json
├── .agents/plugins/marketplace.json
├── README.md / README.en.md        # 中英文文档
├── SKILL.md                        # v2.1 工作流规范与并行编排
├── BENCHMARKS.md                   # 脱敏实测看板（自动聚合）
├── benchmarks/delivery-log.tsv     # 结构化实测记录
├── examples/
│   ├── demo-sandbox.html           # 在线可交互 Track A 沙盒示例
│   └── demo-flow.json              # audit-runtime 交互回放脚本
├── assets/
│   ├── sandbox-shell.html          # Track A 沙盒外壳
│   └── workflow-{zh,en}-{light,dark}.svg
├── scripts/
│   ├── inspect-project.mjs         # 项目画像生成
│   ├── sync-radar.mjs              # 多仓 & 公共页冲突雷达
│   ├── impact-scan.mjs             # B0 影响面 + B4 开关清单扫描
│   ├── verify-sandbox.mjs          # Track A 11 项红线静态检查
│   ├── audit-runtime.mjs           # 多视口/暗亮主题/交互流 QA 与报告导出
│   └── log-benchmark.mjs           # 实测录入（含路径/邮箱/端口脱敏校验）
└── tests/scripts.test.mjs          # 零依赖脚本单测
```

</details>

---

## 快速开始

### 1. 安装（Skill CLI 或原生 Plugin）

```bash
# 方式 A：一行安装为通用 Agent Skill
npx skills add sylvialiu-0417/ui-sandbox-to-pr

# 方式 B：克隆至本地 ~/.agents/skills（兼容 Cursor / Claude Code / Codex 插件清单）
git clone https://github.com/sylvialiu-0417/ui-sandbox-to-pr.git ~/.agents/skills/ui-sandbox-to-pr
```

> 在线体验 Track A 沙盒效果：[Live Demo（GitHub Pages）](https://sylvialiu-0417.github.io/ui-sandbox-to-pr/examples/demo-sandbox.html)

### 2. 常用命令

```bash
# 1) 生成/刷新项目画像（自动保留自定义配置）
node ~/.agents/skills/ui-sandbox-to-pr/scripts/inspect-project.mjs <repo-root> --write

# 2) 开工 30s 多仓与公共页雷达（加 --fetch 先拉远端，加 --skip-gh 离线运行）
node ~/.agents/skills/ui-sandbox-to-pr/scripts/sync-radar.mjs --config .ui-delivery.json

# 3) B0/B4 自动扫描历史影响面与后端开关分支
node ~/.agents/skills/ui-sandbox-to-pr/scripts/impact-scan.mjs --root <repo-root> --target <kw1,kw2>

# 4) Track A 沙盒 11 项静态红线检查
node ~/.agents/skills/ui-sandbox-to-pr/scripts/verify-sandbox.mjs examples/demo-sandbox.html

# 5) Playwright 多视口/暗亮主题交互机检 + Default-FAIL 报告导出
node ~/.agents/skills/ui-sandbox-to-pr/scripts/audit-runtime.mjs \
  --url "file://$(pwd)/examples/demo-sandbox.html" \
  --themes dark,light --viewports 360x580,390x844 \
  --steps examples/demo-flow.json \
  --report /tmp/qa-report.md

# 6) 合入 PR 后追加脱敏实测并自动聚合 BENCHMARKS.md
node ~/.agents/skills/ui-sandbox-to-pr/scripts/log-benchmark.mjs --add \
  --scenario "脱敏交互场景" --rework-rounds 1 --radar-hits 2 --runtime-catches 3
```

> [!TIP]
> **可选深度视觉/动效联动**：常规页面用自带 `audit-runtime.mjs` 秒级闭环；若遇高保真设计稿 SSIM 对账或复杂动效录屏验收，可在 B3 阶段按需配合 [`pixel-ui-qa`](https://github.com/jikefan/pixel-ui-skills) 使用。

<details>
<summary>展开查看 `.ui-delivery.json` 多仓配置与对话触发模板</summary>

**多仓雷达配置示例（`.ui-delivery.json`）**：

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

**对话触发 · Track A（需出 H5 比选）**：

```text
使用 ui-sandbox-to-pr 跑一下 sync-radar，然后走 Track A。
基于主仓现役样式，为 <功能> 生成方案 A / B 比选沙盒并完成验收。
```

**对话触发 · Track B（方案已定，跳过 HTML 直落主仓）**：

```text
使用 ui-sandbox-to-pr，跳过 Track A 直接走 Track B 实现 <需求>。
先做雷达与 B0 历史规则清单，改完按 B3/B4 完成机检、盲审与单测门禁。
```

</details>

### 3. 本地自检与实测记录

```bash
node --check scripts/*.mjs && node --test tests/scripts.test.mjs
```

- 实测交付看板：[BENCHMARKS.md](./BENCHMARKS.md) ｜ 原始明细：[benchmarks/delivery-log.tsv](./benchmarks/delivery-log.tsv)
- 合入前双审可选配 [pstack](https://github.com/michael-denyer/pstack-claude)（`thermos`）；未安装时可用同等独立评审替代。

## License

MIT
