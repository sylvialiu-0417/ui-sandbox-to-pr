#!/usr/bin/env node
/**
 * Runtime Playwright QA auditor for Track A sandboxes & Track B web apps.
 * Supports multi-viewport, dark/light themes (--themes), interactive flows (--steps),
 * and Markdown QA + Default-FAIL report export (--report).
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
    themes: ['default'],
    themeAttr: 'data-theme',
    stepsPath: '',
    validateSteps: '',
    reportPath: '',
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
    else if (arg === '--themes') opts.themes = parseList(argv[++i])
    else if (arg === '--theme-attr') opts.themeAttr = argv[++i] || 'data-theme'
    else if (arg === '--steps') opts.stepsPath = argv[++i] ?? ''
    else if (arg === '--validate-steps') opts.validateSteps = argv[++i] ?? ''
    else if (arg === '--report') opts.reportPath = argv[++i] ?? ''
    else if (arg === '--wait-selector') opts.waitSelector = argv[++i] ?? ''
    else if (arg === '--wait-ms') opts.waitMs = Math.max(0, Number(argv[++i]) || 600)
    else if (arg === '--no-ellipsis') opts.noEllipsis.push(...parseList(argv[++i]))
    else if (arg === '--no-overlap') opts.noOverlap.push(...parseList(argv[++i]))
    else if (arg === '--must-exist') opts.mustExist.push(...parseList(argv[++i]))
    else if (arg === '--must-absent') opts.mustAbsent.push(...parseList(argv[++i]))
    else if (arg === '--screenshot-dir') opts.screenshotDir = argv[++i] ?? ''
    else if (arg === '--playwright') opts.playwrightPath = argv[++i] ?? ''
    else if (arg === '--json') opts.json = true
    else if (arg === '-h' || arg === '--help') {
      console.log('Usage: node audit-runtime.mjs --url <http://...|file:///...> [--viewports 360x580,390x844] [--themes dark,light] [--theme-attr data-theme] [--steps flow.json] [--report qa.md] [--no-ellipsis sel] [--no-overlap selA:selB] [--screenshot-dir dir]')
      process.exit(0)
    }
  }
  if (opts.themes.length === 0) opts.themes = ['default']
  return opts
}

function loadStepsFile(stepsPath) {
  const abs = path.resolve(stepsPath)
  const raw = fs.readFileSync(abs, 'utf8')
  const parsed = JSON.parse(raw)
  const list = Array.isArray(parsed) ? parsed : parsed?.steps
  if (!Array.isArray(list)) {
    throw new Error(`Steps file must be a JSON array or { "steps": [...] }: ${abs}`)
  }
  return list.map((step, idx) => {
    if (!step || typeof step !== 'object') {
      throw new Error(`Step #${idx + 1} must be an object`)
    }
    const action = step.action || (step.click ? 'click' : step.audit ? 'audit' : 'wait')
    if (!['click', 'wait', 'audit'].includes(action)) {
      throw new Error(`Step #${idx + 1} has unsupported action "${action}"`)
    }
    if (action === 'click' && !step.selector && !step.click) {
      throw new Error(`Click step #${idx + 1} requires "selector"`)
    }
    return {
      action,
      label: step.label || `${action}-${idx + 1}`,
      selector: step.selector || step.click || '',
      waitMs: step.ms ?? step.waitMs ?? (action === 'wait' ? 300 : 180),
      audit: Boolean(step.audit) || action === 'audit',
      noEllipsis: Array.isArray(step.noEllipsis) ? step.noEllipsis : [],
      noOverlap: Array.isArray(step.noOverlap) ? step.noOverlap : [],
      mustExist: Array.isArray(step.mustExist) ? step.mustExist : [],
      mustAbsent: Array.isArray(step.mustAbsent) ? step.mustAbsent : [],
    }
  })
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

async function runDomAudit(page, opts, stepCfg, tagInfo) {
  const noEllipsis = [...new Set([...opts.noEllipsis, ...(stepCfg.noEllipsis || [])])]
  const noOverlapRaw = [...new Set([...opts.noOverlap, ...(stepCfg.noOverlap || [])])]
  const mustExist = [...new Set([...opts.mustExist, ...(stepCfg.mustExist || [])])]
  const mustAbsent = [...new Set([...opts.mustAbsent, ...(stepCfg.mustAbsent || [])])]

  const overlapPairs = noOverlapRaw.map(pair => {
    const idx = pair.indexOf(':')
    return idx > 0 ? [pair.slice(0, idx).trim(), pair.slice(idx + 1).trim()] : null
  }).filter(Boolean)

  const metrics = await page.evaluate(({ noEllipsis: ne, overlapPairs: op, mustExist: me, mustAbsent: ma }) => {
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
    for (const sel of ne) {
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
    for (const [selA, selB] of op) {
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

    const missingRequired = me.filter(sel => document.querySelectorAll(sel).length === 0)
    const forbiddenPresent = ma.filter(sel => [...document.querySelectorAll(sel)].some(isVisible))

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
  }, { noEllipsis, overlapPairs, mustExist, mustAbsent })

  let screenshotPath = null
  if (opts.screenshotDir) {
    fs.mkdirSync(opts.screenshotDir, { recursive: true })
    const parts = [tagInfo.viewport]
    if (tagInfo.theme !== 'default' || opts.themes.length > 1) parts.push(tagInfo.theme)
    if (tagInfo.stepSlug) parts.push(tagInfo.stepSlug)
    const safeName = parts.join('-').replace(/[^a-zA-Z0-9._-]/g, '_')
    screenshotPath = path.join(opts.screenshotDir, `${safeName}.png`)
    await page.screenshot({ path: screenshotPath, fullPage: false })
  }

  const failures = []
  if (tagInfo.pageErrors.length > 0) failures.push(`pageErrors: ${tagInfo.pageErrors.join(' | ')}`)
  if (metrics.overflowX) failures.push(`horizontal overflow: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`)
  if (metrics.brokenImages.length > 0) failures.push(`brokenImages: ${metrics.brokenImages.join(', ')}`)
  if (metrics.ellipsisFailures.length > 0) failures.push(`ellipsis: ${JSON.stringify(metrics.ellipsisFailures)}`)
  if (metrics.overlapFailures.length > 0) failures.push(`overlaps: ${JSON.stringify(metrics.overlapFailures)}`)
  if (metrics.missingRequired.length > 0) failures.push(`missingRequired: ${metrics.missingRequired.join(', ')}`)
  if (metrics.forbiddenPresent.length > 0) failures.push(`forbiddenPresent: ${metrics.forbiddenPresent.join(', ')}`)

  return {
    viewport: tagInfo.viewport,
    theme: tagInfo.theme,
    step: tagInfo.stepLabel,
    passed: failures.length === 0,
    failures,
    metrics,
    screenshotPath,
  }
}

async function auditCombination(browser, vpLabel, theme, steps, opts) {
  const [wStr, hStr] = vpLabel.split('x')
  const width = Number(wStr)
  const height = Number(hStr)
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error(`Invalid viewport "${vpLabel}" (expected WxH)`)
  }

  const contextOpts = { viewport: { width, height }, deviceScaleFactor: 2 }
  if (theme === 'dark' || theme === 'light') {
    contextOpts.colorScheme = theme
  }
  const context = await browser.newContext(contextOpts)
  if (theme !== 'default') {
    await context.addInitScript(({ attr, value }) => {
      if (document.documentElement) document.documentElement.setAttribute(attr, value)
    }, { attr: opts.themeAttr, value: theme })
  }

  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', err => pageErrors.push(String(err)))

  await page.goto(opts.url, { waitUntil: 'domcontentloaded', timeout: 25000 })
  if (theme !== 'default') {
    await page.evaluate(({ attr, value }) => {
      document.documentElement.setAttribute(attr, value)
    }, { attr: opts.themeAttr, value: theme })
  }
  if (opts.waitSelector) {
    await page.waitForSelector(opts.waitSelector, { timeout: 15000 })
  }
  if (opts.waitMs > 0) {
    await page.waitForTimeout(opts.waitMs)
  }

  const records = []
  if (steps.length === 0) {
    records.push(await runDomAudit(page, opts, {}, { viewport: vpLabel, theme, stepLabel: 'initial', stepSlug: '', pageErrors }))
  } else {
    records.push(await runDomAudit(page, opts, {}, { viewport: vpLabel, theme, stepLabel: 'initial', stepSlug: '00-initial', pageErrors }))
    for (let idx = 0; idx < steps.length; idx += 1) {
      const step = steps[idx]
      if (step.action === 'click') {
        await page.waitForSelector(step.selector, { timeout: 10000 })
        await page.click(step.selector)
      }
      if (step.waitMs > 0) {
        await page.waitForTimeout(step.waitMs)
      }
      if (step.audit) {
        const slug = `${String(idx + 1).padStart(2, '0')}-${step.label}`
        records.push(await runDomAudit(page, opts, step, { viewport: vpLabel, theme, stepLabel: step.label, stepSlug: slug, pageErrors }))
      }
    }
  }

  await context.close()
  return records
}

function buildMarkdownReport(report) {
  const passCount = report.results.filter(r => r.passed).length
  const totalCount = report.results.length
  const anyOverflow = report.results.some(r => r.metrics.overflowX)
  const anyBroken = report.results.some(r => r.metrics.brokenImages.length > 0)
  const anyEllipsis = report.results.some(r => r.metrics.ellipsisFailures.length > 0)
  const anyOverlap = report.results.some(r => r.metrics.overlapFailures.length > 0)
  const anyErrors = report.results.some(r => r.failures.some(f => f.startsWith('pageErrors:')))

  const lines = [
    `# Runtime QA & Default-FAIL Report`,
    ``,
    `- **Target**: \`${report.url}\``,
    `- **Overall**: ${report.passed ? 'PASS' : 'FAIL'} (${passCount}/${totalCount} checks passed)`,
    `- **Themes**: ${report.themes.join(', ')}`,
    ``,
    `## Matrix Results`,
    ``,
    `| Viewport | Theme | Step | Overflow | Broken Img | Ellipsis | Overlaps | Status |`,
    `| --- | --- | --- | --- | --- | --- | --- | --- |`,
    ...report.results.map(r => {
      const ov = `${r.metrics.scrollWidth}/${r.metrics.innerWidth}`
      return `| ${r.viewport} | ${r.theme} | ${r.step} | ${ov} | ${r.metrics.brokenImages.length} | ${r.metrics.ellipsisFailures.length} | ${r.metrics.overlapFailures.length} | ${r.passed ? 'PASS' : 'FAIL'} |`
    }),
    ``,
    `## Default-FAIL Blind Review Checklist`,
    ``,
    `- [${anyErrors ? ' ' : 'x'}] Zero uncaught \`pageerror\` exceptions (${anyErrors ? 'FAIL' : 'PASS'})`,
    `- [${anyOverflow ? ' ' : 'x'}] Zero horizontal overflow across mobile viewports (${anyOverflow ? 'FAIL' : 'PASS'})`,
    `- [${anyBroken ? ' ' : 'x'}] Zero broken \`<img>\` elements (${anyBroken ? 'FAIL' : 'PASS'})`,
    `- [${anyEllipsis ? ' ' : 'x'}] Zero truncated \`--no-ellipsis\` selectors (${anyEllipsis ? 'FAIL' : 'PASS'})`,
    `- [${anyOverlap ? ' ' : 'x'}] Zero overlapping \`--no-overlap\` pairs (${anyOverlap ? 'FAIL' : 'PASS'})`,
    `- [ ] Visual dark/light screenshot inspection completed (\`UNVERIFIED\` until human/agent inspects images)`,
    `- [ ] Cross-repo callers (B0) & flag/unit matrix (B4) verified (\`UNVERIFIED\` until PR checks complete)`,
  ]
  return lines.join('\n') + '\n'
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))

  if (opts.validateSteps) {
    const validated = loadStepsFile(opts.validateSteps)
    console.log(JSON.stringify({ valid: true, steps: validated.length }))
    process.exit(0)
  }

  if (!opts.url) {
    console.error('Usage: node audit-runtime.mjs --url <http://...|file:///...> [--viewports 360x580,390x844] [--themes dark,light] [--steps flow.json] [--report qa.md] [--screenshot-dir dir]')
    process.exit(1)
  }

  const steps = opts.stepsPath ? loadStepsFile(opts.stepsPath) : []
  const pw = resolvePlaywright(opts.playwrightPath)
  if (!pw) {
    console.error('Playwright not found. Install playwright (npm i -D playwright) or pass --playwright <path>.')
    process.exit(2)
  }

  const executablePath = detectChromeExecutable()
  const browser = await pw.chromium.launch({ executablePath, headless: true })
  const results = []
  try {
    for (const theme of opts.themes) {
      for (const vp of opts.viewports) {
        const batch = await auditCombination(browser, vp, theme, steps, opts)
        results.push(...batch)
      }
    }
  } finally {
    await browser.close()
  }

  const allPassed = results.every(r => r.passed)
  const report = {
    url: opts.url,
    themes: opts.themes,
    passed: allPassed,
    results,
  }

  if (opts.reportPath) {
    fs.mkdirSync(path.dirname(path.resolve(opts.reportPath)), { recursive: true })
    fs.writeFileSync(opts.reportPath, buildMarkdownReport(report), 'utf8')
  }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    for (const r of results) {
      const status = r.passed ? 'PASS' : 'FAIL'
      console.log(`[${status}] ${r.viewport} [${r.theme}] (${r.step}) | scrollWidth=${r.metrics.scrollWidth}/${r.metrics.innerWidth} | brokenImages=${r.metrics.brokenImages.length}`)
      for (const f of r.failures) console.log(`  - ${f}`)
      if (r.screenshotPath) console.log(`  screenshot: ${r.screenshotPath}`)
    }
    if (opts.reportPath) console.log(`Report written: ${opts.reportPath}`)
  }

  process.exit(allPassed ? 0 : 1)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
