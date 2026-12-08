# ui-sandbox-to-pr：AI 前端从方案比选到可合入 PR 的双轨交付流

适用于 **Claude Code**、**OpenAI Codex**、**Cursor** 和 **Antigravity** 的开箱即用 Agent Skill。

很多团队在用 AI 写前端时，最常踩这两个坑：
1. **只会画一次性玩具 HTML**：AI 自己乱改一套配色和布局，画完后研发接手还得从头重写状态机、接口和样式；
2. **往主仓硬塞无法合入的代码**：不讲分层、没有接口契约、不写测试，PR 提上去全是隐蔽 Bug，研发根本不敢 Merge。

**`ui-sandbox-to-pr`** 用一套按需求确定性分流的机制，把这两段彻底打通：
- **Track A（方案比选沙盒）**：交互、UI 或触发时机还没定？先在主仓外生成一个**单文件 H5 沙盒**，强制复用主仓现役 CSS 变量，配一个不啰嗦的**自适应控制台**，把「前置入口 → 方案 A/B/C → 结算回流」完整点通。
- **Track B（本地全栈直出 PR）**：方案已定稿？直接跳过一次性原型，进**本地前后端真环境**联调，用 **契约先行（Zod/TS）+ 严格分层（`contract → controller → ui → css`）+ 回归单测 + PR 门禁**，写出研发几乎不用改就能直接 Merge 的生产代码。

---

## 仓库结构

```text
ui-sandbox-to-pr/
├── SKILL.md                     # 双轨工作流核心指令（中文）
├── assets/
│   └── sandbox-shell.html       # 零依赖双栏 H5 沙盒外壳模板（手机舞台 + 自适应控制台）
├── scripts/
│   ├── inspect-project.mjs      # 零依赖项目自检脚本（自动探测框架、CSS 变量与测试命令）
│   └── verify-sandbox.mjs       # Track A 单文件 H5 沙盒验收脚本（8 项硬检查）
└── README.md
```

---

## 30 秒安装使用

将本仓库克隆到你的 Agent 全局技能目录或项目 `.github/skills/` 目录即可生效：

```bash
# 全局安装（Claude Code / Codex / Antigravity 通用）
git clone https://github.com/sylvialiu-0417/ui-sandbox-to-pr.git ~/.agents/skills/ui-sandbox-to-pr

# 或项目级安装
git clone https://github.com/sylvialiu-0417/ui-sandbox-to-pr.git .github/skills/ui-sandbox-to-pr
```

---

## 快速上手

### 1. 自动扫描任意前端项目（零配置适配）
运行自检脚本，自动识别目标仓库的技术栈、CSS 变量与 `typecheck / lint / test / build` 命令，并生成 `.ui-delivery.json` 锁死 UI 基准：

```bash
node scripts/inspect-project.mjs /你的前端仓库路径 --write
```

### 2. 自动验收生成的 H5 沙盒
生成完 Track A 的单文件 H5 预览页后，跑一遍验收脚本确认格式、视口、控制台控件和触发链都达标：

```bash
node scripts/verify-sandbox.mjs /你的预览页路径/feature-h5-preview.html
```

---

## 核心设计原则
- **严守现役 UI 基准**：AI 生成比选 H5 前先读主仓真实 CSS 变量，只改要讨论的差异点，不乱改整体审美。
- **控制台自适应且克制**：对齐参考 HTML 的风格与颗粒度，按需放开关和触发按钮，拒绝大段废话。
- **定稿即直出生产 PR**：确定的需求直接进本地全栈，用 Zod 契约、分层架构与单测保证可合入性，不浪费工时在废弃原型上。
