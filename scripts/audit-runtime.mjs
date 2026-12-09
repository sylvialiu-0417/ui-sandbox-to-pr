#!/usr/bin/env node
/**
 * Runtime Playwright QA auditor for Track A sandboxes & Track B web apps.
 * Verifies multiple mobile viewports for uncaught errors, horizontal overflow,
 * broken images, ellipsis truncation, bounding-rect overlaps, and required/absent DOM nodes.
 */

import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

function parseList(raw) {
  return raw ? raw.split(',').map(s => s.trim()).filter(Boolean) : []
}

function parseArgs(argv) {
  const opts = {
    url: '',
    viewports: ['360x580', '390x844'],
    waitSelector: '',
    waitMs: 600,
    noEllipsis: [],
    noOverlap: [],
    mustExist: [],
    mustAbsent: [],
    screenshotDir: '',
    playwrightPath: process.env.PLAYWRIGHT_PATH || '',
    json: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--url') opts.url = argv[++i] ?? ''
    else if (arg === '--viewports') opts.viewports = parseList(argv[++i])
    else if (arg === '--wait-selector') opts.waitSelector = argv[++i] ?? ''
    else if (arg === '--wait-ms') opts.waitMs = Math.max(0, Number(argv[++i]) || 600)
    else if (arg === '--no-ellipsis') opts.noEllipsis.push(...parseList(argv[++i]))
    else if (arg === '--no-overlap') opts.noOverlap.push(...parseList(argv[++i]))
    else if (arg === '--must-exist') opts.mustExist.push(...parseList(argv[++i]))
    else if (arg === '--must-absent') opts.mustAbsent.push(...parseList(argv[++i]))
    else if (arg === '--screenshot-dir') opts.screenshotDir = argv[++i] ?? ''
    else if (arg === '--playwright') opts.playwrightPath = argv[++i] ?? ''
    else if (arg === '--json') opts.json = true
  }
  return opts
}

function resolvePlaywright(explicitPath) {
  const req = createRequire(path.join(process.cwd(), 'package.json'))
  const candidates = []
  if (explicitPath) candidates.push(path.resolve(explicitPath))
  candidates.push('playwright')

  for (const cand of candidates) {
    try {
      const mod = req(cand)
      if (mod?.chromium) return mod
    } catch {
      // try next candidate
    }
  }
  return null
}

function detectChromeExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH
  }
  const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  return fs.existsSync(macChrome) ? macChrome : undefined
}

async function auditViewport(browser, vpLabel, opts) {
  const [wStr, hStr] = vpLabel.split('x')
  const width = Number(wStr)
  const height = Number(hStr)
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error(`Invalid viewport "${vpLabel}" (expected WxH)`)
  }

  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 })
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', err => pageErrors.push(String(err)))

  await page.goto(opts.url, { waitUntil: 'domcontentloaded', timeout: 25000 })
  if (opts.waitSelector) {
    await page.waitForSelector(opts.waitSelector, { timeout: 15000 })
  }
  if (opts.waitMs > 0) {
    await page.waitForTimeout(opts.waitMs)
  }

  const overlapPairs = opts.noOverlap.map(pair => {
    const idx = pair.indexOf(':')
    return idx > 0 ? [pair.slice(0, idx).trim(), pair.slice(idx + 1).trim()] : null
  }).filter(Boolean)

  const metrics = await page.evaluate(({ noEllipsis, overlapPairs, mustExist, mustAbsent }) => {
    const isVisible = el => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'
    }

    const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1
    const brokenImages = [...document.querySelectorAll('img')]
      .filter(isVisible)
      .filter(img => !img.complete || img.naturalWidth === 0)
      .map(img => img.getAttribute('src') || img.alt || '<img>')

    const ellipsisFailures = []
    for (const sel of noEllipsis) {
      const nodes = [...document.querySelectorAll(sel)].filter(isVisible)
      for (const el of nodes) {
        const cs = getComputedStyle(el)
        if (el.scrollWidth > el.clientWidth + 1 && (cs.overflow === 'hidden' || cs.overflowX === 'hidden' || cs.textOverflow === 'ellipsis')) {
          ellipsisFailures.push({
            selector: sel,
            text: (el.textContent || '').trim().slice(0, 60),
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
          })
        }
      }
    }

    const overlapFailures = []
    for (const [selA, selB] of overlapPairs) {
      const elA = document.querySelector(selA)
      const elB = document.querySelector(selB)
      if (!elA || !elB || !isVisible(elA) || !isVisible(elB)) continue
      const a = elA.getBoundingClientRect()
      const b = elB.getBoundingClientRect()
      const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
      const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
      if (ix > 1 && iy > 1) {
        overlapFailures.push({ selA, selB, overlapW: Math.round(ix), overlapH: Math.round(iy) })
      }
    }

    const missingRequired = mustExist.filter(sel => document.querySelectorAll(sel).length === 0)
    const forbiddenPresent = mustAbsent.filter(sel => [...document.querySelectorAll(sel)].some(isVisible))

    return {
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      overflowX,
      brokenImages,
      ellipsisFailures,
      overlapFailures,
      missingRequired,
      forbiddenPresent,
    }
  }, {
    noEllipsis: opts.noEllipsis,
    overlapPairs,
    mustExist: opts.mustExist,
    mustAbsent: opts.mustAbsent,
  })

  let screenshotPath = null
  if (opts.screenshotDir) {
    fs.mkdirSync(opts.screenshotDir, { recursive: true })
    screenshotPath = path.join(opts.screenshotDir, `${vpLabel}.png`)
    await page.screenshot({ path: screenshotPath, fullPage: false })
  }

  await context.close()

  const failures = []
  if (pageErrors.length > 0) failures.push(`pageErrors: ${pageErrors.join(' | ')}`)
  if (metrics.overflowX) failures.push(`horizontal overflow: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`)
  if (metrics.brokenImages.length > 0) failures.push(`brokenImages: ${metrics.brokenImages.join(', ')}`)
  if (metrics.ellipsisFailures.length > 0) failures.push(`ellipsis: ${JSON.stringify(metrics.ellipsisFailures)}`)
  if (metrics.overlapFailures.length > 0) failures.push(`overlaps: ${JSON.stringify(metrics.overlapFailures)}`)
  if (metrics.missingRequired.length > 0) failures.push(`missingRequired: ${metrics.missingRequired.join(', ')}`)
  if (metrics.forbiddenPresent.length > 0) failures.push(`forbiddenPresent: ${metrics.forbiddenPresent.join(', ')}`)

  return {
    viewport: vpLabel,
    passed: failures.length === 0,
    failures,
    metrics,
    screenshotPath,
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.url) {
    console.error('Usage: node audit-runtime.mjs --url <http://...|file:///...> [--viewports 360x580,390x844] [--no-ellipsis sel] [--no-overlap selA:selB] [--screenshot-dir dir]')
    process.exit(1)
  }

  const pw = resolvePlaywright(opts.playwrightPath)
  if (!pw) {
    console.error('Playwright not found. Install playwright (npm i -D playwright) or pass --playwright <path>.')
    process.exit(2)
  }

  const executablePath = detectChromeExecutable()
  const browser = await pw.chromium.launch({ executablePath, headless: true })
  const results = []
  try {
    for (const vp of opts.viewports) {
      results.push(await auditViewport(browser, vp, opts))
    }
  } finally {
    await browser.close()
  }

  const allPassed = results.every(r => r.passed)
  const report = { url: opts.url, passed: allPassed, results }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    for (const r of results) {
      const status = r.passed ? 'PASS' : 'FAIL'
      console.log(`[${status}] ${r.viewport} | scrollWidth=${r.metrics.scrollWidth}/${r.metrics.innerWidth} | brokenImages=${r.metrics.brokenImages.length}`)
      for (const f of r.failures) console.log(`  - ${f}`)
      if (r.screenshotPath) console.log(`  screenshot: ${r.screenshotPath}`)
    }
  }

  process.exit(allPassed ? 0 : 1)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
