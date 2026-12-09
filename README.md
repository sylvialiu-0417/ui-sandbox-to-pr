<div align="center">

# ui-sandbox-to-pr

**面向 AI Agent 的前端双轨交付工作流（v2）**

多仓冲突雷达 · H5 比选 / 直落主仓 · Playwright 机检盲审 · 开关单测矩阵

[![Validate ui-sandbox-to-pr](https://github.com/sylvialiu-0417/ui-sandbox-to-pr/actions/workflows/validate.yml/badge.svg)](https://github.com/sylvialiu-0417/ui-sandbox-to-pr/actions/workflows/validate.yml)
![Version](https://img.shields.io/badge/version-v2.0-E25A2B?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

[English](./README.en.md) · [工作流全景](#工作流全景) · [解决什么问题](#解决什么问题) · [快速开始](#快速开始) · [实测看板](./BENCHMARKS.md)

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
├── .github/workflows/validate.yml  # CI：语法检查与 node:test 单测
├── README.md / README.en.md        # 中英文文档
├── SKILL.md                        # v2 工作流规范与并行编排
├── BENCHMARKS.md                   # 脱敏实测看板
├── benchmarks/delivery-log.tsv     # 结构化实测记录
├── assets/
│   ├── sandbox-shell.html          # Track A 沙盒外壳
│   └── workflow-{zh,en}-{light,dark}.svg
├── scripts/
│   ├── inspect-project.mjs
│   ├── sync-radar.mjs
│   ├── verify-sandbox.mjs
│   └── audit-runtime.mjs
└── tests/scripts.test.mjs          # 零依赖脚本单测
```

</details>

---

## 快速开始

### 1. 安装 Skill

```bash
git clone https://github.com/sylvialiu-0417/ui-sandbox-to-pr.git ~/.agents/skills/ui-sandbox-to-pr
```

### 2. 常用命令

```bash
# 1) 生成/刷新项目画像（自动保留自定义配置）
node ~/.agents/skills/ui-sandbox-to-pr/scripts/inspect-project.mjs <repo-root> --write

# 2) 开工 30s 多仓与公共页雷达（加 --fetch 先拉远端，加 --skip-gh 离线运行）
node ~/.agents/skills/ui-sandbox-to-pr/scripts/sync-radar.mjs --config .ui-delivery.json

# 3) Track A 沙盒检查
node ~/.agents/skills/ui-sandbox-to-pr/scripts/verify-sandbox.mjs <sandbox.html>

# 4) Playwright 多视口机检（矮屏 360x580 + 全屏 390x844）
node ~/.agents/skills/ui-sandbox-to-pr/scripts/audit-runtime.mjs \
  --url "http://127.0.0.1:3000" \
  --viewports 360x580,390x844 \
  --no-ellipsis ".banner-sub" \
  --no-overlap ".top-nav:.stage-title"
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
