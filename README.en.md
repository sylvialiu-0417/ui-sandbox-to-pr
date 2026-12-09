<div align="center">

# ui-sandbox-to-pr

**Dual-Track Frontend Delivery Workflow for AI Coding Agents (v2)**

Multi-Repo Radar · H5 Sandbox / Direct Landing · Playwright Runtime QA · Switch Matrix

[![Validate ui-sandbox-to-pr](https://github.com/sylvialiu-0417/ui-sandbox-to-pr/actions/workflows/validate.yml/badge.svg)](https://github.com/sylvialiu-0417/ui-sandbox-to-pr/actions/workflows/validate.yml)
![Version](https://img.shields.io/badge/version-v2.0-E25A2B?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

[中文](./README.md) · [Workflow](#workflow) · [Why This Exists](#why-this-exists) · [Quick Start](#quick-start) · [Benchmarks](./BENCHMARKS.md)

</div>

---

## Workflow

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/workflow-en-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="./assets/workflow-en-light.svg">
    <img alt="ui-sandbox-to-pr v2 workflow diagram" src="./assets/workflow-en-light.svg" width="100%">
  </picture>
</p>

> [!NOTE]
> Use **Track A** when UX options are still open; skip HTML and go straight to **Track B** when the design is already locked.

---

## Why This Exists

| Friction Point | Before | `ui-sandbox-to-pr` v2 (After) |
| :--- | :--- | :--- |
| **Shared-page collisions** | Conflicts surface mid-flight | 30s radar scans upstream & Open PRs |
| **Prototype drift** | Sandboxes invent custom styles | Extracts host CSS tokens automatically |
| **Legacy rule bugs** | Edits miss old banners & themes | B0 Keep/Modify/Remove audit first |
| **Manual QA ping-pong** | Repeated phone screenshots & fixes | Auto viewport QA + Default-FAIL blind review |
| **Bloated consoles** | Rare flags pile into debug UI | Flags banned from consoles; tested in matrices |

---

## Scripts

| Script | Responsibility | External Deps |
| :--- | :--- | :--- |
| `inspect-project.mjs` | Profiles stack, CSS tokens, Playwright & preflight skills | None |
| `sync-radar.mjs` | Checks ahead/behind counts, dirty state & PR collisions | None |
| `verify-sandbox.mjs` | Runs 8 static self-containment checks on Track A H5 | None |
| `audit-runtime.mjs` | Audits mobile overflow, ellipsis, overlaps & broken imgs | Host `playwright` |

<details>
<summary>Expand full repository layout</summary>

```text
ui-sandbox-to-pr/
├── .github/workflows/validate.yml  # CI: syntax check & node:test suite
├── README.md / README.en.md        # Chinese & English docs
├── SKILL.md                        # v2 rules & parallel orchestration
├── BENCHMARKS.md                   # Desensitized delivery dashboard
├── benchmarks/delivery-log.tsv     # Structured per-delivery log
├── assets/
│   ├── sandbox-shell.html          # Track A single-file shell
│   └── workflow-{zh,en}-{light,dark}.svg
├── scripts/
│   ├── inspect-project.mjs
│   ├── sync-radar.mjs
│   ├── verify-sandbox.mjs
│   └── audit-runtime.mjs
└── tests/scripts.test.mjs          # Zero-dependency unit tests
```

</details>

---

## Quick Start

### 1. Install

```bash
git clone https://github.com/sylvialiu-0417/ui-sandbox-to-pr.git ~/.agents/skills/ui-sandbox-to-pr
```

### 2. Core Commands

```bash
# 1) Generate/refresh project profile (preserves custom fields)
node ~/.agents/skills/ui-sandbox-to-pr/scripts/inspect-project.mjs <repo-root> --write

# 2) Run 30s multi-repo & crossroads radar (add --fetch or --skip-gh as needed)
node ~/.agents/skills/ui-sandbox-to-pr/scripts/sync-radar.mjs --config .ui-delivery.json

# 3) Validate Track A sandbox
node ~/.agents/skills/ui-sandbox-to-pr/scripts/verify-sandbox.mjs <sandbox.html>

# 4) Run multi-viewport Playwright runtime QA (360x580 + 390x844)
node ~/.agents/skills/ui-sandbox-to-pr/scripts/audit-runtime.mjs \
  --url "http://127.0.0.1:3000" \
  --viewports 360x580,390x844 \
  --no-ellipsis ".banner-sub" \
  --no-overlap ".top-nav:.stage-title"
```

> [!TIP]
> **Optional Pixel/Motion Interop**: Pair Step B3 with a dedicated pixel/keyframe QA skill such as [`pixel-ui-qa`](https://github.com/jikefan/pixel-ui-skills) when strict design-replica SSIM heatmaps or physics motion recordings are needed.

<details>
<summary>Expand `.ui-delivery.json` multi-repo example & agent prompt templates</summary>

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

**Track A (open UX options)**:

```text
Use ui-sandbox-to-pr to run sync-radar, then take Track A.
Build a multi-option H5 sandbox from active host styles and verify it.
```

**Track B (locked spec, skip HTML)**:

```text
Use ui-sandbox-to-pr, skip Track A and implement <feature> on Track B.
Start with sync-radar + B0 legacy audit, then pass B3/B4 checks before PR.
```

</details>

### 3. Self-Check & Benchmarks

```bash
node --check scripts/*.mjs && node --test tests/scripts.test.mjs
```

- Delivery benchmark dashboard: [BENCHMARKS.md](./BENCHMARKS.md) · Raw TSV: [benchmarks/delivery-log.tsv](./benchmarks/delivery-log.tsv)
- Pre-PR dual review optionally integrates with [pstack](https://github.com/michael-denyer/pstack-claude) (`thermos`).

## License

MIT
