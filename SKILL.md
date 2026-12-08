---
name: uncertainty-routed-frontend
description: >-
  Two-track AI frontend delivery workflow routed by requirement uncertainty.
  Use when designing or building frontend features: Track A builds
  production-grounded, full-trigger-chain single-file H5 previews with an
  adaptive console when UX or flows are undecided; Track B skips throwaway
  prototypes and builds directly in local full-stack with contract-first
  schemas, strict layering, tests, and pre-merge gates once settled.
---

# Uncertainty-Routed Frontend Delivery

Route every frontend task into **Track A** or **Track B** based on requirement
uncertainty before writing code. Never waste production repo effort on
undecided UX, and never build throwaway prototypes for settled requirements.

## Step 0: Auto-Discover Project Profile (Zero-Config)

Before starting Track A or Track B in a repository:
1. Check for `.ui-delivery.json` in the target repo root.
2. If missing, run:
   ```bash
   node <skill-dir>/scripts/inspect-project.mjs <repo-root> --write
   ```
   This detects the framework, stylesheet/token sources, layering directories,
   and `typecheck` / `lint` / `test` / `build` commands automatically, with
   graceful fallbacks for minimal repos.

## Step 1: Route by Uncertainty

- **Track A (Exploratory — UX, trigger timing, or layout is undecided)**:
  Multiple options need visual/interactive comparison before touching the main
  repo. Output a standalone single-file HTML sandbox outside the main source tree
  (e.g., `<feature>-h5-preview.html`).
- **Track B (Confirmed — spec is settled or fast to build directly)**:
  Skip standalone H5. Implement directly in the local full-stack + console
  environment so every iteration converges toward a merge-ready PR.

---

## Track A: Production-Grounded H5 Option Sandbox

When generating a standalone H5 preview, start from
`<skill-dir>/assets/sandbox-shell.html` and **strictly enforce all four rules**:

### 1. Ground UI in Existing Production Code (No Freehand Redesign)
- **Read first**: Inspect the active stylesheets and component markup listed in
  `.ui-delivery.json` (CSS custom properties, theme tokens, safe-area rules,
  headers/footers, and card containers).
- **Clone the shell**: Inject the production colors, typography, spacing, and
  border radii into the sandbox `:root` tokens.
- **Diff-only variation**: Only vary the specific interaction, layout, or
  trigger behavior under debate. **Never** invent generic AI aesthetics or
  unrequested visual overhauls.

### 2. Align Console Style & Keep Controls Adaptive
- If a reference H5 file is provided, inspect its console (`<aside class="console">`)
  structure, visual density, and copy granularity first, and match that style.
- Adapt option toggles, sub-controls, trigger buttons, and status readouts to
  the exact needs of the feature under review.
- **No bloat**: Never inject long PRD paragraphs, design-rationale essays,
  pros/cons tables, or redundant step-by-step tutorial cards into the console.
  Keep controls crisp and action-oriented.

### 3. Render the Full Trigger-to-Settlement Chain
- **Never render an isolated modal or static screen.**
- Wire the console triggers and stage interactions so reviewers can click
  through the complete flow:
  1. **Pre-trigger entry**: How the user enters from the existing main screen.
  2. **Decision fork (Option A / B / C)**: Interactive switching between
     competing UX or trigger proposals.
  3. **Post-trigger settlement / return**: How the action completes and returns
     to the main flow.

### 4. Isolate, Verify & Dispose
- Output one self-contained HTML file outside the production source tree.
- Before handing off to the user, run:
  ```bash
  node <skill-dir>/scripts/verify-sandbox.mjs <output-html-path>
  ```
- Fix any reported issues. Once the team picks an option, archive/discard the
  sandbox and carry only the decision into Track B.

---

## Track B: Local Full-Stack to Merge-Ready PR

Once the design is confirmed (either directly or after Track A):

### 1. Contract-First Boundaries
- Define or update runtime schemas and types (e.g., Zod schemas / TypeScript
  interfaces) at the frontend-backend boundary **before** writing UI logic.
- Never use `any` or guess unverified backend payload fields. Handle legacy or
  unexpected values explicitly at the schema boundary.

### 2. Strict Layering
Keep responsibilities cleanly separated to match the host codebase:
- **Contract**: Payload schemas, types, and boundary validation.
- **Controller / State**: State machine transitions, concurrency/race guards
  (e.g., staleness fences, lock timeouts), and error recovery.
- **UI / View**: Pure rendering driven by controller state.
- **CSS**: Scoped styling respecting existing theme tokens and safe areas.

### 3. Local Verification & Pre-Merge Gate
Iterate in the real local full-stack environment until end-to-end behavior is
verified, then complete all available checks from `.ui-delivery.json`:
- **Regression tests**: Add or update unit/integration tests covering happy
  paths and boundary/race cases (e.g., rapid repeated actions, stale responses).
- **Static checks**: Run `typecheck`, `lint`, and `build` cleanly (if a check
  is missing in `.ui-delivery.json`, explicitly note the gap rather than
  claiming it passed).
- **Docs sync**: Update relevant `AGENTS.md` / contract notes if architecture
  or wire behavior changed.
- **PR Audit**: Run your code-quality & bug audit gate before requesting merge.

---

## Hard Prohibitions
- Do NOT alter existing production UI aesthetics when generating Track A H5
  previews.
- Do NOT bloat the Track A console with long explanatory prose.
- Do NOT generate isolated single-state H5 mockups missing pre/post trigger
  context.
- Do NOT merge prototype hacks into production without contract schemas,
  layering, and regression tests.
