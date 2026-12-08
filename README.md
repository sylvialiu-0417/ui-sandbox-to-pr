# uncertainty-routed-frontend

A two-track AI frontend delivery skill for **Claude Code**, **OpenAI Codex**, **Cursor**, and **Antigravity**.

Most AI frontend workflows fall into one of two traps:
1. Generating throwaway static HTML prototypes with invented aesthetics that engineers still have to rewrite from scratch.
2. Pushing unlayered, untyped, untested "vibe-coded" diffs straight into the production repo.

**`uncertainty-routed-frontend`** routes work by requirement uncertainty so you get the best of both worlds:
- **Track A (Exploratory)**: When UX, trigger timing, or layout is undecided, build a **single-file H5 sandbox** outside the main repo—grounded in your actual production CSS tokens, wired with an adaptive side console, and runnable end-to-end from pre-trigger entry to post-trigger settlement.
- **Track B (Confirmed)**: Once the spec is settled (or clear from day one), skip throwaway HTML and build directly in your **local full-stack environment** with contract-first schemas (Zod/TS), strict layering (`contract -> controller -> ui -> css`), regression tests, and pre-merge gates.

---

## Repository Layout

```text
uncertainty-routed-frontend/
├── SKILL.md                     # Core two-track agent instructions
├── assets/
│   └── sandbox-shell.html       # Zero-dependency dual-pane H5 sandbox template
├── scripts/
│   ├── inspect-project.mjs      # Auto-discovers framework, CSS tokens & scripts
│   └── verify-sandbox.mjs       # Validates generated H5 sandboxes before handoff
└── README.md
```

---

## 30-Second Install

Clone or copy this folder into your agent's global or project skills directory:

```bash
# Global (Claude Code / Codex / Antigravity)
git clone https://github.com/sylvialiu-0417/uncertainty-routed-frontend.git ~/.agents/skills/uncertainty-routed-frontend

# Or project-local (.github/skills or .agents/skills)
git clone https://github.com/sylvialiu-0417/uncertainty-routed-frontend.git .github/skills/uncertainty-routed-frontend
```

---

## Quick Start

### 1. Auto-inspect any frontend repo (zero config)
Run the inspector to generate `.ui-delivery.json` with your repo's detected framework, stylesheet token sources, layering paths, and verification commands:

```bash
node scripts/inspect-project.mjs /path/to/your/frontend-repo --write
```

### 2. Verify a generated Track A H5 sandbox
Before reviewing or sharing a generated single-file H5 preview:

```bash
node scripts/verify-sandbox.mjs /path/to/feature-h5-preview.html
```

It checks that the sandbox is self-contained, mobile-viewport safe (`overflow-x: hidden`), includes interactive option switching + trigger controls + status readout, and has no leftover placeholders.

---

## Design Principles
- **Production-Grounded UI**: Track A never invents random gradients or generic layouts—it reads your real CSS variables and component structure first.
- **Adaptive, Action-Oriented Console**: No bloated PRD essays in the side panel—just clean option switches, real trigger buttons, and concise status readouts.
- **Zero-Waste Transition**: Decided specs go straight to local full-stack (`contract -> controller -> ui -> css`) with regression tests and static checks, producing PRs engineers can merge without rewrites.
