#!/usr/bin/env node
/**
 * Zero-dependency validator for Track A single-file H5 sandboxes.
 * Ensures self-containment, mobile viewport safety, adaptive console controls,
 * and absence of unresolved template placeholders.
 */

import fs from 'node:fs'
import path from 'node:path'

const CHECKS = [
  {
    name: 'viewport-meta',
    test: html => /<meta[^>]+name=["']viewport["']/i.test(html),
    message: 'Missing <meta name="viewport" ...> for mobile preview.',
  },
  {
    name: 'mobile-overflow-guard',
    test: html => /overflow(-x)?\s*:\s*hidden/i.test(html),
    message: 'Missing overflow: hidden or overflow-x: hidden guard on mobile stage.',
  },
  {
    name: 'console-present',
    test: html => /<aside[^>]+class=["'][^"']*console/i.test(html),
    message: 'Missing <aside class="...console..."> side console.',
  },
  {
    name: 'option-switcher',
    test: html => /data-scheme=|data-option=/i.test(html),
    message: 'Missing interactive option switcher controls (data-scheme or data-option).',
  },
  {
    name: 'trigger-controls',
    test: html => /data-trigger-run=|data-trigger=/i.test(html),
    message: 'Missing trigger controls (data-trigger-run or data-trigger) for full flow walkthrough.',
  },
  {
    name: 'status-indicator',
    test: html => /phasePill|statusPill|data-phase/i.test(html),
    message: 'Missing live phase/status indicator in the console.',
  },
  {
    name: 'self-contained-assets',
    test: html => !/<(script|link)[^>]+(src|href)=["']\.{1,2}\//i.test(html),
    message: 'Found relative external <script> or <link>; Track A sandbox must be single-file self-contained.',
  },
  {
    name: 'no-placeholders',
    test: html => !/\b(TODO_REPLACE|FIXME_REPLACE|__PLACEHOLDER__)\b/.test(html),
    message: 'Found unresolved template placeholder token.',
  },
  {
    name: 'no-bare-css-inset',
    test: html => {
      const styleBlocks = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]);
      for (const raw of styleBlocks) {
        const cleaned = raw
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/@supports[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/gi, '');
        if (/(?:^|[;{\s])inset\s*:/i.test(cleaned)) return false;
      }
      if (/\bstyle\s*=\s*(["'])[^"']*(?:^|[;\s])inset\s*:[^"']*\1/i.test(html)) return false;
      return true;
    },
    message: 'Found bare CSS inset: without @supports guard (breaks older WebViews; use top/right/bottom/left).',
  },
  {
    name: 'console-concise',
    test: html => {
      const consoleMatch = html.match(/<aside\b[^>]*class="[^"]*\bconsole\b[^"]*"[^>]*>([\s\S]*?)<\/aside>/i);
      if (!consoleMatch) return true;
      const paragraphs = [...consoleMatch[1].matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
        .map(m => m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim())
        .filter(Boolean);
      return paragraphs.length <= 3 && paragraphs.every(p => p.length <= 120);
    },
    message: 'Console copy exceeds 3 short paragraphs or 120 chars per paragraph; keep debug controls concise.',
  },
  {
    name: 'safe-area-aware',
    test: html => /env\(\s*safe-area-inset-(?:top|bottom|left|right)\s*|--ui-safe-top|--safe-area/i.test(html),
    message: 'Missing safe-area CSS handling (env(safe-area-inset-*) or --ui-safe-top token).',
  },
]

function main() {
  const target = process.argv[2]
  if (!target) {
    console.error('Usage: node verify-sandbox.mjs <path-to-sandbox.html>')
    process.exit(1)
  }

  const filePath = path.resolve(target)
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`)
    process.exit(1)
  }

  const html = fs.readFileSync(filePath, 'utf8')
  const failures = CHECKS.filter(check => !check.test(html))

  if (failures.length > 0) {
    console.error(`Sandbox verification failed (${failures.length} issue(s)) in ${filePath}:`)
    for (const fail of failures) {
      console.error(`  - [${fail.name}] ${fail.message}`)
    }
    process.exit(1)
  }

  console.log(`OK: ${filePath} passed all ${CHECKS.length} sandbox checks.`)
}

main()
