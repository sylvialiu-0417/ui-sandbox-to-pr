import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SCRIPTS_DIR = path.join(REPO_ROOT, 'scripts')

test('inspect-project.mjs detects stack, Playwright, preflight skills, and preserves custom fields', t => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-sandbox-inspect-'))
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }))

  fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true })
  fs.mkdirSync(path.join(tmpDir, '.agents', 'skills', 'demo-preflight'), { recursive: true })

  fs.writeFileSync(
    path.join(tmpDir, 'package.json'),
    JSON.stringify({
      name: 'mock-frontend',
      dependencies: { vue: '^3.4.0', zod: '^3.23.0' },
      devDependencies: { playwright: '^1.48.0' },
      scripts: { typecheck: 'tsc --noEmit', test: 'vitest run', build: 'vite build' },
    }),
  )
  fs.writeFileSync(
    path.join(tmpDir, 'src', 'theme.css'),
    ':root { --brand-accent: #E25A2B; --surface-bg: #181310; }\n',
  )
  fs.writeFileSync(
    path.join(tmpDir, '.agents', 'skills', 'demo-preflight', 'SKILL.md'),
    '---\nname: demo-preflight\ndescription: demo\n---\n',
  )
  fs.writeFileSync(
    path.join(tmpDir, '.ui-delivery.json'),
    JSON.stringify({
      repos: [{ name: 'web', path: '.', upstream: 'origin/main' }],
      crossroads: ['src/Header.vue'],
    }),
  )

  const res = spawnSync(process.execPath, [path.join(SCRIPTS_DIR, 'inspect-project.mjs'), tmpDir, '--write'], {
    encoding: 'utf8',
  })
  assert.equal(res.status, 0, res.stderr)

  const written = JSON.parse(fs.readFileSync(path.join(tmpDir, '.ui-delivery.json'), 'utf8'))
  assert.equal(written.version, 2)
  assert.equal(written.stack.framework, 'vue')
  assert.equal(written.stack.validation, 'zod')
  assert.equal(written.structure.hasPlaywright, true)
  assert.ok(written.structure.preflightSkills.includes('.agents/skills/demo-preflight/SKILL.md'))
  assert.deepEqual(written.repos, [{ name: 'web', path: '.', upstream: 'origin/main' }])
  assert.deepEqual(written.crossroads, ['src/Header.vue'])
  assert.equal(written.uiBaseline.sampleTokens['--brand-accent'], '#E25A2B')
})

test('verify-sandbox.mjs passes template shell and rejects incomplete HTML', t => {
  const templateHtml = path.join(REPO_ROOT, 'assets', 'sandbox-shell.html')
  const okRes = spawnSync(process.execPath, [path.join(SCRIPTS_DIR, 'verify-sandbox.mjs'), templateHtml], {
    encoding: 'utf8',
  })
  assert.equal(okRes.status, 0, okRes.stderr)
  assert.match(okRes.stdout, /passed all 8 sandbox checks/)

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-sandbox-verify-'))
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }))
  const badHtml = path.join(tmpDir, 'bad.html')
  fs.writeFileSync(badHtml, '<!doctype html><html><body><div>TODO_REPLACE</div></body></html>')

  const badRes = spawnSync(process.execPath, [path.join(SCRIPTS_DIR, 'verify-sandbox.mjs'), badHtml], {
    encoding: 'utf8',
  })
  assert.equal(badRes.status, 1)
  assert.match(badRes.stderr, /\[viewport-meta\]/)
  assert.match(badRes.stderr, /\[console-present\]/)
  assert.match(badRes.stderr, /\[no-placeholders\]/)
})

test('sync-radar.mjs reports behind count, dirty files, and crossroads commits against upstream', t => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-sandbox-radar-'))
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }))

  const bareDir = path.join(tmpDir, 'upstream.git')
  const seedDir = path.join(tmpDir, 'seed')
  const cloneDir = path.join(tmpDir, 'local')

  execFileSync('git', ['init', '--bare', '-b', 'main', bareDir], { stdio: 'ignore' })
  execFileSync('git', ['clone', bareDir, seedDir], { stdio: 'ignore' })
  execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: seedDir })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: seedDir })

  fs.mkdirSync(path.join(seedDir, 'src'), { recursive: true })
  fs.writeFileSync(path.join(seedDir, 'src', 'App.tsx'), 'export const App = () => "v1"\n')
  execFileSync('git', ['add', '.'], { cwd: seedDir })
  execFileSync('git', ['commit', '-m', 'init'], { cwd: seedDir })
  execFileSync('git', ['push', '-u', 'origin', 'main'], { cwd: seedDir, stdio: 'ignore' })

  execFileSync('git', ['clone', bareDir, cloneDir], { stdio: 'ignore' })

  // Push a new commit touching watched crossroads file Header.tsx from seed to upstream
  fs.writeFileSync(path.join(seedDir, 'src', 'Header.tsx'), 'export const Header = () => "v2"\n')
  execFileSync('git', ['add', '.'], { cwd: seedDir })
  execFileSync('git', ['commit', '-m', 'update Header'], { cwd: seedDir })
  execFileSync('git', ['push', 'origin', 'main'], { cwd: seedDir, stdio: 'ignore' })

  // Fetch in local clone without merging so clone is behind origin/main by 1, plus 1 local dirty file
  execFileSync('git', ['fetch', 'origin'], { cwd: cloneDir, stdio: 'ignore' })
  fs.writeFileSync(path.join(cloneDir, 'local-notes.txt'), 'dirty edit\n')

  const res = spawnSync(
    process.execPath,
    [path.join(SCRIPTS_DIR, 'sync-radar.mjs'), '--repo', `app=${cloneDir}@origin/main`, '--watch', 'Header.tsx', '--skip-gh', '--json'],
    { encoding: 'utf8' },
  )
  assert.equal(res.status, 0, res.stderr)

  const report = JSON.parse(res.stdout)
  assert.equal(report.repos.length, 1)
  const repo = report.repos[0]
  assert.equal(repo.behind, 1)
  assert.equal(repo.ahead, 0)
  assert.equal(repo.dirtyCount, 1)
  assert.equal(repo.recentCrossroads.length, 1)
  assert.equal(repo.recentCrossroads[0].subject, 'update Header')
  assert.deepEqual(repo.recentCrossroads[0].matchedFiles, ['src/Header.tsx'])
})

test('audit-runtime.mjs enforces --url and missing Playwright error handling', () => {
  const noUrlRes = spawnSync(process.execPath, [path.join(SCRIPTS_DIR, 'audit-runtime.mjs')], {
    encoding: 'utf8',
  })
  assert.equal(noUrlRes.status, 1)
  assert.match(noUrlRes.stderr, /Usage:/)

  const badPwRes = spawnSync(
    process.execPath,
    [path.join(SCRIPTS_DIR, 'audit-runtime.mjs'), '--url', 'https://example.com', '--playwright', '/nonexistent/playwright-pkg'],
    {
      cwd: os.tmpdir(),
      encoding: 'utf8',
    },
  )
  assert.equal(badPwRes.status, 2)
  assert.match(badPwRes.stderr, /Playwright not found/)
})

test('package integrity: script syntax, SKILL.md frontmatter, and TSV column consistency', () => {
  const scripts = fs.readdirSync(SCRIPTS_DIR).filter(f => f.endsWith('.mjs'))
  assert.equal(scripts.length, 4)
  for (const file of scripts) {
    const res = spawnSync(process.execPath, ['--check', path.join(SCRIPTS_DIR, file)], { encoding: 'utf8' })
    assert.equal(res.status, 0, `${file} syntax error: ${res.stderr}`)
  }

  const skillMd = fs.readFileSync(path.join(REPO_ROOT, 'SKILL.md'), 'utf8')
  assert.match(skillMd, /^---\n[\s\S]*name:\s*ui-sandbox-to-pr[\s\S]*\n---/)

  const tsvLines = fs.readFileSync(path.join(REPO_ROOT, 'benchmarks', 'delivery-log.tsv'), 'utf8')
    .trim()
    .split('\n')
  assert.ok(tsvLines.length >= 2)
  const headerCols = tsvLines[0].split('\t').length
  assert.equal(headerCols, 11)
  for (const row of tsvLines.slice(1)) {
    assert.equal(row.split('\t').length, headerCols)
  }
})
