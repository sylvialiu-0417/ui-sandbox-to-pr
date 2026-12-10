#!/usr/bin/env node
/**
 * B0/B4 blast-radius & switch-branch scanner (zero-dependency).
 * Locates target symbol callers, shared surface hotspots, legacy rule docs,
 * and feature flags / fallback branches so minor switches go to unit/flag matrices
 * instead of cluttering the human demo console.
 */
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_EXTS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.vue', '.svelte', '.html', '.py', '.go', '.java', '.kt', '.json', '.md',
]);

const DEFAULT_IGNORES = new Set([
  '.git', 'node_modules', 'dist', 'build', '.next', '.nuxt',
  'coverage', '.cache', 'out', 'vendor', '.venv', 'venv',
]);

const FLAG_PATTERNS = [
  { kind: 'env-toggle', re: /\b(?:process\.env\.[A-Z0-9_]+|import\.meta\.env\.[A-Z0-9_]+|VITE_[A-Z0-9_]+|NEXT_PUBLIC_[A-Z0-9_]+)\b/g },
  { kind: 'flag-gate', re: /\b(?:feature[_-]?flags?|enable[A-Z]\w*|disable[A-Z]\w*|is[A-Z]\w*(?:Enabled|Visible|Open|Active)|has[A-Z]\w*Switch|kill[_-]?switch|gray[_-]?release|ab[_-]?test)\b/g },
  { kind: 'fallback-branch', re: /\b(?:fallback\w*|degrade\w*|compatMode|legacyMode)\b/gi },
];

const DOC_RULE_RE = /(?:规则|约束|红线|兜底|禁止|兼容|invariant|must\s+not|do\s+not|legacy|deprecated)/i;
const HOTSPOT_RE = /(?:overlay|modal|drawer|banner|toast|dialog|header|footer|router|history|store|context|provider|state|phase|status)/i;

function parseArgs(argv) {
  const opts = {
    root: '.',
    target: '',
    includeExt: null,
    ignore: [],
    maxHits: 25,
    json: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--root') opts.root = argv[++i];
    else if (arg === '--target') opts.target = argv[++i] || '';
    else if (arg === '--include-ext') opts.includeExt = new Set((argv[++i] || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
    else if (arg === '--ignore') opts.ignore = (argv[++i] || '').split(',').map(s => s.trim()).filter(Boolean);
    else if (arg === '--max-hits') opts.maxHits = Number(argv[++i]) || 25;
    else if (arg === '--json') opts.json = true;
    else if (arg === '-h' || arg === '--help') {
      console.log('Usage: node impact-scan.mjs [--root <dir>] [--target kw1,kw2] [--max-hits 25] [--json]');
      process.exit(0);
    }
  }
  return opts;
}

function walkFiles(rootDir, exts, ignores, out = []) {
  const entries = fs.readdirSync(rootDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.name !== '.ui-delivery.json') {
      if (ignores.has(entry.name) || entry.isDirectory()) continue;
    }
    if (ignores.has(entry.name)) continue;
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, exts, ignores, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (exts.has(ext) || entry.name === '.ui-delivery.json') {
        const stat = fs.statSync(full);
        if (stat.size <= 1024 * 1024) out.push(full);
      }
    }
  }
  return out;
}

function scanRepo(opts) {
  const absRoot = path.resolve(opts.root);
  if (!fs.existsSync(absRoot) || !fs.statSync(absRoot).isDirectory()) {
    throw new Error(`Root directory does not exist: ${absRoot}`);
  }
  const exts = opts.includeExt || DEFAULT_EXTS;
  const ignores = new Set([...DEFAULT_IGNORES, ...opts.ignore]);
  const targets = opts.target.split(',').map(s => s.trim()).filter(Boolean);
  const targetLower = targets.map(t => t.toLowerCase());
  const files = walkFiles(absRoot, exts, ignores);

  const matchingFiles = [];
  const symbolRefs = [];
  const sharedHotspots = [];
  const legacyRulesDocs = [];
  const switchMap = new Map();

  for (const file of files) {
    const rel = path.relative(absRoot, file).replace(/\\/g, '/');
    const relLower = rel.toLowerCase();
    const isDoc = relLower.endsWith('.md') || relLower.endsWith('.txt');
    const matchesTargetPath = targetLower.length > 0 && targetLower.some(t => relLower.includes(t));
    if (matchesTargetPath) matchingFiles.push(rel);

    if (!isDoc && HOTSPOT_RE.test(rel)) {
      if (sharedHotspots.length < opts.maxHits) sharedHotspots.push(rel);
    }

    let content;
    try {
      content = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const lines = content.split(/\r?\n/);

    if (isDoc) {
      let ruleHits = 0;
      for (let i = 0; i < lines.length; i += 1) {
        if (DOC_RULE_RE.test(lines[i])) ruleHits += 1;
      }
      if (ruleHits > 0 && legacyRulesDocs.length < opts.maxHits) {
        legacyRulesDocs.push({ file: rel, ruleMentions: ruleHits });
      }
      continue;
    }

    for (let idx = 0; idx < lines.length; idx += 1) {
      const line = lines[idx];
      const lineLower = line.toLowerCase();
      const hasTargetRef = targetLower.length > 0 && targetLower.some(t => lineLower.includes(t));

      if (hasTargetRef && !matchesTargetPath && symbolRefs.length < opts.maxHits) {
        symbolRefs.push({ file: rel, line: idx + 1, snippet: line.trim().slice(0, 140) });
      }

      for (const { kind, re } of FLAG_PATTERNS) {
        re.lastIndex = 0;
        let match;
        while ((match = re.exec(line)) !== null) {
          const token = match[0];
          const existing = switchMap.get(token);
          const relevant = matchesTargetPath || hasTargetRef;
          if (!existing) {
            switchMap.set(token, {
              token,
              kind,
              relevant,
              occurrences: 1,
              sample: { file: rel, line: idx + 1, snippet: line.trim().slice(0, 140) },
            });
          } else {
            existing.occurrences += 1;
            if (relevant) existing.relevant = true;
          }
        }
      }
    }
  }

  const switchInventory = [...switchMap.values()]
    .sort((a, b) => Number(b.relevant) - Number(a.relevant) || b.occurrences - a.occurrences)
    .slice(0, opts.maxHits);

  return {
    root: absRoot,
    scannedFiles: files.length,
    targets,
    blastRadius: {
      matchingFiles: matchingFiles.slice(0, opts.maxHits),
      symbolRefs,
      sharedHotspots,
      legacyRulesDocs,
    },
    switchBranches: {
      totalUniqueFlags: switchMap.size,
      relevantCount: switchInventory.filter(s => s.relevant).length,
      items: switchInventory,
    },
    recommendations: [
      targets.length
        ? `Verify callers in ${symbolRefs.length} cross-file reference(s) before editing target layout/state.`
        : 'Pass --target <symbol,route,feature> to narrow cross-file caller and state impact.',
      `Put main-path toggles in the demo console; cover ${switchMap.size} discovered flag/fallback branch(es) via unit/flag-matrix tests.`,
    ],
  };
}

function formatText(report) {
  const lines = [
    `# Impact Scan (B0 Blast Radius + B4 Switch Inventory)`,
    `Root: ${report.root}`,
    `Scanned files: ${report.scannedFiles} | Targets: ${report.targets.length ? report.targets.join(', ') : '(all)'}`,
    ``,
    `## B0 · Blast Radius & Legacy Rules`,
    `- Target path matches (${report.blastRadius.matchingFiles.length}): ${report.blastRadius.matchingFiles.join(', ') || 'none'}`,
    `- Cross-file symbol callers (${report.blastRadius.symbolRefs.length}):`,
    ...report.blastRadius.symbolRefs.slice(0, 10).map(r => `  - ${r.file}:${r.line} -> ${r.snippet}`),
    `- Shared UI/state hotspots (${report.blastRadius.sharedHotspots.length}): ${report.blastRadius.sharedHotspots.slice(0, 10).join(', ') || 'none'}`,
    `- Docs mentioning constraints/rules (${report.blastRadius.legacyRulesDocs.length}): ${report.blastRadius.legacyRulesDocs.map(d => `${d.file}(${d.ruleMentions})`).join(', ') || 'none'}`,
    ``,
    `## B4 · Backend Switches & Fallback Branches (${report.switchBranches.totalUniqueFlags} unique)`,
    ...report.switchBranches.items.slice(0, 15).map(
      s => `- [${s.relevant ? 'TARGET' : 'GLOBAL'}][${s.kind}] ${s.token} (${s.occurrences}x) @ ${s.sample.file}:${s.sample.line}`
    ),
    ``,
    `## Next Actions`,
    ...report.recommendations.map(r => `- ${r}`),
  ];
  return lines.join('\n');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const report = scanRepo(opts);
  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatText(report));
  }
}

try {
  main();
} catch (err) {
  console.error(`[impact-scan] ${err.message}`);
  process.exit(1);
}
