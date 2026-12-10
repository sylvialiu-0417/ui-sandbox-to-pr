#!/usr/bin/env node
/**
 * Zero-dependency benchmark logger for benchmarks/delivery-log.tsv and BENCHMARKS.md.
 * Enforces privacy/desensitization guardrails before recording any delivery case.
 */
import fs from 'node:fs';
import path from 'node:path';

const REQUIRED_COLUMNS = [
  'case_id',
  'date',
  'scenario',
  'track',
  'rework_rounds',
  'radar_hits',
  'runtime_qa_catches',
  'blind_review_p0_p1',
  'flag_matrix_cases',
  'pr_outcome',
  'notes',
];

const PRIVACY_RULES = [
  { name: 'local-path', re: /(?:\/Users\/[A-Za-z0-9._-]+|[A-Za-z]:\\Users\\)/i },
  { name: 'email', re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/ },
  { name: 'local-port', re: /(?:127\.0\.0\.1|localhost):\d{2,5}/i },
];

function parseArgs(argv) {
  const opts = {
    tsv: 'benchmarks/delivery-log.tsv',
    md: 'BENCHMARKS.md',
    sync: false,
    add: false,
    strict: false,
    fields: {},
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--tsv') opts.tsv = argv[++i] ?? opts.tsv;
    else if (arg === '--md') opts.md = argv[++i] ?? opts.md;
    else if (arg === '--sync') opts.sync = true;
    else if (arg === '--add') opts.add = true;
    else if (arg === '--strict') opts.strict = true;
    else if (arg === '--case-id') opts.fields.case_id = argv[++i] ?? '';
    else if (arg === '--date') opts.fields.date = argv[++i] ?? '';
    else if (arg === '--scenario') opts.fields.scenario = argv[++i] ?? '';
    else if (arg === '--track') opts.fields.track = argv[++i] ?? '';
    else if (arg === '--rework-rounds') opts.fields.rework_rounds = argv[++i] ?? '';
    else if (arg === '--radar-hits') opts.fields.radar_hits = argv[++i] ?? '';
    else if (arg === '--runtime-catches') opts.fields.runtime_qa_catches = argv[++i] ?? '';
    else if (arg === '--blind-review') opts.fields.blind_review_p0_p1 = argv[++i] ?? '';
    else if (arg === '--flag-matrix') opts.fields.flag_matrix_cases = argv[++i] ?? '';
    else if (arg === '--pr-outcome') opts.fields.pr_outcome = argv[++i] ?? '';
    else if (arg === '--notes') opts.fields.notes = argv[++i] ?? '';
    else if (arg === '-h' || arg === '--help') {
      console.log('Usage: node log-benchmark.mjs [--sync] [--add --scenario "..." --track "Track A -> B" --rework-rounds 1 --radar-hits 2 --runtime-catches 3 ...] [--tsv path] [--md path]');
      process.exit(0);
    }
  }
  return opts;
}

function checkPrivacy(record) {
  const violations = [];
  for (const col of REQUIRED_COLUMNS) {
    const val = String(record[col] ?? '');
    if (/[\t\r\n]/.test(val)) {
      violations.push(`${col}: contains tab or newline`);
    }
    for (const rule of PRIVACY_RULES) {
      if (rule.re.test(val)) {
        violations.push(`${col}: triggered privacy guardrail (${rule.name})`);
      }
    }
  }
  return violations;
}

function parseTsv(tsvPath) {
  const raw = fs.readFileSync(tsvPath, 'utf8').trimEnd();
  if (!raw) throw new Error(`Empty TSV file: ${tsvPath}`);
  const lines = raw.split(/\r?\n/);
  const headers = lines[0].split('\t');
  for (const col of REQUIRED_COLUMNS) {
    if (!headers.includes(col)) {
      throw new Error(`Missing required TSV column "${col}" in ${tsvPath}`);
    }
  }
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    if (!lines[i].trim()) continue;
    const cols = lines[i].split('\t');
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? '';
    });
    rows.push(row);
  }
  return { headers, rows };
}

function nextCaseId(rows) {
  let max = 0;
  for (const r of rows) {
    const m = String(r.case_id || '').match(/(\d+)$/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `case-${String(max + 1).padStart(3, '0')}`;
}

function computeStats(rows) {
  const count = rows.length;
  const sum = key => rows.reduce((acc, r) => acc + (Number(r[key]) || 0), 0);
  const avgRework = count ? (sum('rework_rounds') / count).toFixed(2) : '0.00';
  const totalRadar = sum('radar_hits');
  const totalRuntime = sum('runtime_qa_catches');
  const totalFlagCases = sum('flag_matrix_cases');
  const cleanZeroBlind = rows.filter(r => /^0\s*P0\s*\/\s*0\s*P1$/i.test(String(r.blind_review_p0_p1 || '').trim())).length;
  const mergedClean = rows.filter(r => /merged/i.test(String(r.pr_outcome || ''))).length;

  return {
    count,
    avgRework,
    totalRadar,
    totalRuntime,
    totalFlagCases,
    cleanZeroBlind,
    mergedClean,
  };
}

function renderSummaryBlock(stats) {
  return [
    '<!-- BENCHMARK_SUMMARY_START -->',
    '| Aggregate Metric | Value |',
    '| --- | --- |',
    `| Recorded Cases | ${stats.count} |`,
    `| Avg Rework Rounds | ${stats.avgRework} |`,
    `| Total Radar Drift Hits | ${stats.totalRadar} |`,
    `| Total Runtime QA Catches | ${stats.totalRuntime} |`,
    `| Total Flag-Matrix Cases | ${stats.totalFlagCases} |`,
    `| 0 P0 / 0 P1 Blind Review Rate | ${stats.cleanZeroBlind}/${stats.count} |`,
    `| Merged PR Outcomes | ${stats.mergedClean}/${stats.count} |`,
    '<!-- BENCHMARK_SUMMARY_END -->',
  ].join('\n');
}

function renderTableBlock(rows) {
  const header = [
    '<!-- BENCHMARK_TABLE_START -->',
    '| Case | Date | Scenario | Track | Rework | Radar | QA Catches | Blind Review | Flags | Outcome |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  const body = rows.map(r =>
    `| ${r.case_id} | ${r.date} | ${r.scenario} | ${r.track} | ${r.rework_rounds} | ${r.radar_hits} | ${r.runtime_qa_catches} | ${r.blind_review_p0_p1} | ${r.flag_matrix_cases} | ${r.pr_outcome} |`
  );
  return [...header, ...body, '<!-- BENCHMARK_TABLE_END -->'].join('\n');
}

function replaceOrAppendSection(content, startTag, endTag, replacement) {
  const re = new RegExp(`${startTag}[\\s\\S]*?${endTag}`);
  if (re.test(content)) {
    return content.replace(re, replacement);
  }
  return `${content.trimEnd()}\n\n${replacement}\n`;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const tsvAbs = path.resolve(opts.tsv);
  const mdAbs = path.resolve(opts.md);
  const { headers, rows } = parseTsv(tsvAbs);

  if (opts.strict) {
    for (const r of rows) {
      const violations = checkPrivacy(r);
      if (violations.length > 0) {
        console.error(`[log-benchmark] Privacy check failed on ${r.case_id}: ${violations.join('; ')}`);
        process.exit(1);
      }
    }
  }

  if (opts.add) {
    const f = opts.fields;
    if (!f.scenario) {
      console.error('[log-benchmark] --add requires --scenario "..."');
      process.exit(1);
    }
    const newRow = {
      case_id: f.case_id || nextCaseId(rows),
      date: f.date || new Date().toISOString().slice(0, 10),
      scenario: f.scenario,
      track: f.track || 'Track A -> B',
      rework_rounds: String(f.rework_rounds !== undefined && f.rework_rounds !== '' ? Number(f.rework_rounds) : 0),
      radar_hits: String(f.radar_hits !== undefined && f.radar_hits !== '' ? Number(f.radar_hits) : 0),
      runtime_qa_catches: String(f.runtime_qa_catches !== undefined && f.runtime_qa_catches !== '' ? Number(f.runtime_qa_catches) : 0),
      blind_review_p0_p1: f.blind_review_p0_p1 || '0 P0 / 0 P1',
      flag_matrix_cases: String(f.flag_matrix_cases !== undefined && f.flag_matrix_cases !== '' ? Number(f.flag_matrix_cases) : 0),
      pr_outcome: f.pr_outcome || 'merged-clean',
      notes: f.notes || '-',
    };
    const violations = checkPrivacy(newRow);
    if (violations.length > 0) {
      console.error(`[log-benchmark] Rejected desensitization violation: ${violations.join('; ')}`);
      process.exit(1);
    }
    rows.push(newRow);
    const outLines = [headers.join('\t'), ...rows.map(r => headers.map(h => r[h] ?? '').join('\t'))];
    fs.writeFileSync(tsvAbs, `${outLines.join('\n')}\n`, 'utf8');
    console.log(`[log-benchmark] Added ${newRow.case_id} to ${opts.tsv}`);
  }

  if (opts.sync || opts.add) {
    const stats = computeStats(rows);
    let mdContent = fs.existsSync(mdAbs) ? fs.readFileSync(mdAbs, 'utf8') : '# Benchmarks\n';
    mdContent = replaceOrAppendSection(mdContent, '<!-- BENCHMARK_SUMMARY_START -->', '<!-- BENCHMARK_SUMMARY_END -->', renderSummaryBlock(stats));
    mdContent = replaceOrAppendSection(mdContent, '<!-- BENCHMARK_TABLE_START -->', '<!-- BENCHMARK_TABLE_END -->', renderTableBlock(rows));
    fs.writeFileSync(mdAbs, mdContent, 'utf8');
    console.log(`[log-benchmark] Synced ${stats.count} case(s) into ${opts.md}`);
  }

  if (!opts.add && !opts.sync) {
    const stats = computeStats(rows);
    console.log(JSON.stringify(stats, null, 2));
  }
}

try {
  main();
} catch (err) {
  console.error(`[log-benchmark] ${err.message}`);
  process.exit(1);
}
