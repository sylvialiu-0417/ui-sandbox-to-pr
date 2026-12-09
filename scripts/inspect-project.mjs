#!/usr/bin/env node
/**
 * Zero-dependency project inspector for ui-sandbox-to-pr.
 * Scans any frontend repository for framework, CSS tokens, layering dirs,
 * Playwright availability, preflight skills, and verification scripts,
 * outputting .ui-delivery.json.
 */

import fs from 'node:fs'
import path from 'node:path'

const IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.nuxt',
  'coverage',
  '.turbo',
])

const MAX_FILES_TO_SCAN = 2000
const MAX_TOKENS_PER_FILE = 40
const PRESERVED_FIELDS = [
  'repos',
  'crossroads',
  'verifyViewports',
  'featureFlagMatrix',
  'playwrightPath',
  'preflightSkill',
]

function parseArgs(argv) {
  let targetDir = process.cwd()
  let write = false

  for (const arg of argv) {
    if (arg === '--write') {
      write = true
    } else if (!arg.startsWith('-')) {
      targetDir = path.resolve(arg)
    }
  }
  return { targetDir, write }
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch {
    return null
  }
}

function walkFiles(dir, results = []) {
  if (results.length >= MAX_FILES_TO_SCAN || !fs.existsSync(dir)) return results
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return results
  }

  for (const entry of entries) {
    if (results.length >= MAX_FILES_TO_SCAN) break
    if (IGNORE_DIRS.has(entry.name)) continue
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walkFiles(fullPath, results)
    } else if (entry.isFile()) {
      results.push(fullPath)
    }
  }
  return results
}

function findGitRoot(startDir) {
  let cur = path.resolve(startDir)
  for (let i = 0; i < 6; i += 1) {
    if (fs.existsSync(path.join(cur, '.git'))) return cur
    const parent = path.dirname(cur)
    if (parent === cur) break
    cur = parent
  }
  return null
}

function detectPlaywright(startDir) {
  let cur = path.resolve(startDir)
  for (let i = 0; i < 4; i += 1) {
    const pkg = readJsonIfExists(path.join(cur, 'package.json'))
    const deps = { ...pkg?.dependencies, ...pkg?.devDependencies }
    if (deps.playwright || deps['@playwright/test']) return true
    const parent = path.dirname(cur)
    if (parent === cur) break
    cur = parent
  }
  return false
}

function scanPreflightSkills(targetDir) {
  const roots = [path.resolve(targetDir)]
  const gitRoot = findGitRoot(targetDir)
  if (gitRoot && !roots.includes(gitRoot)) roots.push(gitRoot)

  const found = new Set()
  for (const root of roots) {
    for (const relBase of ['.agents/skills', '.codex/skills']) {
      const skillsDir = path.join(root, relBase)
      if (!fs.existsSync(skillsDir)) continue
      let entries = []
      try {
        entries = fs.readdirSync(skillsDir, { withFileTypes: true })
      } catch {
        continue
      }
      for (const entry of entries) {
        if (!entry.isDirectory() && !entry.isSymbolicLink()) continue
        const skillMd = path.join(skillsDir, entry.name, 'SKILL.md')
        if (fs.existsSync(skillMd)) {
          found.add(path.relative(targetDir, skillMd) || skillMd)
        }
      }
    }
  }
  return [...found].sort()
}

function detectStack(pkg) {
  if (!pkg) {
    return { framework: 'unknown', styling: [], validation: null }
  }
  const deps = { ...pkg.dependencies, ...pkg.devDependencies }

  let framework = 'vanilla'
  if (deps.next) framework = 'nextjs'
  else if (deps.react) framework = 'react'
  else if (deps.vue) framework = 'vue'
  else if (deps.svelte) framework = 'svelte'

  const styling = []
  if (deps.tailwindcss || deps['@tailwindcss/vite']) styling.push('tailwind')

  const validation = deps.zod ? 'zod' : deps.typescript || deps['@typescript/native-preview'] ? 'typescript' : null

  return { framework, styling, validation }
}

function detectCommands(pkg) {
  const scripts = pkg?.scripts ?? {}
  const pick = keys => keys.find(k => typeof scripts[k] === 'string') ?? null

  return {
    typecheck: pick(['typecheck', 'check:types', 'tsc']),
    lint: pick(['lint', 'check:lint']),
    test: pick(['test', 'test:unit', 'test:all']),
    build: pick(['build']),
  }
}

function extractCssTokens(files, rootDir) {
  const tokenFiles = []
  const tokens = {}
  const varPattern = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;}{]+);/g

  for (const file of files) {
    const ext = path.extname(file).toLowerCase()
    if (ext !== '.css' && ext !== '.scss') continue

    let content
    try {
      content = fs.readFileSync(file, 'utf8')
    } catch {
      continue
    }

    const found = []
    let match
    while ((match = varPattern.exec(content)) !== null && found.length < MAX_TOKENS_PER_FILE) {
      const name = match[1].trim()
      const value = match[2].trim()
      if (!tokens[name]) tokens[name] = value
      found.push(name)
    }

    if (found.length > 0) {
      tokenFiles.push(path.relative(rootDir, file))
    }
  }

  return { tokenFiles, tokens }
}

function detectStructure(rootDir, files) {
  const relFiles = files.map(f => path.relative(rootDir, f))
  const hasMatch = regex => relFiles.some(f => regex.test(f))

  return {
    tailwindConfig: relFiles.find(f => /^tailwind\.config\.(js|ts|mjs|cjs)$/.test(path.basename(f))) ?? null,
    contracts: hasMatch(/(^|\/)(contracts?|schemas?)\//i) || hasMatch(/contract\.(ts|js)$/i),
    controllers: hasMatch(/(^|\/)(controllers?|hooks?|state)\//i) || hasMatch(/controller\.(ts|js)$/i),
    tests: hasMatch(/(^|\/)(tests?|__tests__)\//i) || hasMatch(/\.(test|spec)\.(ts|tsx|js|mjs)$/i),
    agentsDoc: relFiles.find(f => path.basename(f) === 'AGENTS.md') ?? null,
    hasPlaywright: detectPlaywright(rootDir),
    preflightSkills: scanPreflightSkills(rootDir),
  }
}

function main() {
  const { targetDir, write } = parseArgs(process.argv.slice(2))
  if (!fs.existsSync(targetDir)) {
    console.error(`Target directory does not exist: ${targetDir}`)
    process.exit(1)
  }

  const outPath = path.join(targetDir, '.ui-delivery.json')
  const existing = readJsonIfExists(outPath)
  const pkg = readJsonIfExists(path.join(targetDir, 'package.json'))
  const files = walkFiles(targetDir)
  const stack = detectStack(pkg)
  const commands = detectCommands(pkg)
  const { tokenFiles, tokens } = extractCssTokens(files, targetDir)
  const structure = detectStructure(targetDir, files)

  if (tokenFiles.length > 0 && !stack.styling.includes('css-variables')) {
    stack.styling.push('css-variables')
  }

  const profile = {
    version: 2,
    generatedAt: new Date().toISOString(),
    root: '.',
    stack,
    commands,
    structure,
    uiBaseline: {
      stylesheetCount: tokenFiles.length,
      stylesheets: tokenFiles.slice(0, 15),
      sampleTokens: Object.fromEntries(Object.entries(tokens).slice(0, 40)),
    },
  }

  if (existing && typeof existing === 'object') {
    for (const key of PRESERVED_FIELDS) {
      if (key in existing) profile[key] = existing[key]
    }
  }

  const output = JSON.stringify(profile, null, 2)
  if (write) {
    fs.writeFileSync(outPath, `${output}\n`, 'utf8')
    console.log(`Wrote ${outPath}`)
  } else {
    console.log(output)
  }
}

main()
