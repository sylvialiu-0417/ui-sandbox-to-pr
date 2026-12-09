<div align="center">

# ui-sandbox-to-pr

**Dual-Track Frontend Delivery Workflow for AI Coding Agents (v2)**

From multi-repo crossroads radar and single-file H5 sandboxes to Playwright viewport audits and clean, review-ready PRs.

[![Validate ui-sandbox-to-pr](https://github.com/sylvialiu-0417/ui-sandbox-to-pr/actions/workflows/validate.yml/badge.svg)](https://github.com/sylvialiu-0417/ui-sandbox-to-pr/actions/workflows/validate.yml)
![Version](https://img.shields.io/badge/version-v2.0-E25A2B?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![Agents](https://img.shields.io/badge/Agents-Claude%20Code%20%7C%20Codex%20%7C%20Cursor%20%7C%20Antigravity-1F2937?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

[中文](./README.md) · [Why This Exists](#why-this-exists) · [Workflow](#workflow) · [Scripts](#scripts--structure) · [Quick Start](#quick-start) · [Benchmarks](./BENCHMARKS.md)

</div>

---

In AI-assisted frontend delivery, most wasted time does not come from writing initial code—it comes from **friction between exploration and production landing**: prototypes drift from active themes, shared surfaces silently collide across branches, mobile viewports truncate or overlap, and humans end up acting as manual QA.

`ui-sandbox-to-pr` routes each feature by uncertainty and places deterministic gates before coding, before handoff, and before opening a PR.

---

## Why This Exists

| Common Rework Trap | Traditional Flow (Before) | `ui-sandbox-to-pr` v2 (After) |
| :--- | :--- | :--- |
| **Shared-page blind spots** | Teammates merge or edit the same shared screen; conflicts surface halfway through | Step 0 `sync-radar.mjs` scans upstream commits, Open/Draft PRs, and stale workbenches in 30s |
| **Prototype-to-prod drift** | H5 sandboxes invent new colors/layouts/chrome, forcing a rewrite after sign-off | `inspect-project.mjs` extracts active CSS variables & structure; sandboxes fork only what differs |
| **Legacy rule collisions** | Edits focus only on the target file, breaking old banners, multi-seat sync, or light/dark themes | **B0 Impact & Legacy Audit** lists Keep / Modify / Remove rules before writing code |
| **Manual mobile QA ping-pong** | Engineers/PMs test on phones, send screenshots, and repeat 3–5 rounds | `audit-runtime.mjs` checks `360x580`/`390x844` overflow, ellipsis, overlaps & broken images + independent blind review |
| **Bloated debug consoles** | Rare backend switches & fallbacks pile up as buttons inside local consoles | Low-frequency switches are forbidden in consoles and covered via table-driven unit test matrices & schemas |

---

## Workflow

```mermaid
flowchart TD
    S0["Step 0: inspect-project + sync-radar<br/>Project Profile & 30s Crossroads Radar"] --> S1{"Step 1: Uncertainty Routing"}
    S1 -->|"Open UX / Multi-Option Review"| TA["Track A: Single-File H5 Sandbox"]
    TA --> TA_QA["verify-sandbox + audit-runtime Checks"]
    TA_QA -->|"Option Approved"| TB0
    S1 -->|"Confirmed Spec / Direct Implementation"| TB0["Track B · B0: Legacy Rule & Impact Checklist"]
    TB0 --> TB1["B1 Contract-First (Schema/Types) + B2 Layered Code"]
    TB1 --> TB3["B3 Playwright Multi-Viewport Audit + Default-FAIL Blind Review"]
    TB3 --> TB4["B4 Switch Matrix Unit Tests + Repo Checks & Preflight Skill"]
    TB4 --> S2["Step 2: pstack thermos Dual Review → Open PR"]
    S2 --> LOG["PR Merged → Append Desensitized Entry to benchmarks/delivery-log.tsv"]
```

---

## Scripts & Structure

```text
ui-sandbox-to-pr/
├── .github/workflows/
│   └── validate.yml            # CI: syntax check & node:test unit suite
├── SKILL.md                    # v2 workflow rules, constraints & parallel orchestration
├── BENCHMARKS.md               # Desensitized empirical delivery dashboard
├── benchmarks/
│   └── delivery-log.tsv        # Structured per-delivery metrics log
├── assets/
│   └── sandbox-shell.html      # Track A single-file shell (device frame + minimal console)
├── scripts/
│   ├── inspect-project.mjs     # v2 project profiler (stack, tokens, layers, Playwright, preflight skills)
│   ├── sync-radar.mjs          # Multi-repo sync & shared crossroads collision radar
│   ├── verify-sandbox.mjs      # Track A 8-point static self-contained validator
│   └── audit-runtime.mjs       # Playwright multi-viewport runtime QA auditor
└── tests/
    └── scripts.test.mjs        # Zero-dependency unit tests (node:test)
```

All scripts run on Node.js 18+ with zero external dependencies (`audit-runtime.mjs` dynamically loads Playwright from the host repository only when invoked).

---

## Quick Start

### 1. Install

```bash
# Global install
git clone https://github.com/sylvialiu-0417/ui-sandbox-to-pr.git ~/.agents/skills/ui-sandbox-to-pr

# Or symlink a local checkout
ln -sfn /path/to/ui-sandbox-to-pr ~/.agents/skills/ui-sandbox-to-pr
```

> Pre-PR dual review optionally integrates with [pstack](https://github.com/michael-denyer/pstack-claude) (`thermos`). Without it, substitute an equivalent independent code/security review.

### 2. Profile Repo & Configure Multi-Repo Radar

```bash
node ~/.agents/skills/ui-sandbox-to-pr/scripts/inspect-project.mjs <repo-root> --write
```

Run the 30-second radar before starting work:

```bash
node ~/.agents/skills/ui-sandbox-to-pr/scripts/sync-radar.mjs --config .ui-delivery.json
# Add --fetch to update remote refs first; add --skip-gh for offline runs
```

### 3. Validate Sandboxes & Runtime Viewports

```bash
# Track A static sandbox check
node ~/.agents/skills/ui-sandbox-to-pr/scripts/verify-sandbox.mjs <sandbox.html>

# Multi-viewport Playwright check (short mobile + full-screen mobile)
node ~/.agents/skills/ui-sandbox-to-pr/scripts/audit-runtime.mjs \
  --url "http://127.0.0.1:3000" \
  --viewports 360x580,390x844 \
  --no-ellipsis ".banner-sub" \
  --no-overlap ".top-nav:.stage-title" \
  --screenshot-dir /tmp/ui-audit
```

> **Optional Companion Interop**: For tasks requiring pixel-level SSIM diffs or high-precision physics/motion keyframe audits (e.g. interactive animations or design replicas), pair Step B3 with a dedicated pixel QA skill such as [`pixel-ui-qa`](https://github.com/jikefan/pixel-ui-skills).

### 4. Local Self-Check

```bash
node --check scripts/*.mjs
node --test tests/scripts.test.mjs
```

---

## Empirical Delivery Benchmarks

Tracks real-world rework rounds, radar catches, Playwright runtime catches, blind-review exit states, switch-matrix coverage, and PR outcomes across deliveries:

- Dashboard & guide: [BENCHMARKS.md](./BENCHMARKS.md)
- Structured log: [benchmarks/delivery-log.tsv](./benchmarks/delivery-log.tsv)

---

## Design Principles

- **Visual baseline from the host repo**: prototypes and incremental UI reuse production tokens and layouts rather than inventing ad-hoc styles.
- **Keep consoles lean**: comparison consoles hold controls and state only; rare backend switches belong in unit-test matrices, not UI consoles.
- **Verify in real runtimes before human review**: coding agents never self-certify visual pass without Playwright checks and independent blind review.
- **Turn every regression into a permanent guardrail**: each layout or state bug caught in delivery becomes an automated check and a benchmark row.

## License

MIT
