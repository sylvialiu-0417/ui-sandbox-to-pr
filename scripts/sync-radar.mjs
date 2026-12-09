#!/usr/bin/env node
/**
 * Zero-dependency Multi-Repo Sync & 30-Second Crossroads Radar.
 * Checks branch ahead/behind status, local dirty edits, recent merged commits,
 * and open/draft GitHub PRs touching shared "crossroads" surfaces.
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

function parseArgs(argv) {
  const opts = {
    configPath: null,
    repos: [],
    watch: [],
    days: 7,
    fetch: false,
    skipGh: false,
    json: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--config') opts.configPath = argv[++i]
    else if (arg === '--repo') opts.repos.push(argv[++i])
    else if (arg === '--watch') opts.watch.push(argv[++i])
    else if (arg === '--days') opts.days = Math.max(1, Number(argv[++i]) || 7)
    else if (arg === '--fetch') opts.fetch = true
    else if (arg === '--skip-gh') opts.skipGh = true
    else if (arg === '--json') opts.json = true
  }
  return opts
}

function parseRepoSpec(spec) {
  const eqIdx = spec.indexOf('=')
  const name = eqIdx > 0 ? spec.slice(0, eqIdx) : path.basename(spec)
  const rest = eqIdx > 0 ? spec.slice(eqIdx + 1) : spec
  const atIdx = rest.lastIndexOf('@')
  const rawPath = atIdx > 0 ? rest.slice(0, atIdx) : rest
  const upstream = atIdx > 0 ? rest.slice(atIdx + 1) : null
  return { name, path: path.resolve(rawPath), upstream }
}

function runCmd(cmd, args, cwd, timeoutMs = 8000) {
  try {
    const stdout = execFileSync(cmd, args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: timeoutMs,
    })
    return { ok: true, stdout: stdout.trim(), stderr: '' }
  } catch (err) {
    return {
      ok: false,
      stdout: String(err?.stdout ?? '').trim(),
      stderr: String(err?.stderr ?? err?.message ?? '').trim(),
    }
  }
}

function resolveUpstream(repoPath, configuredUpstream) {
  if (configuredUpstream) {
    const check = runCmd('git', ['rev-parse', '--verify', configuredUpstream], repoPath)
    if (check.ok) return configuredUpstream
  }
  const tracked = runCmd('git', ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], repoPath)
  return tracked.ok && tracked.stdout ? tracked.stdout : null
}

function matchesCrossroads(filePath, patterns) {
  if (patterns.length === 0) return false
  return patterns.some(p => filePath.includes(p))
}

function scanRecentCommits(repoPath, refName, days, patterns) {
  const res = runCmd(
    'git',
    ['log', refName, `--since=${days} days ago`, '--name-only', '--format=COMMIT|%h|%ad|%an|%s', '--date=short', '-n', '40'],
    repoPath,
  )
  if (!res.ok || !res.stdout) return []

  const hits = []
  let current = null
  for (const line of res.stdout.split('\n')) {
    if (line.startsWith('COMMIT|')) {
      if (current && current.matchedFiles.length > 0) hits.push(current)
      const [, hash, date, author, ...subj] = line.split('|')
      current = { hash, date, author, subject: subj.join('|'), matchedFiles: [] }
    } else if (current && line.trim()) {
      if (matchesCrossroads(line.trim(), patterns)) {
        current.matchedFiles.push(line.trim())
      }
    }
  }
  if (current && current.matchedFiles.length > 0) hits.push(current)
  return hits
}

function scanOpenPrs(repoPath, patterns) {
  const res = runCmd(
    'gh',
    ['pr', 'list', '--state', 'open', '--limit', '20', '--json', 'number,title,isDraft,author,headRefName,baseRefName,updatedAt,files'],
    repoPath,
    8000,
  )
  if (!res.ok) {
    return { ok: false, error: res.stderr || 'gh lookup failed', prs: [] }
  }
  try {
    const list = JSON.parse(res.stdout || '[]')
    const prs = list.map(pr => {
      const files = Array.isArray(pr.files) ? pr.files.map(f => f.path).filter(Boolean) : []
      const matchedFiles = patterns.length > 0 ? files.filter(f => matchesCrossroads(f, patterns)) : files
      return {
        number: pr.number,
        title: pr.title,
        isDraft: Boolean(pr.isDraft),
        author: pr.author?.login ?? 'unknown',
        headRefName: pr.headRefName,
        baseRefName: pr.baseRefName,
        matchedFiles,
      }
    }).filter(pr => patterns.length === 0 || pr.matchedFiles.length > 0)
    return { ok: true, error: null, prs }
  } catch (err) {
    return { ok: false, error: String(err), prs: [] }
  }
}

function inspectRepo(spec, opts, crossroads) {
  if (!fs.existsSync(spec.path) || !fs.existsSync(path.join(spec.path, '.git'))) {
    return { name: spec.name, path: spec.path, error: '不是有效的 Git 仓库目录' }
  }

  if (opts.fetch) {
    runCmd('git', ['fetch', '--quiet'], spec.path, 15000)
  }

  const branchRes = runCmd('git', ['rev-parse', '--abbrev-ref', 'HEAD'], spec.path)
  const branch = branchRes.ok ? branchRes.stdout : 'unknown'
  const upstream = resolveUpstream(spec.path, spec.upstream)

  let ahead = 0
  let behind = 0
  if (upstream) {
    const counts = runCmd('git', ['rev-list', '--left-right', '--count', `${upstream}...HEAD`], spec.path)
    if (counts.ok) {
      const [b, a] = counts.stdout.split(/\s+/).map(n => Number(n) || 0)
      behind = b ?? 0
      ahead = a ?? 0
    }
  }

  const statusRes = runCmd('git', ['status', '--porcelain'], spec.path)
  const dirtyFiles = statusRes.ok && statusRes.stdout
    ? statusRes.stdout.split('\n').filter(Boolean)
    : []

  const recentCrossroads = scanRecentCommits(spec.path, upstream || 'HEAD', opts.days, crossroads)
  const prScan = opts.skipGh ? { ok: true, error: null, prs: [], skipped: true } : scanOpenPrs(spec.path, crossroads)

  return {
    name: spec.name,
    path: spec.path,
    branch,
    upstream,
    ahead,
    behind,
    dirtyCount: dirtyFiles.length,
    recentCrossroads,
    openCrossroadsPrs: prScan,
  }
}

function printHumanReport(report) {
  console.log(`=== 同步与十字路口雷达（近 ${report.days} 天，监听 ${report.crossroads.length} 个关键词）===`)
  for (const r of report.repos) {
    if (r.error) {
      console.log(`\n[${r.name}] 错误: ${r.error} (${r.path})`)
      continue
    }
    const syncTag = r.upstream
      ? `ahead ${r.ahead} / behind ${r.behind} vs ${r.upstream}`
      : '无上游跟踪分支'
    const dirtyTag = r.dirtyCount > 0 ? `未提交改动 ${r.dirtyCount} 个文件` : '工作区干净'
    console.log(`\n[${r.name}] ${r.branch} | ${syncTag} | ${dirtyTag}`)
    if (r.behind > 0 && r.dirtyCount > 0) {
      console.log('  ⚠ 警告：本地有未提交改动且落后上游，拉取更新前请先保留/合并本地演练修改。')
    } else if (r.behind > 0) {
      console.log(`  ⚠ 提示：落后 ${r.upstream} ${r.behind} 个提交，开工前建议先同步或确认变更。`)
    }

    if (r.recentCrossroads.length > 0) {
      console.log('  近期涉及公共页的提交：')
      for (const c of r.recentCrossroads.slice(0, 6)) {
        console.log(`    - ${c.hash} (${c.date}, ${c.author}) ${c.subject} -> [${c.matchedFiles.slice(0, 3).join(', ')}]`)
      }
    } else if (report.crossroads.length > 0) {
      console.log('  近期公共页无新增提交。')
    }

    if (!r.openCrossroadsPrs.skipped) {
      if (!r.openCrossroadsPrs.ok) {
        console.log(`  PR 扫描跳过/失败: ${r.openCrossroadsPrs.error}`)
      } else if (r.openCrossroadsPrs.prs.length > 0) {
        console.log('  ⚠ 进行中的公共页 PR（含 Draft）：')
        for (const pr of r.openCrossroadsPrs.prs) {
          const kind = pr.isDraft ? 'Draft' : 'Open'
          console.log(`    - #${pr.number} [${kind}] (${pr.author}) ${pr.title} -> [${pr.matchedFiles.slice(0, 3).join(', ')}]`)
        }
      } else {
        console.log('  暂无命中公共页的 Open/Draft PR。')
      }
    }
  }
  console.log('\n注：本雷达覆盖远端已合提交与 GitHub Open/Draft PR；同事电脑上尚未推送的本地改动需口头或群内同步。')
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  let config = null
  if (opts.configPath) {
    const abs = path.resolve(opts.configPath)
    config = JSON.parse(fs.readFileSync(abs, 'utf8'))
  }

  const baseDir = opts.configPath ? path.dirname(path.resolve(opts.configPath)) : process.cwd()
  let repoSpecs = opts.repos.map(parseRepoSpec)
  if (repoSpecs.length === 0 && Array.isArray(config?.repos)) {
    repoSpecs = config.repos.map(r => ({
      name: r.name,
      path: path.resolve(baseDir, r.path),
      upstream: r.upstream ?? null,
    }))
  }
  if (repoSpecs.length === 0) {
    repoSpecs = [{ name: path.basename(process.cwd()), path: process.cwd(), upstream: null }]
  }

  const crossroads = opts.watch.length > 0
    ? opts.watch
    : (Array.isArray(config?.crossroads) ? config.crossroads : [])

  const report = {
    generatedAt: new Date().toISOString(),
    days: opts.days,
    crossroads,
    repos: repoSpecs.map(spec => inspectRepo(spec, opts, crossroads)),
  }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    printHumanReport(report)
  }
}

main()
