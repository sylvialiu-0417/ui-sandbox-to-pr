# ui-sandbox-to-pr

**前端需求的双轨交付工作流：从 H5 方案比选到可合入的 PR。**

适用于 Claude Code、OpenAI Codex、Cursor 与 Antigravity 的 Agent Skill。

---

## 解决的问题

在 AI 辅助的前端开发中，有两类常见的返工来源：

- **原型无法复用**：AI 生成的预览页自行定义了配色与布局，与主仓样式脱节；评审通过后，工程侧仍需重写状态管理、接口对接与样式。
- **实现无法合入**：直接在主仓生成的代码缺少接口契约、分层与测试，评审成本高于重写成本。

本工作流按需求的确定性分流，并为两条路径设置统一的验收与评审出口。

## 工作流

```text
inspect-project ─► 分流判断 ─┬─► Track A：H5 沙盒 ─► verify-sandbox ─► 方案拍板 ─┐
                             │                                                      │
                             └─► Track B：本地全栈实现 ◄────────────────────────────┘
                                        │
                                        ▼
                           回归测试 + typecheck / lint / build
                                        │
                                        ▼
                              pstack 双审（thermos）
                                        │
                                        ▼
                                     发起 PR
```

| 阶段 | 适用场景 | 产出 |
| :--- | :--- | :--- |
| **Track A · 方案比选** | 交互、布局或触发时机未定 | 基于主仓样式的单文件 H5 沙盒，含自适应控制台与完整触发链路 |
| **Track B · 本地实现** | 方案已定或改动清晰 | 契约优先、分层清晰、带回归测试的代码改动 |
| **合入前评审** | 两条路径的共同出口 | 通过 pstack `thermos` 双审（缺陷与安全 / 可维护性）后发起 PR |

## 仓库结构

```text
ui-sandbox-to-pr/
├── SKILL.md                    # 工作流定义
├── assets/
│   └── sandbox-shell.html      # H5 沙盒外壳：手机预览区 + 控制台
└── scripts/
    ├── inspect-project.mjs     # 项目画像：框架、样式变量、分层与检查命令
    └── verify-sandbox.mjs      # 沙盒验收：8 项结构与自包含检查
```

两个脚本均无第三方依赖，Node.js 18+ 即可运行。

## 安装

```bash
# 全局安装
git clone https://github.com/sylvialiu-0417/ui-sandbox-to-pr.git ~/.agents/skills/ui-sandbox-to-pr

# 项目级安装
git clone https://github.com/sylvialiu-0417/ui-sandbox-to-pr.git .github/skills/ui-sandbox-to-pr
```

合入前评审依赖 [pstack](https://github.com/michael-denyer/pstack-claude)。未安装时，可用同等范围的其他评审方式替代。

## 使用

**生成项目画像**（每个仓库首次使用时运行一次）：

```bash
node scripts/inspect-project.mjs <repo-root> --write
```

输出 `.ui-delivery.json`，记录框架、样式源文件、分层目录与可用的检查命令，供后续步骤读取。

**验收 H5 沙盒**：

```bash
node scripts/verify-sandbox.mjs <sandbox.html>
```

检查视口声明、横向溢出防护、控制台、方案切换、触发控件、状态指示、单文件自包含及残留占位符。

**在对话中调用**：

```text
使用 ui-sandbox-to-pr，走 Track A。基于 <主仓页面路径> 的现役样式，
参考 <已有 H5 路径> 的控制台风格，为 <功能> 生成方案 A / B 的比选沙盒。
```

## 设计原则

- **视觉基准取自主仓**：沙盒只对待比选的部分做差异化，其余沿用现役样式。
- **控制台只承载操作与状态**：信息密度与参考页保持一致，说明性内容不进入控制台。
- **原型与实现分离**：沙盒用于决策，决策结论进入 Track B，沙盒代码不迁入主仓。
- **统一出口**：任何改动在发起 PR 前都经过自动化门禁与 pstack 双审。

## License

MIT
